import { z } from "zod";

export const angleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  targetEmotion: z.string().min(1),
  audienceInsight: z.string().min(1),
  hook: z.string().min(1),
  concept: z.string().min(1),
  cta: z.string().min(1),
  scores: z.object({
    hookStrength: z.number(),
    audienceRelevance: z.number(),
    brandAlignment: z.number(),
    visualFeasibility: z.number(),
  }),
});

export const strategySchema = z
  .object({
    angles: z.array(angleSchema).min(3),
    selectedAngleId: z.string().min(1),
    selectionReason: z.string().min(1),
    expectedAdvertisingStrength: z.string().min(1),
    creativeRisks: z.array(z.string()),
  })
  .refine((value) => value.angles.some((angle) => angle.id === value.selectedAngleId), {
    message: "Selected concept is not one of the generated angles.",
  });

export const sceneSchema = z.object({
  id: z.string().min(1),
  start: z.number(),
  end: z.number(),
  duration: z.number().positive(),
  purpose: z.string().min(1),
  description: z.string().min(1),
  camera: z.string(),
  lighting: z.string(),
  environment: z.string(),
  characterAction: z.string(),
  imagePrompt: z.string(),
  videoPrompt: z.string(),
  negativePrompt: z.string(),
  voiceover: z.string(),
  onScreenText: z.string(),
  soundEffects: z.array(z.string()),
  transition: z.string(),
  still: z.string().optional(),
});

export const storyboardSchema = z
  .object({
    title: z.string().min(1),
    duration: z.number().positive(),
    aspectRatio: z.string().min(1),
    visualStyle: z.string().min(1),
    narration: z.string().min(1),
    characterRegistry: z.array(z.object({ id: z.string(), description: z.string() })),
    continuityRules: z.array(z.string()),
    scenes: z.array(sceneSchema).min(1),
  })
  .refine(
    (board) => {
      const sum = board.scenes.reduce((total, scene) => total + scene.duration, 0);
      return Math.abs(sum - board.duration) < 0.051;
    },
    { message: "Scene durations do not add up to the advertisement duration." },
  );

export type StrategyInput = z.infer<typeof strategySchema>;
export type StoryboardInput = z.infer<typeof storyboardSchema>;
