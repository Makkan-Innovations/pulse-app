# Pulse (frontend)

Pulse is Makkan Innovation's internal forms and feedback platform. People build
forms, share them by link or as a widget on another site, collect answers, and
read the results (charts, individual answers, CSV/Excel export, and an AI
summary with sentiment).

This repository is the **Next.js frontend**. The backend is a separate NestJS
API, documented in Swagger at `https://pulse-server-g89f.onrender.com/api`.

- [Getting started](#getting-started)
- [How the app is organised](#how-the-app-is-organised)
- [How the app talks to the API](#how-the-app-talks-to-the-api)
- [The question component registry](#the-question-component-registry)
- [Adding a question type](#adding-a-question-type)
- [AI summary and sentiment](#ai-summary-and-sentiment)
- [Embedding the feedback widget](#embedding-the-feedback-widget)
- [Accessibility](#accessibility)
- [Backend endpoints the frontend is waiting for](#backend-endpoints-the-frontend-is-waiting-for)

---

## Getting started

Requires **Node.js 20.9 or newer** (Next.js 16).

```bash
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_USE_MOCK_API` | `true` = no backend at all: forms and responses are stored in your browser's localStorage (see `src/lib/mock-api.ts`). Use it to work offline. `false` = the real API. |
| `NEXT_PUBLIC_API_URL` | Where the browser sends API calls. Keep it as `/api/v1` so calls go through the proxy below. |
| `API_PROXY_TARGET` | The backend's address, e.g. `https://pulse-server-g89f.onrender.com`. Read on the server only. |

**Why the proxy?** The backend does not send CORS headers, so a browser on
`localhost:3000` may not call it directly. `next.config.ts` rewrites
`/api/v1/*` on our own origin to `API_PROXY_TARGET`; the browser only ever
talks to us. The backend sleeps when idle (Render free tier), so the first
request after a while can take up to a minute.

| Script | |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type-check everything |

Demo preparation: [docs/demo-script.md](docs/demo-script.md) (final demo path)
and [docs/demo-runbook.md](docs/demo-runbook.md) (step-by-step checks with a
disposable demo account).

---

## How the app is organised

```
src/
  app/                  Routes (App Router). Folders in (brackets) group routes
    (auth)/             without adding to the URL.
      signin/, forgot-password/
    (app)/              Signed-in area. layout.tsx sends signed-out people to /signin.
      forms/            List, builder (forms/new, forms/[id]), results (forms/[id]/results)
      results/, admin/
    (public)/f/[slug]/  The response page people answer forms on. No sign-in needed.
    (embed)/embed/[slug]/  The same form for an <iframe> on another site.
  components/
    questions/          The question registry and one component per question type
    respondent/         The response page (RespondentForm, confirmation, closed state…)
    builder/            The form builder
    results/            Charts, AI summary panel, sentiment badges, export
    embed/              The widget page's wrapper
    ui/                 shadcn/ui primitives (Base UI underneath)
  lib/
    api-client.ts       fetch wrapper: base URL, token, errors (ApiError)
    api-mappers.ts      API shapes ⇄ the app's shapes
    forms-api.ts        Forms, questions, responses, export
    insights-api.ts     AI summary + sentiment
    admin-api.ts, auth-api.ts, auth-session.ts
  hooks/                use-form-insights (polls the AI summary), use-copy, …
  types/                form.ts, insights.ts, auth.ts, admin.ts
```

---

## How the app talks to the API

```
Component  →  src/lib/forms-api.ts  →  api-client.ts  →  /api/v1/…  →  (proxy)  →  backend
               (mock-api.ts when          adds the Bearer token,
                USE_MOCK_API=true)         unwraps { success, data },
                                           throws ApiError on failure
```

- **Components never call `fetch` themselves.** They call a function in
  `src/lib/*-api.ts`, which is the only place that knows URLs.
- **Components never see API field names.** The API says `helpText`,
  `allowAnonymous`, `SHORT_TEXT`; the app says `help_text`, `anonymous`,
  `short_text`. All translation is in `api-mappers.ts`, so a backend rename is
  a one-file change.
- **Errors** arrive as `ApiError` with `status` (`0` = could not reach the
  server) and `details` (field messages from a 400). A 401 clears the session.
- **Sign-in**: `POST /auth/login` returns a JWT, stored in localStorage by
  `auth-session.ts` and read by `AuthProvider`. There is no refresh token: the
  app signs you out when the token expires.

---

## The question component registry

Every question type (short text, long text, multiple choice, rating, file
upload) has **one component** that draws its input. The registry is a single
object that maps the type name to that component:

```ts
// src/components/questions/question-registry.tsx
export const questionRegistry: Record<QuestionType, ComponentType<QuestionInputProps>> = {
  short_text: ShortTextQuestion,
  long_text: LongTextQuestion,
  multiple_choice: MultipleChoiceQuestion,
  rating: RatingQuestion,
  file_upload: FileUploadQuestion,
};
```

`QuestionRenderer` draws one question card: the label, help text, error
message, and in the middle whatever the registry says:

```tsx
const Input = questionRegistry[question.type];
<Input question={question} value={value} onChange={onChange} … />
```

So nothing outside the registry has an `if (type === "rating")` to draw an
input. Three screens use `QuestionRenderer`, which is why they always look and
behave the same:

```
RespondentForm ─┬─ /f/[slug]           the response page        (mode="live")
                ├─ /embed/[slug]       the iframe widget        (mode="live", embed)
                └─ builder preview     inside the form builder  (mode="preview")
```

**The contract every input follows** (`QuestionInputProps`):

| Prop | Meaning |
| --- | --- |
| `question` | The question, including its `config` (options, min/max, max length…) |
| `value` / `onChange` | The current answer, and how to change it. The input holds no answer state of its own. |
| `inputId`, `labelledBy`, `describedBy` | ids to put on the input so screen readers read the question's label, help text and error with it |
| `invalid` | Show the error style (and set `aria-invalid`) |
| `uploadFile` | File questions only: uploads a picked file and returns `{ name, url, size }` |

Validation is **not** inside the inputs: `src/lib/response-validation.ts`
checks every answer, so the response page and the mock API agree on what is
valid.

---

## Adding a question type

Example: a **date** question. TypeScript enforces the steps marked ✅ (the
build fails until you do them). The steps marked ⚠️ fail silently, so check
each one.

1. **Backend first.** The API must accept the type (`DATE` in its question type
   enum) and its answer format. Agree on the config keys with the backend team.
2. ✅ **`src/types/form.ts`**: add `"date"` to `QuestionType`. Add any config
   fields to `FormQuestion["config"]` (e.g. `min_date?: string`) and, if the
   answer is a new kind of value, to `AnswerValue`.
3. ✅ **Write the input**: `src/components/questions/types/date-question.tsx`.
   Take `QuestionInputProps`; put `id={inputId}`, `aria-labelledby={labelledBy}`,
   `aria-describedby={describedBy}` and `aria-invalid={invalid}` on the control;
   call `onChange(value)` and keep no state of your own. Use an existing type
   such as `short-text-question.tsx` as a template.
4. ✅ **Register it** in `question-registry.tsx`: `date: DateQuestion`.
5. ✅ **Defaults**, `src/lib/form-defaults.ts`: add a `case "date"` to
   `createQuestion` (the default config).
6. ✅ **Validation**, `src/lib/response-validation.ts`: add a `case "date"` to
   `validateAnswer`.
7. ⚠️ **Picker**: add `{ type: "date", label: "Date", hint: "…" }` to
   `QUESTION_TYPES` in `form-defaults.ts`. Skip this and nobody can add the type.
8. ⚠️ **API mapping**, `src/lib/api-mappers.ts`: add `"DATE"` to
   `ApiQuestionType`, and map the config both ways in `questionFromApi` and
   `questionToApi`. Skip this and the config is silently not saved.
9. ⚠️ **Builder settings**, `src/components/builder/question-card.tsx`: add the
   controls for the new config (follow the `question.type === "rating"` block).
10. ⚠️ **Showing answers**: `formatAnswer` in `src/lib/answer-format.ts` (table
    cells, export preview) and `QuestionSummary` in
    `src/components/results/results-summary.tsx` (the Summary tab). Unknown
    types fall back to being shown as text, which may be fine.
11. **Try it**: add an example question to the list in
    `src/app/(app)/question-test/page.tsx` and open `/question-test` to see it
    rendered and validated. Then build a form with it, answer it at
    `/f/<slug>`, and check its results.

---

## AI summary and sentiment

The Summary tab of a form's results starts with an **AI summary** panel, and
written answers (short and long text) get a **Positive / Neutral / Negative**
badge in both tabs.

- Data: `src/lib/insights-api.ts` (`GET /forms/{id}/analysis`, see below).
- Polling: `src/hooks/use-form-insights.ts`. The analysis is slow, so the server
  answers "pending" and the page asks again every 5 s, for up to 90 s.
- Display: `ai-insights-panel.tsx`, `analysis-pending-state.tsx`,
  `sentiment-badge.tsx`.

**The results page never waits for the analysis.** It loads separately, after
the responses, and the charts and answers show straight away. Every outcome has
its own short message: loading, pending, taking too long (with *Check again*),
failed or could not connect (with *Try again*), and not set up (a quiet note).
Each request gives up after 15 s, so a hanging AI service cannot freeze the
panel.

In mock mode the "analysis" comes from a simple word list, not AI, and the
panel is labelled **Preview, not AI**.

---

## Embedding the feedback widget

Any **published, anonymous** form can be put on another website:

```html
<iframe
  id="pulse-widget"
  src="https://<pulse-app-domain>/embed/<form-slug>?key=<project-key>"
  title="Feedback form"
  style="width:100%;height:480px;border:0"
  loading="lazy"
></iframe>
<script>
  // Optional: make the iframe exactly as tall as the form (no inner scrollbar)
  window.addEventListener("message", (e) => {
    if (e.origin !== "https://<pulse-app-domain>") return;
    if (e.data?.type === "pulse:resize")
      document.getElementById("pulse-widget").style.height = e.data.height + "px";
  });
</script>
```

- The form slug is the end of the form's share link (`/f/<slug>`).
- The project key comes from **Admin → Projects**. Every request from the widget
  sends it as an `X-Project-Key` header, so the backend can record which site a
  response came from. Without a key, the widget shows a setup message instead
  of the form.
- The widget posts two messages to the page around it:
  `{ type: "pulse:resize", slug, height }` and
  `{ type: "pulse:submitted", slug }`. Neither contains any answers.
- Forms that record who responds (not anonymous, or one response per person)
  cannot be answered inside an iframe: the browser keeps another site's iframe
  from using Pulse's stored sign-in. The widget shows a button that opens the
  full form in a new tab instead.

**Security.** `next.config.ts` lets **only `/embed/*`** be shown in an iframe
on another site (`Content-Security-Policy: frame-ancestors *`). Every other
page sends `frame-ancestors 'self'`, so no other site can load the sign-in or
admin pages in a hidden frame and trick people into clicking them
(clickjacking).

**The widget key is public.** Anyone can read it in the host page's HTML. It
must only identify a project, never grant access to data. The backend should
check the request's `Origin` against the project's allowed domains and
rate-limit by key.

**Testing it locally:** `docs/embed-test.html` is a fake customer site. Serve it
on a different port so the iframe really is cross-site:

```bash
npx serve docs -l 5500
# open http://localhost:5500/embed-test.html?app=http://localhost:3000&slug=<slug>&key=<key>
```

---

## Accessibility

What the response page is built and checked against (WCAG 2.1 AA). Please keep
to it:

- One `h1` per page, and no skipped heading levels. `QuestionRenderer` takes a
  `headingLevel` prop for this.
- Every input is named by its question label and described by its help text and
  error (`aria-labelledby` / `aria-describedby`). On a failed submit, focus moves
  to the first question with an error.
- Body text uses `text-slate-500` or darker on white, and `text-slate-600` or
  darker on grey backgrounds. Lighter greys fail the 4.5:1 contrast minimum.
- Meaning is never carried by colour alone (sentiment badges include the word;
  the required `*` also has screen-reader text).
- Loading and status changes are announced with `role="status"`. Animations use
  `motion-safe:` so they stop for people who turn animation off.
- Tap targets are at least 24 px; layouts work at 360 px wide.

The last check (December 2026) ran axe-core on every response page state (open,
validation errors, closed, not found, sign-in dialog, submitted) at 1280 px and
360 px, plus the results page and the widget: no violations.

---

## Backend endpoints the frontend is waiting for

The frontend is built and tested against these **proposed** contracts. Each is
described at the top of its file; when the backend ships, update that file only.

| Feature | Proposed endpoint(s) | File | Until it ships |
| --- | --- | --- | --- |
| AI summary + sentiment (BE2-22) | `GET /forms/{id}/analysis` | `src/lib/insights-api.ts` | Panel says AI summaries are not switched on; page works normally |
| Widget project key (BE2-16) | `X-Project-Key` header on response submit/upload | `src/lib/forms-api.ts` | Header is sent and ignored |
| Projects and API keys (BE1-11/12) | `/projects`, `/projects/{id}/api-keys` | `src/lib/admin-api.ts` | In-browser preview, clearly labelled |
| Change a user's role | `PATCH /users/{id}` | `src/lib/admin-api.ts` | "Not available yet" message |
| Password reset | `/auth/forgot-password`, `/auth/verify-reset-code`, `/auth/reset-password` | `src/lib/auth-api.ts` | Page says reset isn't available yet (mock mode: code `123456`) |

### Form review follow-ups (respondent state, identity, exports)

The frontend now handles the review's states; the backend must agree, and
stays the final authority on eligibility, permissions and data.

| Need | Contract the frontend uses | File | Until it ships |
| --- | --- | --- | --- |
| Already responded, before the form renders | `GET /forms/available` items carry `hasResponded` for the signed-in user (existing). A dedicated `GET /forms/{id}/my-status` would also cover creators/admins answering forms | `src/lib/forms-api.ts` (`getMyResponseStatus`) | Unknown → form is shown; a **409** on submit shows the same "already responded" screen |
| Duplicate submissions | `POST /forms/{id}/responses` returns **409** for a second response to a one-response form | `respondent-form.tsx` | Required: the frontend check is UX only |
| Email answers | Question `config.format: "email"`; the API validates the format again | `src/lib/api-mappers.ts` | Validated in the browser only |
| Completed forms on the dashboard | `GET /forms/available` keeps answered forms (with `hasResponded: true`). Ideally it also keeps closed forms the user answered | `respondent-forms.tsx` | Completed forms drop off once closed |
| What respondents may see | Form settings `showOwnAnswers`, `showResultsToRespondents` (stored in `settings`). Viewing needs `GET /forms/{id}/responses/mine` and a respondent-safe results endpoint, both permission-checked | `respondent-access-note.tsx` | Respondents are told what is allowed and that nothing is published yet |
| Respondent details | Responses include `respondent: { id, name, email }` on non-anonymous forms only; never on anonymous forms | `response-detail-sheet.tsx` | "Respondent details are not available" |
| Exports | One row per response: submission time, respondent name/email (non-anonymous only), one column per question in form order | `results-header.tsx` | Menu describes this contract |

**Anonymity rule.** On an anonymous form no account is attached to a
response, and one-response-per-person is switched off (it needs an account
to check against). Pulse does not use an email answer to enforce one
response; if a form asks for an email, the form says the owner will see it.

Known backend issue: `GET /forms/{id}/responses/summary` returns 0 for every
multiple-choice option, so the results page computes its charts from the
responses list instead.
