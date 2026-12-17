"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy } from "lucide-react";

import { ROLES, ROLE_INFO } from "@/components/admin/user-role-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCopy } from "@/hooks/use-copy";
import { ApiError } from "@/lib/api-client";
import { createUser } from "@/lib/admin-api";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth-api";
import type { User, UserRole } from "@/types/auth";

const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#050d63] aria-invalid:border-red-400";
const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60";
const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50";

/** A readable random password (no 0/O or 1/l look-alikes). */
function generatePassword(length = 14) {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (v) => alphabet[v % alphabet.length]).join("");
}

/**
 * Add someone to Pulse. There is no signup or email invite on the backend:
 * the admin sets a first password and passes it on privately.
 */
export function InviteUserDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (user: User) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("creator");
  const [password, setPassword] = useState(() => generatePassword());
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [created, setCreated] = useState<User | null>(null);
  const { copy, status: copyStatus } = useCopy();

  function reset() {
    setName("");
    setEmail("");
    setRole("creator");
    setPassword(generatePassword());
    setErrors([]);
    setCreated(null);
  }

  function handleOpenChange(next: boolean) {
    // Forget everything on close — including the password
    if (!next) reset();
    onOpenChange(next);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const problems: string[] = [];
    if (!name.trim()) problems.push("Enter their name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) problems.push("Enter a valid email address.");
    if (password.length < MIN_PASSWORD_LENGTH) {
      problems.push(`The password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    setErrors(problems);
    if (problems.length) return;

    setIsSaving(true);
    try {
      const user = await createUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
      });
      setCreated(user);
      onCreated(user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrors(["Someone with this email already has an account."]);
      } else if (err instanceof ApiError && err.status === 400 && err.details.length) {
        setErrors(err.details);
      } else if (err instanceof ApiError && err.status === 403) {
        setErrors(["Only admins can add people."]);
      } else {
        setErrors(["Could not add this person. Please try again."]);
      }
    } finally {
      setIsSaving(false);
    }
  }

  const signInDetails = created
    ? `Pulse sign-in\nEmail: ${created.email}\nPassword: ${password}\n${window.location.origin}/signin`
    : "";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>{created.name} can now sign in</DialogTitle>
              <DialogDescription>
                Send them these details privately (not in a group chat). The
                password is not shown again after you close this.
              </DialogDescription>
            </DialogHeader>

            <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-xs leading-relaxed text-slate-800">
              {signInDetails}
            </pre>
            {copyStatus === "failed" && (
              <p role="alert" className="text-xs text-red-600">
                Could not copy automatically — select the text above and copy it.
              </p>
            )}

            <DialogFooter>
              <button type="button" className={secondaryButton} onClick={() => handleOpenChange(false)}>
                Done
              </button>
              <button type="button" className={primaryButton} onClick={() => copy(signInDetails)}>
                {copyStatus === "copied" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copyStatus === "copied" ? "Copied" : "Copy details"}
              </button>
            </DialogFooter>
          </>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Add a person</DialogTitle>
              <DialogDescription>
                They sign in with this email and the password below.
              </DialogDescription>
            </DialogHeader>

            {errors.length > 0 && (
              <ul role="alert" className="list-disc rounded-lg bg-red-50 py-2 pr-3 pl-7 text-sm text-red-700">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}

            <label className="grid gap-1.5 text-sm font-medium text-slate-800">
              Name
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-slate-800">
              Email
              <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </label>

            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-sm font-medium text-slate-800">Role</legend>
              {ROLES.map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 ${
                    role === r ? "border-[#050d63] bg-[#f3f5ff]" : "border-slate-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={r}
                    checked={role === r}
                    onChange={() => setRole(r)}
                    className="mt-1 accent-[#050d63]"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{ROLE_INFO[r].label}</span>
                    <span className="block text-xs text-slate-500">{ROLE_INFO[r].description}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="grid gap-1.5">
              <label htmlFor="new-user-password" className="text-sm font-medium text-slate-800">
                First password
              </label>
              <div className="flex gap-2">
                <input
                  id="new-user-password"
                  className={`${inputClass} font-mono`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-describedby="new-user-password-hint"
                />
                <button type="button" className={secondaryButton} onClick={() => setPassword(generatePassword())}>
                  New
                </button>
              </div>
              <p id="new-user-password-hint" className="text-xs text-slate-500">
                At least {MIN_PASSWORD_LENGTH} characters. A random one is filled in for you.
              </p>
            </div>

            <DialogFooter>
              <button type="button" className={secondaryButton} onClick={() => handleOpenChange(false)}>
                Cancel
              </button>
              <button type="submit" className={primaryButton} disabled={isSaving}>
                {isSaving ? "Adding…" : "Add person"}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
