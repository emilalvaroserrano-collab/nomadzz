import assert from "node:assert/strict";
import test from "node:test";
import { createJob, retryDecision, shouldSubmitPaidGeneration, transitionJob } from "./jobs.ts";

test("a job walks the production states and keeps its provider job id", () => {
  let job = createJob("project-1", "2026-12-04T00:00:00.000Z");
  job = transitionJob(job, "VALIDATING");
  job = transitionJob(job, "PLANNING");
  job = transitionJob(job, "SELECTING_CONCEPT");
  job = transitionJob(job, "STORYBOARDING");
  job = transitionJob(job, "AWAITING_APPROVAL");
  job = transitionJob(job, "GENERATING_VIDEO", { provider: "xai", providerJobId: "req-123", model: "grok-imagine-video-1.5" });
  assert.equal(job.providerJobId, "req-123");
  assert.equal(shouldSubmitPaidGeneration(job), false);
  const recovered = { ...job, state: job.state };
  assert.equal(recovered.providerJobId, "req-123");
  assert.equal(shouldSubmitPaidGeneration(recovered), false);
});

test("authentication failures do not retry and transient failures retry once", () => {
  const auth = retryDecision({ status: 401, message: "unauthorized" }, 1, 2);
  assert.equal(auth.retry, false);
  const rate = retryDecision({ status: 429, message: "slow down", retryAfterMs: 1500 }, 1, 2);
  assert.equal(rate.retry, true);
  assert.equal(rate.delayMs, 1500);
  const exhausted = retryDecision({ status: 503, message: "down" }, 2, 2);
  assert.equal(exhausted.retry, false);
});

test("illegal stage jumps are rejected", () => {
  const job = createJob("project-2");
  assert.throws(() => transitionJob(job, "FINALIZED"));
});
