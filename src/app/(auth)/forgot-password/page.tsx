"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Activity, ArrowLeft, CircleAlert, CircleCheck, Eye, EyeOff } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import {
  MIN_PASSWORD_LENGTH,
  RESET_CODE_LENGTH,
  requestPasswordReset,
  resetPassword,
  verifyResetCode,
} from "@/lib/auth-api";

type Step = "email" | "code" | "password" | "done";

const RESEND_COOLDOWN_SECONDS = 60;

const inputClass =
  "h-12 rounded-xl aria-invalid:border-red-300 aria-invalid:bg-red-50/60 aria-invalid:ring-red-200/60";
const primaryButtonClass =
  "h-12 w-full rounded-xl bg-[#050d63] text-sm font-semibold hover:bg-[#0a1580]";

/** One message per failure, worded for the step the person is on. */
function getResetErrorMessage(err: unknown, step: Step): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 0:
        return "We could not reach the server. Check your connection and try again — the server may take up to a minute to wake up.";
      case 404:
        return "The password reset service is unavailable on this server. Try again later or contact your administrator.";
      case 429:
        return "Too many requests. Wait before trying again or request a new code after the cooldown.";
      case 400:
        if (step === "code") return "That code is wrong or has expired. Check the email or request a new code.";
        if (step === "password") {
          return err.details[0] ?? "This reset has expired. Start again to get a new code.";
        }
        return "Enter a valid email address.";
    }
  }
  return "Something went wrong on our side. Please try again.";
}

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Count the resend cooldown down once a second. A timer is a genuine side
  // effect (something outside React), so useEffect is the right tool here.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timeout = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  /** Shared wrapper: clears old messages, shows loading, catches errors. */
  async function run(action: () => Promise<void>) {
    setError("");
    setNotice("");
    setIsSubmitting(true);
    try {
      await action();
    } catch (err) {
      setError(getResetErrorMessage(err, step));
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleEmailSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    run(async () => {
      await requestPasswordReset(email.trim());
      setStep("code");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    });
  }

  function handleResend() {
    run(async () => {
      await requestPasswordReset(email.trim());
      setCode("");
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice("If an account exists for this email, a new code has been sent. Check your email for a valid code; codes expire in 10 minutes.");
    });
  }

  function handleCodeSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.length !== RESET_CODE_LENGTH) {
      setError(`Enter the ${RESET_CODE_LENGTH}-digit code from the email.`);
      return;
    }
    run(async () => {
      const { resetToken } = await verifyResetCode(email.trim(), code);
      setResetToken(resetToken);
      setStep("password");
    });
  }

  function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Check locally first: instant feedback, no wasted request
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }
    run(async () => {
      await resetPassword(resetToken, password);
      // Don't keep secrets in memory longer than needed
      setPassword("");
      setConfirmPassword("");
      setResetToken("");
      setStep("done");
    });
  }

  function startOver() {
    setStep("email");
    setCode("");
    setError("");
    setNotice("");
  }

  const headings: Record<Step, { title: string; text: string }> = {
    email: {
      title: "Reset your password.",
      text: "Enter the email you sign in with. We will send you a 6-digit code.",
    },
    code: {
      title: "Check your email.",
      // Same wording whether or not the account exists, so this page can't
      // be used to find out who has an account ("account enumeration").
      text: `If an account exists for ${email.trim()}, we have sent a ${RESET_CODE_LENGTH}-digit code to it. It expires in 10 minutes.`,
    },
    password: {
      title: "Choose a new password.",
      text: `Use at least ${MIN_PASSWORD_LENGTH} characters. You will use it the next time you sign in.`,
    },
    done: {
      title: "Password updated.",
      text: "Your password has been changed. Sign in with your new password.",
    },
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#050d63] text-white">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </div>
        <span className="text-lg font-semibold text-slate-900">Pulse</span>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {step === "done" && (
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-green-600">
            <CircleCheck className="h-6 w-6" aria-hidden="true" />
          </span>
        )}

        {/* Focus-free announcement: screen readers hear each new step */}
        <div aria-live="polite">
          <h1 className="text-2xl font-semibold text-slate-900">{headings[step].title}</h1>
          <p className="mt-2 break-words text-sm text-slate-500">{headings[step].text}</p>
        </div>

        <div className="mt-6 space-y-5">
          {error && (
            <Alert
              variant="destructive"
              className="rounded-xl border-red-200 bg-red-50 px-4 py-3 text-red-700 *:data-[slot=alert-description]:text-red-700"
            >
              <CircleAlert className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {notice && (
            <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
              {notice}
            </p>
          )}

          {step === "email" && (
            <form onSubmit={handleEmailSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email">Work email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  aria-invalid={!!error}
                  className={inputClass}
                />
              </div>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className={primaryButtonClass}>
                {isSubmitting ? "Sending code…" : "Send code"}
              </Button>
            </form>
          )}

          {step === "code" && (
            <form onSubmit={handleCodeSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="code">Verification code</Label>
                <Input
                  id="code"
                  // text + inputMode, not type="number": codes can start with 0,
                  // and number inputs drop leading zeros and show spinners
                  type="text"
                  inputMode="numeric"
                  // Lets phones offer the code from the email/SMS automatically
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={RESET_CODE_LENGTH}
                  value={code}
                  // Keep digits only, so pasting "123 456" still works
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, RESET_CODE_LENGTH))}
                  placeholder="000000"
                  aria-invalid={!!error}
                  className={`${inputClass} text-center text-lg font-semibold tracking-[0.5em] tabular-nums`}
                />
              </div>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className={primaryButtonClass}>
                {isSubmitting ? "Checking…" : "Verify code"}
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  onClick={startOver}
                  className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
                >
                  Use a different email
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || isSubmitting}
                  className="font-medium text-[#050d63] hover:underline disabled:text-slate-500 disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {step === "password" && (
            <form onSubmit={handlePasswordSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    // Tells password managers to offer/save a new password
                    autoComplete="new-password"
                    autoFocus
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={!!error}
                    className={`${inputClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-900"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={!!error}
                  className={inputClass}
                />
              </div>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className={primaryButtonClass}>
                {isSubmitting ? "Saving…" : "Update password"}
              </Button>
              {error && error.includes("expired") && (
                <button type="button" onClick={startOver} className="text-sm font-medium text-[#050d63] hover:underline">
                  Start again
                </button>
              )}
            </form>
          )}

          {step === "done" && (
            <Link
              href="/signin"
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#050d63] text-sm font-semibold text-white hover:bg-[#0a1580]"
            >
              Back to sign in
            </Link>
          )}
        </div>

        {step !== "done" && (
          <Link
            href="/signin"
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to sign in
          </Link>
        )}
      </div>
    </main>
  );
}
