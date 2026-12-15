"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, TriangleAlert } from "lucide-react";

import { ClosedFormState } from "@/components/respondent/closed-form-state";
import { RespondentForm } from "@/components/respondent/respondent-form";
import { SubmissionConfirmation } from "@/components/respondent/submission-confirmation";
import { PublicFormSkeleton } from "@/components/shared/loading-state";
import { ApiError } from "@/lib/api-client";
import { formIdentifiesRespondent, getFormBySlug, isFormClosed } from "@/lib/forms-api";
import type { Form, FormResponse } from "@/types/form";

type WidgetState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error" }
  | { kind: "closed"; form: Form }
  | { kind: "needs-sign-in"; form: Form }
  | { kind: "open"; form: Form }
  | { kind: "submitted"; form: Form; response: FormResponse };

/*
 * Messages to the page that holds the iframe (see docs/embed-test.html):
 *   { type: "pulse:resize", slug, height }  → set the iframe's height
 *   { type: "pulse:submitted", slug }       → e.g. close a popup
 * They never contain answers. "*" = any parent may listen, which is fine
 * because there is nothing private in them.
 */
function tellParent(message: { type: string; slug: string; height?: number }) {
  if (window.parent !== window) window.parent.postMessage(message, "*");
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
        <TriangleAlert className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
      <div className="max-w-sm text-sm text-slate-600">{children}</div>
    </div>
  );
}

export function EmbeddedForm({ slug, projectKey }: { slug: string; projectKey: string }) {
  const [state, setState] = useState<WidgetState>({ kind: "loading" });
  const rootRef = useRef<HTMLDivElement>(null);

  // Load the form. Without a key there is nothing to do: the widget is
  // set up wrong, and we say so instead of sending untraceable answers.
  useEffect(() => {
    if (!projectKey) return;
    let cancelled = false;

    getFormBySlug(slug)
      .then((form) => {
        if (cancelled) return;
        if (isFormClosed(form)) setState({ kind: "closed", form });
        // Signing in inside someone else's site is not possible (the
        // browser walls off our storage there), so send them to the full page.
        else if (formIdentifiesRespondent(form.settings)) setState({ kind: "needs-sign-in", form });
        else setState({ kind: "open", form });
      })
      .catch((err) => {
        if (cancelled) return;
        setState(err instanceof ApiError && err.status === 404 ? { kind: "not-found" } : { kind: "error" });
      });

    return () => {
      cancelled = true;
    };
  }, [slug, projectKey]);

  // Report our height whenever it changes, so the host can size the
  // iframe to fit and there is never a scrollbar inside the widget.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      tellParent({ type: "pulse:resize", slug, height: Math.ceil(el.getBoundingClientRect().height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [slug]);

  let content: ReactNode;
  if (!projectKey) {
    content = (
      <Notice title="This widget is not set up yet.">
        The project key is missing. Add <code className="rounded bg-slate-100 px-1">?key=</code> and
        your project key to the end of the iframe&apos;s address.
      </Notice>
    );
  } else {
    switch (state.kind) {
      case "loading":
        content = <PublicFormSkeleton />;
        break;
      case "not-found":
        content = (
          // Same 404 for a closed form and a wrong slug — see /f/[slug]
          <Notice title="This form isn’t accepting responses.">
            It may have closed, or the address in the widget is mistyped.
          </Notice>
        );
        break;
      case "error":
        content = (
          <Notice title="This form did not load.">Check your connection and reload the page.</Notice>
        );
        break;
      case "closed":
        content = <ClosedFormState deadline={state.form.settings.deadline} />;
        break;
      case "needs-sign-in":
        content = (
          <Notice title="Answer this form on Pulse.">
            <p>This form records who responds, so you need to sign in to Pulse to answer it.</p>
            <a
              href={`/f/${encodeURIComponent(slug)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white hover:bg-[#0a1580]"
            >
              Open the form
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Notice>
        );
        break;
      case "open":
        content = (
          <RespondentForm
            form={state.form}
            mode="live"
            embed={{ projectKey }}
            onSubmitted={(response) => {
              setState({ kind: "submitted", form: state.form, response });
              tellParent({ type: "pulse:submitted", slug });
            }}
          />
        );
        break;
      case "submitted":
        content = (
          <SubmissionConfirmation
            formTitle={state.form.title}
            submittedAt={state.response.submitted_at}
            anonymous={state.form.settings.anonymous}
            thankYouMessage={state.form.settings.thank_you_message}
          />
        );
        break;
    }
  }

  return (
    // No min-height: this box's height IS the widget's height
    <div ref={rootRef} className="w-full bg-white">
      <main className="mx-auto w-full max-w-180 px-4 py-5 sm:px-6">{content}</main>
      <footer className="pb-3 text-center text-xs text-slate-500">
        Powered by{" "}
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-slate-700 underline underline-offset-2"
        >
          Pulse
        </a>
      </footer>
    </div>
  );
}
