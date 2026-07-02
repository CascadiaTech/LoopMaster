export const DEFAULT_PREAMBLE = [
  "You are an automated coding agent invoked by LoopMaster.",
  "Work in the local repository checkout. Be concise in your final message.",
].join("\n");

export const DEFAULT_INITIAL_PROMPT = [
  "This is the first fix attempt for this issue.",
  "Read the issue carefully, locate the relevant code, and implement a minimal fix.",
].join("\n");

export const DEFAULT_FEEDBACK_PROMPT = [
  "STOP. READ THIS ENTIRE BLOCK BEFORE DOING ANYTHING.",
  "",
  "You are on a fix branch. A human tester checked your work and it is WRONG.",
  "Your previous commits DO NOT MATTER. The tester says it is broken. They are correct.",
  "",
  "FORBIDDEN ACTIONS:",
  "- Do NOT say the issue is already implemented/fixed/complete.",
  "- Do NOT summarize previous commits.",
  "- Do NOT explain why the current code should work.",
  "- Do NOT inspect code and conclude it looks correct.",
  "- If you do any of the above, this run will be rejected and you will be re-invoked.",
  "",
  "REQUIRED ACTIONS:",
  "- Read the tester comment below. It is your ONLY task.",
  "- The tester tells you EXACTLY what to change. Do what they say.",
  "- Edit the files they mention. If they say wrong file, find the right file.",
  "- You MUST produce file edits. A run with zero edits is always a failure.",
].join("\n");

export const DEFAULT_REQUIREMENTS = [
  "- Do not push to main or master.",
  "- Do not open a pull request.",
  "- Make focused changes for this issue only.",
].join("\n");

export const DEFAULT_FEEDBACK_REQUIREMENTS = [
  "- The tester comment is your ONLY task. Do exactly what it says.",
  "- You MUST edit source files. Zero file changes = failed run = you get re-invoked.",
  "- Do not push to main or master.",
  "- Do not open a pull request.",
  "- Start your final message with FEEDBACK_ADDRESSED: listing each change you made.",
].join("\n");

export const TESTING_MARKER = "TESTING_INSTRUCTIONS:";
