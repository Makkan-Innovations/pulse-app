import { ApiError, apiRequest } from "@/lib/api-client";
import type { AuthTokens, User } from "@/types/auth";

// POST /auth/login — public, so don't send any old token along.
export function login(email: string, password: string): Promise<AuthTokens> {
  return apiRequest<AuthTokens>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
    auth: false,
  });
}

// GET /auth/me — requires the bearer token (attached by apiRequest).
export function getCurrentUser(): Promise<User> {
  return apiRequest<User>("/auth/me");
}

/* ---------- Password reset ----------
 *
 * ⚠️ PROPOSED CONTRACT — NOT ON THE BACKEND YET (checked 2026-12-04: the
 * Swagger spec only has /auth/login and /auth/me; these paths return 404).
 * Sent to the backend team for confirmation. When they ship, update the
 * paths/fields below to match — nothing else in the app needs to change.
 *
 *   1. POST /auth/forgot-password  { email }               → 200 (always)
 *   2. POST /auth/verify-reset-code { email, code }        → { resetToken }
 *   3. POST /auth/reset-password   { resetToken, newPassword } → 200
 *
 * Until then:
 *   - real API: the calls 404 and the page says reset isn't available yet;
 *   - NEXT_PUBLIC_USE_MOCK_API=true: a fake backend below, so the whole
 *     flow can be clicked through. The mock code is always 123456.
 */

const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API === "true";

export const RESET_CODE_LENGTH = 6;
export const MIN_PASSWORD_LENGTH = 8; // same rule the login endpoint enforces

/** Step 1: ask the server to email a reset code. */
export function requestPasswordReset(email: string): Promise<void> {
  if (USE_MOCK_API) return mockReset.request(email);
  return apiRequest<void>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
    auth: false,
  });
}

/** Step 2: trade the emailed code for a short-lived reset token. */
export function verifyResetCode(
  email: string,
  code: string,
): Promise<{ resetToken: string }> {
  if (USE_MOCK_API) return mockReset.verify(email, code);
  return apiRequest<{ resetToken: string }>("/auth/verify-reset-code", {
    method: "POST",
    body: JSON.stringify({ email, code }),
    auth: false,
  });
}

/** Step 3: set the new password using the token from step 2. */
export function resetPassword(resetToken: string, newPassword: string): Promise<void> {
  if (USE_MOCK_API) return mockReset.reset(resetToken, newPassword);
  return apiRequest<void>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ resetToken, newPassword }),
    auth: false,
  });
}

/* ---------- Mock backend (offline development only) ---------- */

const MOCK_CODE = "123456";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const mockReset = {
  async request(email: string) {
    await wait(600);
    console.info(`[mock] Password reset code for ${email}: ${MOCK_CODE}`);
  },
  async verify(email: string, code: string) {
    await wait(600);
    if (code !== MOCK_CODE) {
      throw new ApiError("Invalid or expired code", 400);
    }
    return { resetToken: `mock-reset-token:${email}` };
  },
  async reset(resetToken: string, newPassword: string) {
    await wait(600);
    if (!resetToken.startsWith("mock-reset-token:")) {
      throw new ApiError("Reset link expired", 400);
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new ApiError("Password too short", 400, [
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      ]);
    }
  },
};
