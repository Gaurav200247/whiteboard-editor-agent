/** Starter prompts shown when the agent is idle: three questions and one edit. */
export const SUGGESTIONS: Array<{ label: string; prompt: string }> = [
  { label: "Summarize", prompt: "Summarize this board: what is on it and how does it fit together?" },
  { label: "Connections", prompt: "Which services talk to Payments DB?" },
  { label: "Draw", prompt: "Draw a flowchart of a user login flow" },
  { label: "Edit", prompt: "Rename Auth Service to Identity and make it green" },
];
