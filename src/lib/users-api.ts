import { apiRequest } from "@/lib/api-client";
import type { User, UserRole } from "@/types/auth";

export interface UserPage {
  items: User[];
  page: number;
  limit: number;
  total: number;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export function getUsers({
  page,
  limit,
  role,
}: {
  page: number;
  limit: number;
  role?: UserRole;
}): Promise<UserPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (role) params.set("role", role);
  return apiRequest<UserPage>(`/users?${params.toString()}`);
}

export function createUser(input: CreateUserInput): Promise<User> {
  return apiRequest<User>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
