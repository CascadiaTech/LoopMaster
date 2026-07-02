const DEFENSIVE_PATTERNS = [
  /already implemented/i,
  /already fixed/i,
  /already complete/i,
  /already done/i,
  /already exists on this branch/i,
  /already on this branch/i,
  /issue #?\d+ is already/i,
  /is already implemented/i,
  /is implemented on/i,
  /no (?:code )?changes (?:are )?needed/i,
  /nothing (?:more )?to (?:do|fix|change)/i,
  /fix is already (?:complete|correct|in place|done)/i,
  /implementation is (?:already )?complete/i,
  /summary of (?:what was |the )?(?:already )?done/i,
  /meets the acceptance criteria/i,
  /changes? (?:have|has) already been/i,
  /code is correct/i,
  /no further changes/i,
  /the (?:fix|implementation|feature) (?:is|was) (?:already )?(?:in place|done|complete|correct|working)/i,
  /(?:issue|task|request) .{0,20}(?:is|was) (?:already )?(?:resolved|addressed|satisfied|fulfilled)/i,
];

export function isDefensiveAgentResponse(summary: string | undefined): boolean {
  if (!summary?.trim()) {
    return false;
  }

  return DEFENSIVE_PATTERNS.some((pattern) => pattern.test(summary));
}

export const FEEDBACK_ADDRESSED_MARKER = "FEEDBACK_ADDRESSED:";

export function hasFeedbackAddressedMarker(summary: string | undefined): boolean {
  return Boolean(summary?.includes(FEEDBACK_ADDRESSED_MARKER));
}

export function feedbackResponseRejected(
  mode: "initial" | "feedback",
  summary: string | undefined
): string | undefined {
  if (mode !== "feedback") {
    return undefined;
  }

  if (isDefensiveAgentResponse(summary)) {
    return "Agent claimed the issue was already fixed instead of addressing tester feedback.";
  }

  if (!hasFeedbackAddressedMarker(summary)) {
    return "Agent did not include a FEEDBACK_ADDRESSED section explaining changes for the tester feedback.";
  }

  return undefined;
}
