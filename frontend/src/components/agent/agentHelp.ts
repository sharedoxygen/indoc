const actions: Record<string, string> = {
  list_documents: "Review document list",
  search_documents: "Search documents",
  read_document: "Read document",
  summarize_document: "Summarize document",
  compare_documents: "Compare documents",
};

export function actionLabel(action: string | null) {
  return action && Object.hasOwnProperty.call(actions, action)
    ? actions[action]
    : "Research step";
}

export const INSTRUMENT_HELP = {
  budget: {
    title: "Step budget",
    body: "Completed research steps as a share of the limit. A brief can finish before using the full budget.",
  },
  tempo: {
    title: "Steps per minute",
    body: "Completed steps divided by elapsed minutes. The rate stops updating when the run ends.",
  },
  coverage: {
    title: "Tools used",
    body: "Share of available research tools used in completed steps. Writing the final brief is not a tool step.",
  },
} as const;

export const AGENT_HELP = {
  askFollowUp: "Ask a question about this brief using the selected documents.",
  followUpHistory: "Open previous follow-up conversations.",
  scope: "Choose which documents to include in your research.",
  missionGoal:
    "Enter an objective, such as “Compare renewal terms across these contracts.”",
  launch: "Research the selected documents and prepare a brief.",
  abort: "Stop research.",
  maxSteps:
    "Limit the number of research steps. A higher limit allows more investigation and may take longer.",
  controlTower: "View elapsed time, completed steps and research activity.",
  progress:
    "Step budget, average steps per minute and tools used for this run.",
  briefFilter:
    "Filter briefs by objective, answer or status. The current brief stays open.",
} as const;
