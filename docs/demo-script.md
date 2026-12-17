# Final demo script (Fri 20 Nov)

About 10 minutes. Rehearse it end to end the day before, on the same laptop
and network.

## Before the demo (allow 30 min)

1. **Wake the backend.** It sleeps when idle; the first request can take a
   minute. Open the app and sign in 10 minutes before you start.
2. **Create the demo data** (signed in as an admin or creator):
   - **Form A, "Team onboarding feedback"**: from the *Team feedback* template.
     Settings: **anonymous ON**, one response per person OFF. Questions: a
     rating (1–5), a long-text "What should we improve?", and a single-choice
     "Which team are you on?". Publish it and copy the share link.
   - **Answer Form A 6–8 times** from a private window, with a mix of
     clearly positive, negative and neutral written answers (e.g. "Loved the
     buddy system", "Laptop arrived late and setup was confusing", "It was
     fine"). This gives the charts and sentiment something to show.
   - **Form B, "Job application"**: from the *Job application* template, so
     the file upload question appears. Publish; leave it with 0–1 responses
     to show the empty state.
3. **Widget page**: in a terminal in the project folder run
   `npx serve docs -l 5500`, then open
   `http://localhost:5500/embed-test.html?app=http://localhost:3000&slug=<Form A slug>&key=<a project key>`
   in a tab. Get the key from **Admin → Projects → New key**.
4. Open these tabs in order: the forms list, Form A results, the Form A
   share link (private window), the widget page.

## The demo path

| # | Show | Say |
| --- | --- | --- |
| 1 | Sign in, forms list | Roles: admin, creator, respondent. Forms are drafts until published. |
| 2 | New form → template gallery → builder | Templates; add/reorder questions; live preview on the right is the real response page. |
| 3 | Form settings | Anonymous, one response per person, deadline, thank-you message, each with a plain-language explanation. |
| 4 | Publish → copy link | The share link; the same form also works as a widget. |
| 5 | Response page (private window, also at phone width) | Inline validation, keyboard and screen-reader friendly, works at 360 px. Submit an answer. |
| 6 | Widget page | The same form inside another site's iframe. It sizes itself and sends the project key. Submit an answer. |
| 7 | Form A results → Summary | Stat cards and charts. The **AI summary** panel at the top: see the note below. |
| 8 | Individual responses → Export | One row per response; CSV and Excel export. |
| 9 | Admin → Users, Projects | Creating users; projects and API keys (preview until BE1-11/12 ship). |

**About the AI summary (step 7).** If BE2-22 has not been deployed, the panel
says AI summaries are not switched on, and everything else works. Point that
out: it is the agreed fallback, not a bug. To show the full panel and badges
anyway, run the app with `NEXT_PUBLIC_USE_MOCK_API=true`. It is then labelled
*Preview, not AI*.

## If something goes wrong

- **Everything spins**: the backend is asleep. Wait 60 s and reload.
- **"Sign in to answer this form"** on the widget: Form A is not anonymous.
  Turn anonymous on in its settings.
- **Widget says the key is missing**: the `key=` part of the URL is empty.
