export const TASK_QUEUE = "loopmaster-agents";

/** Max feedback reruns before a workflow exits (safety valve). */
export const MAX_FEEDBACK_ITERATIONS = 10;

/** Default poll interval when waiting for GitHub feedback. */
export const FEEDBACK_POLL_INTERVAL = "60s";

/** Cursor agent runs can take a long time. */
export const AGENT_ACTIVITY_TIMEOUT = "2 hours";

/** GitHub / git prep steps. */
export const SHORT_ACTIVITY_TIMEOUT = "5 minutes";
