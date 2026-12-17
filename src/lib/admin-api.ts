import { ApiError, apiRequest } from "@/lib/api-client";
import type {
  ApiKey,
  CreatedApiKey,
  DataSource,
  NewUserInput,
  Project,
} from "@/types/admin";
import type { User, UserRole } from "@/types/auth";

/*
 * Admin screens: users, roles, projects and API keys. Admin only — the
 * API answers 403 for anyone else, whatever the frontend shows.
 *
 * ✅ ON THE BACKEND (Swagger, checked 2026-12-07)
 *   GET  /users?page&limit&role  → { items: User[], page, limit, total }
 *   POST /users  { name, email, password, role }  → User   (409 = email taken)
 *   PATCH /users/{id}/role { role }  → updated safe User fields
 *
 * ⚠️ PROPOSED CONTRACT — NOT ON THE BACKEND YET (BE1-12).
 * Sent to the backend team; update the paths/fields here when they ship.
 *   GET    /projects                                    → Project[]
 *   POST   /projects                           { name }  → Project
 *   GET    /projects/{id}/api-keys                      → ApiKey[]
 *   POST   /projects/{id}/api-keys             { name }  → ApiKey + { secret }
 *          (secret returned ONCE; the server keeps only a hash)
 *   DELETE /projects/{id}/api-keys/{keyId}             → 204 (revoke)
 *
 * Until then, projects and keys fall back to an in-browser PREVIEW when the
 * endpoint 404s, and the page says so. Role changes do NOT fall back: a
 * real user's role must never look changed when it isn't.
 */

const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API === "true";

/* ---------- Users (real) ---------- */

interface ApiUsersPage {
  items: User[];
  page: number;
  limit: number;
  total: number;
}

/** Every user, newest first. GET /users allows at most 100 per page. */
export async function listUsers(): Promise<User[]> {
  if (USE_MOCK_API) return mockUsers.list();

  const all: User[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await apiRequest<ApiUsersPage>(`/users?page=${page}&limit=100`);
    all.push(...result.items);
    if (all.length >= result.total || result.items.length === 0) break;
  }
  return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function createUser(input: NewUserInput): Promise<User> {
  if (USE_MOCK_API) return mockUsers.create(input);
  return apiRequest<User>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Thrown when an admin endpoint has not been built on the backend yet. */
export class NotAvailableYetError extends Error {
  constructor(feature: string) {
    super(`${feature} is not available on the server yet.`);
    this.name = "NotAvailableYetError";
  }
}

/** PATCH /users/{id}/role { role }. */
export async function updateUserRole(id: string, role: UserRole): Promise<User> {
  if (USE_MOCK_API) return mockUsers.setRole(id, role);
  return apiRequest<User>(`/users/${encodeURIComponent(id)}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

/* ---------- Projects and API keys (proposed) ---------- */

/** Use the real endpoint; if it doesn't exist yet (404), use the preview. */
async function realOrPreview<T>(
  real: () => Promise<T>,
  preview: () => T,
): Promise<{ data: T; source: DataSource }> {
  if (USE_MOCK_API) return { data: preview(), source: "preview" };
  try {
    return { data: await real(), source: "api" };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { data: preview(), source: "preview" };
    }
    throw err;
  }
}

/**
 * Projects, each with its keys. `source` tells the page whether this is
 * real data; pass it back to the calls below so they use the same place.
 */
export async function listProjectsWithKeys(): Promise<{
  projects: (Project & { keys: ApiKey[] })[];
  source: DataSource;
}> {
  const { data: projects, source } = await realOrPreview(
    () => apiRequest<Project[]>("/projects"),
    () => previewStore.read().projects,
  );

  const withKeys = await Promise.all(
    projects.map(async (project) => ({
      ...project,
      keys:
        source === "api"
          ? await apiRequest<ApiKey[]>(`/projects/${project.id}/api-keys`)
          : previewStore.read().keys.filter((k) => k.project_id === project.id),
    })),
  );

  return { projects: withKeys, source };
}

export async function createProject(name: string, source: DataSource): Promise<Project> {
  if (source === "api") {
    return apiRequest<Project>("/projects", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  }
  const project: Project = {
    id: crypto.randomUUID(),
    name,
    created_at: new Date().toISOString(),
  };
  previewStore.update((s) => ({ ...s, projects: [...s.projects, project] }));
  return project;
}

export async function createApiKey(
  projectId: string,
  name: string,
  source: DataSource,
): Promise<CreatedApiKey> {
  if (source === "api") {
    return apiRequest<CreatedApiKey>(`/projects/${projectId}/api-keys`, {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  }
  // Like a real server: make a random secret, keep only its prefix
  const secret = `pk_${randomHex(32)}`;
  const key: ApiKey = {
    id: crypto.randomUUID(),
    project_id: projectId,
    name,
    prefix: secret.slice(0, 9),
    created_at: new Date().toISOString(),
    revoked_at: null,
  };
  previewStore.update((s) => ({ ...s, keys: [...s.keys, key] }));
  return { ...key, secret };
}

export async function revokeApiKey(
  projectId: string,
  keyId: string,
  source: DataSource,
): Promise<void> {
  if (source === "api") {
    await apiRequest<void>(`/projects/${projectId}/api-keys/${keyId}`, {
      method: "DELETE",
    });
    return;
  }
  previewStore.update((s) => ({
    ...s,
    keys: s.keys.map((k) =>
      k.id === keyId ? { ...k, revoked_at: new Date().toISOString() } : k,
    ),
  }));
}

/* ---------- Preview store (this browser only) ---------- */

function randomHex(bytes: number) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (b) => b.toString(16).padStart(2, "0")).join("");
}

interface PreviewState {
  projects: Project[];
  keys: ApiKey[];
}

const PREVIEW_KEY = "pulse-admin-preview";

const previewStore = {
  read(): PreviewState {
    try {
      const raw = localStorage.getItem(PREVIEW_KEY);
      if (raw) return JSON.parse(raw) as PreviewState;
    } catch {
      // Corrupt or blocked storage: start again below
    }
    const seeded: PreviewState = {
      projects: [
        {
          id: crypto.randomUUID(),
          name: "Pulse sentiment service",
          created_at: new Date().toISOString(),
        },
      ],
      keys: [],
    };
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(seeded));
    return seeded;
  },
  update(change: (state: PreviewState) => PreviewState) {
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(change(this.read())));
  },
};

/* ---------- Mock users (NEXT_PUBLIC_USE_MOCK_API=true only) ---------- */

const mockUserList: User[] = [
  { id: "u-1", name: "Amina Admin", email: "admin@pulse.dev", role: "admin", created_at: "2026-01-01T00:00:00.000Z" },
  { id: "u-2", name: "Casey Creator", email: "creator@pulse.dev", role: "creator", created_at: "2026-01-02T00:00:00.000Z" },
  { id: "u-3", name: "Remi Respondent", email: "remi@pulse.dev", role: "respondent", created_at: "2026-01-03T00:00:00.000Z" },
];

const mockUsers = {
  async list() {
    return [...mockUserList].reverse();
  },
  async create(input: NewUserInput) {
    if (mockUserList.some((u) => u.email === input.email)) {
      throw new ApiError("A user with this email already exists", 409);
    }
    const user: User = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      role: input.role,
      created_at: new Date().toISOString(),
    };
    mockUserList.push(user);
    return user;
  },
  async setRole(id: string, role: UserRole) {
    const user = mockUserList.find((u) => u.id === id);
    if (!user) throw new ApiError("User not found", 404);
    user.role = role;
    return { ...user };
  },
};
