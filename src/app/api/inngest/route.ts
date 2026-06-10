import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { gradeSubmission } from "@/inngest/functions/grade-submission";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [gradeSubmission],
});
