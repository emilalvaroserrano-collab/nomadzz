import { strategySchema, storyboardSchema, type StoryboardInput, type StrategyInput } from "./schemas.ts";

export type Plan = { strategy: StrategyInput; storyboard: StoryboardInput };

const LOCK = "IDENTITY LOCK";

export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw new Error("Model response was not valid JSON.");
  }
}

function identityLine(board: StoryboardInput): string {
  const people = board.characterRegistry.map((person) => person.description.trim()).filter(Boolean);
  return people.join(" ") || "one specific traveler, with the same face, hair, and clothing in every frame";
}

export function craftStillPrompt(board: StoryboardInput, scene: StoryboardInput["scenes"][number]): string {
  if (scene.imagePrompt.startsWith(LOCK)) return scene.imagePrompt;
  const avoid = scene.negativePrompt.trim() || "readable text, logos, watermarks, costume change, face change";
  return [
    `${LOCK}. Same person in every scene: ${identityLine(board)}. Face, age, hair, skin tone, and clothing stay identical.`,
    `Photorealistic ${board.aspectRatio} advertising still. ${board.visualStyle}.`,
    scene.imagePrompt.trim(),
    `Avoid: ${avoid}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function composeCommercialVideoPrompt(board: StoryboardInput): string {
  const beats = board.scenes
    .map((scene) => `${scene.start}–${scene.end}s (${scene.purpose}): ${scene.videoPrompt || scene.characterAction}`)
    .join("\n");
  return [
    `Photorealistic ${board.aspectRatio} social advertisement, ${board.duration} seconds, one continuous commercial.`,
    board.visualStyle,
    `${LOCK}. ${identityLine(board)}. The same face, hair, skin tone, clothing, and signature prop in every second. No identity drift, no costume change, no second person replacing the hero.`,
    beats,
    `Spoken line, do not render as text: ${board.narration}`,
    "No on-screen text, logos, watermarks, or subtitles.",
  ].join("\n");
}

export function normalizePlan(raw: unknown): Plan {
  if (!raw || typeof raw !== "object") throw new Error("Plan payload was empty.");
  const record = raw as Record<string, unknown>;
  const storySource = record.storyboard ?? record;
  const strategySource = record.storyboard ? record : record.strategy;
  if (!strategySource || typeof strategySource !== "object") {
    throw new Error("Strategy block is missing.");
  }
  const strategyParsed = strategySchema.safeParse(strategySource);
  if (!strategyParsed.success) {
    throw new Error(strategyParsed.error.issues.map((issue) => issue.message).join(" "));
  }
  const storyParsed = storyboardSchema.safeParse(storySource);
  if (!storyParsed.success) {
    throw new Error(storyParsed.error.issues.map((issue) => issue.message).join(" "));
  }
  const storyboard = storyParsed.data;
  return {
    strategy: strategyParsed.data,
    storyboard: {
      ...storyboard,
      scenes: storyboard.scenes.map((scene) => ({ ...scene, imagePrompt: craftStillPrompt(storyboard, scene) })),
    },
  };
}

export function planFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The plan could not be validated.";
}