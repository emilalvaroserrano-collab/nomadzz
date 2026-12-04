export const JOB_STATES = [
  "CREATED",
  "VALIDATING",
  "PLANNING",
  "SELECTING_CONCEPT",
  "STORYBOARDING",
  "GENERATING_REFERENCES",
  "AWAITING_APPROVAL",
  "GENERATING_VIDEO",
  "GENERATING_AUDIO",
  "COMPOSING",
  "TECHNICAL_QA",
  "CREATIVE_QA",
  "REGENERATING",
  "FINALIZED",
  "FAILED",
  "CANCELLED",
] as const;

export type JobState = (typeof JOB_STATES)[number];

export type JobRecord = {
  id: string;
  projectId: string;
  state: JobState;
  progress: number | null;
  currentStage: string;
  provider: string | null;
  model: string | null;
  providerJobId: string | null;
  attempt: number;
  maxAttempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

const TRANSITIONS: Record<JobState, JobState[]> = {
  CREATED: ["VALIDATING", "CANCELLED"],
  VALIDATING: ["PLANNING", "FAILED", "CANCELLED"],
  PLANNING: ["SELECTING_CONCEPT", "FAILED", "CANCELLED"],
  SELECTING_CONCEPT: ["STORYBOARDING", "FAILED", "CANCELLED"],
  STORYBOARDING: ["GENERATING_REFERENCES", "AWAITING_APPROVAL", "FAILED", "CANCELLED"],
  GENERATING_REFERENCES: ["AWAITING_APPROVAL", "FAILED", "CANCELLED"],
  AWAITING_APPROVAL: ["GENERATING_VIDEO", "GENERATING_AUDIO", "STORYBOARDING", "CANCELLED"],
  GENERATING_VIDEO: ["GENERATING_AUDIO", "COMPOSING", "FAILED", "CANCELLED"],
  GENERATING_AUDIO: ["COMPOSING", "FAILED", "CANCELLED"],
  COMPOSING: ["TECHNICAL_QA", "FAILED", "CANCELLED"],
  TECHNICAL_QA: ["CREATIVE_QA", "FAILED"],
  CREATIVE_QA: ["FINALIZED", "REGENERATING", "FAILED"],
  REGENERATING: ["GENERATING_VIDEO", "COMPOSING", "FAILED", "CANCELLED"],
  FINALIZED: [],
  FAILED: ["VALIDATING", "GENERATING_VIDEO"],
  CANCELLED: [],
};

export function createJob(projectId: string, now = new Date().toISOString()): JobRecord {
  return {
    id: `job-${projectId}`,
    projectId,
    state: "CREATED",
    progress: null,
    currentStage: "Waiting to start",
    provider: null,
    model: null,
    providerJobId: null,
    attempt: 1,
    maxAttempts: 2,
    errorCode: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionJob(
  job: JobRecord,
  next: JobState,
  patch: Partial<Omit<JobRecord, "id" | "projectId" | "createdAt">> = {},
  now = new Date().toISOString(),
): JobRecord {
  if (!TRANSITIONS[job.state].includes(next)) {
    throw new Error(`Cannot move a job from ${job.state} to ${next}.`);
  }
  return {
    ...job,
    ...patch,
    state: next,
    progress: patch.progress === undefined ? null : patch.progress,
    updatedAt: now,
  };
}

export type ProviderError = {
  status: number;
  retryAfterMs?: number;
  message: string;
};

export function retryDecision(error: ProviderError, attempt: number, maxAttempts: number) {
  if (error.status === 401 || error.status === 403) {
    return { retry: false, reason: "Authentication failed. Correct the provider credential and try again." };
  }
  if (error.status === 400) {
    return { retry: false, reason: "The provider rejected the request. Adjust the prompt or model and resubmit." };
  }
  if (error.status === 402 || /credit|quota|insufficient/i.test(error.message)) {
    return { retry: false, reason: "The provider reported insufficient credits. Add credits before retrying." };
  }
  if (attempt >= maxAttempts) {
    return { retry: false, reason: "Retry budget is exhausted." };
  }
  if (error.status === 429) {
    return { retry: true, delayMs: error.retryAfterMs ?? 2000, reason: "Rate limited. Waiting before one retry." };
  }
  if (error.status === 0 || error.status >= 500) {
    return { retry: true, delayMs: 1000 * attempt, reason: "Transient provider failure. One bounded retry." };
  }
  return { retry: false, reason: error.message || "The provider returned an error that will not be retried." };
}

export function shouldSubmitPaidGeneration(job: Pick<JobRecord, "providerJobId">): boolean {
  return !job.providerJobId;
}
