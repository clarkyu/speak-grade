import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "speak-grade" });

export const SUBMISSION_SUBMITTED = "submission.submitted" as const;

export interface SubmissionSubmittedEvent {
  data: { submissionId: string };
}
