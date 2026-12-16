export type FormStatus = "draft" | "published" | "closed";
export type InvitationSendMode = "manual" | "on_publish";
export type InvitationRecipientMode = "all_active" | "selected";

export type FormType = "feedback" | "job_application" | "poll" | "survey";

export type QuestionType =
  | "short_text"
  | "long_text"
  | "multiple_choice"
  | "rating"
  | "file_upload";

export interface FormSettings {
  anonymous: boolean;
  one_response: boolean;
  deadline: string | null; // "YYYY-MM-DD"
  /**
   * Respondents may see their own submitted answers afterwards.
   * Always false on anonymous forms: there is no account to tie them to.
   */
  show_own_answers?: boolean;
  /** Respondents may see the form's overall results after responding. */
  show_results_to_respondents?: boolean;
  /** Shown on the confirmation screen after submitting */
  thank_you_message?: string;
  invitation_send_mode?: InvitationSendMode;
  invitation_recipient_mode?: InvitationRecipientMode;
  invitation_recipient_ids?: string[];
}

export interface FormQuestion {
  id: string;
  type: QuestionType;
  label: string;
  required: boolean;
  help_text?: string;
  config?: {
    min?: number;
    max?: number;
    options?: string[];
    max_length?: number;
    /** Short text only: "email" checks the answer is an email address. */
    input_format?: "email";
    max_file_size_mb?: number;
    allowed_file_types?: string[];
    allow_multiple_answers?: boolean;
  };
}

export interface Form {
  form_id: string;
  version: number;
  title: string;
  description?: string;
  type: FormType;
  status: FormStatus;
  settings: FormSettings;
  questions: FormQuestion[];
  /** Set when the form is published. Public link: /f/{share_slug} */
  share_slug?: string;
  /** ID of the user who created the form. Admins look up the name via GET /users. */
  owner_id?: string;
  created_at?: string; // ISO date
  /** When it was deleted; only on GET /forms/deleted. */
  deleted_at?: string;
  /** Total submitted responses; supplied by GET /forms. */
  response_count?: number;
  /** Number of questions; supplied by GET /forms. */
  question_count?: number;
  /** Whether the signed-in respondent has already submitted to this form. */
  has_responded?: boolean;
}

/** Why the signed-in person cannot answer a form right now. */
export type RespondentBlockReason =
  | "form_closed"
  | "deadline_passed"
  | "sign_in_required"
  | "already_responded";

/** GET /forms/{id}/my-status: the signed-in person's state for one form. */
export interface RespondentStatus {
  has_responded: boolean;
  can_respond: boolean;
  reason: RespondentBlockReason | null;
  can_view_own_answers: boolean;
  can_view_results: boolean;
}

/** A form the signed-in respondent has submitted (GET /forms/completed). */
export interface CompletedForm extends Form {
  last_submitted_at: string;
  submission_count: number;
  /** Still open: published and not past its deadline. */
  accepting_responses: boolean;
  /** Open, and allows more than one response per person. */
  can_respond_again: boolean;
}

/* ---------- What respondents may see ---------- */

/** One of your own responses (GET /forms/{id}/responses/mine). */
export interface OwnResponse {
  id: string;
  submitted_at: string;
  /** In question order; unanswered questions are left out. */
  answers: { questionId: string; label: string; type: QuestionType; value: SubmitAnswer["value"] }[];
}

/**
 * Totals only (GET /forms/{id}/responses/results): never individual text
 * answers, files or names.
 */
export interface RespondentResults {
  response_count: number;
  questions: {
    question_id: string;
    label: string;
    type: QuestionType;
    answer_count: number;
    option_counts?: { option: string; count: number }[];
    average?: number | null;
    min?: number | null;
    max?: number | null;
  }[];
}

/* ---------- Responses ---------- */

/**
 * An attached file. The file itself is uploaded first
 * (POST /forms/{formId}/questions/{questionId}/files); the answer holds
 * the reference the upload returns.
 */
export interface FileAnswer {
  name: string;
  size: number; // bytes
  /** Signed link returned by the upload endpoint (absent in preview/mock) */
  url?: string;
  type?: string; // MIME type, only known for files picked in this browser
}

/**
 * What one answer holds, by question type:
 * short/long text → string, single choice → string, multi choice → string[],
 * rating → number, file upload → FileAnswer[]. null = not answered.
 */
export type AnswerValue = string | string[] | number | FileAnswer[] | null;

// Mirrors the API's SubmitAnswerDto: { questionId, value }
export interface SubmitAnswer {
  questionId: string;
  value: Exclude<AnswerValue, null>;
}

/** Who sent a response. Only ever present on non-anonymous forms. */
export interface ResponseRespondent {
  id?: string;
  name?: string;
  email?: string;
}

export interface FormResponse {
  id: string;
  form_id: string;
  submitted_at: string; // ISO date
  answers: SubmitAnswer[];
  respondent?: ResponseRespondent;
}
