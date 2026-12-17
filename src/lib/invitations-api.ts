import { apiRequest } from "@/lib/api-client";
import type { User } from "@/types/auth";

export interface SendInvitationsResult {
  sentCount: number;
}

/** Registered respondent accounts available for a form invitation. */
export async function getActiveRespondents(): Promise<User[]> {
  const respondents: User[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await apiRequest<{
      items: User[];
      page: number;
      limit: number;
      total: number;
    }>(`/users?page=${page}&limit=100&role=respondent`);
    respondents.push(...result.items);
    if (respondents.length >= result.total || result.items.length === 0) break;
  }

  return respondents.filter((user) => user.status?.toLowerCase() === "active");
}

/**
 * POST /forms/{id}/invitations. The server uses the saved invitation settings,
 * checks ownership/role and published status, and returns { sentCount }.
 */
export function sendFormInvitations(formId: string): Promise<SendInvitationsResult> {
  return apiRequest<SendInvitationsResult>(
    `/forms/${encodeURIComponent(formId)}/invitations`,
    { method: "POST" },
  );
}
