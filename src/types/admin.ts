import type { UserRole } from "@/types/auth";

// POST /users — CreateUserDto (Swagger). There is no public signup or
// email invite: the admin sets an initial password and shares it.
export interface NewUserInput {
  name: string;
  email: string;
  password: string; // min 8 characters
  role: UserRole;
}

/* ---------- Proposed (BE1-11 / BE1-12, not on the backend yet) ---------- */

/** Something that calls the Pulse API with its own keys (an app, a script). */
export interface Project {
  id: string;
  name: string;
  created_at: string; // ISO
}

/**
 * An API key as listed. The secret itself is never listed — the server
 * stores only a hash — so all we can show afterwards is its prefix.
 */
export interface ApiKey {
  id: string;
  project_id: string;
  name: string;
  prefix: string; // first characters of the secret, e.g. "pk_3fa9c1"
  created_at: string;
  revoked_at: string | null;
}

/** Returned once, by the create call only: the full secret. */
export interface CreatedApiKey extends ApiKey {
  secret: string;
}

/** Where a screen's data came from: the real API, or the in-browser preview. */
export type DataSource = "api" | "preview";
