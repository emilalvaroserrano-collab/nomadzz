import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { normalizePlan, planFailureMessage } from "./strategy";

const IMAGE_MODEL = "grok-imagine-image-2.0";
const VIDEO_MODEL = "grok-imagine-video-1.5";

export const VIDEO_CHOICES = [
  { id: "grok-imagine-video-1.5", label: "Grok Imagine Video 1.5" },
  { id: "kling-3-std", label: "Kling 3.0 Standard" },
  { id: "seedance-2.5", label: "Seedance 2.5" },
] as const;

type VideoChoice = (typeof VIDEO_CHOICES)[number]["id"];

const grokKey = createServerOnlyFn(async () => {
  if (process.env.XAI_API_KEY) return process.env.XAI_API_KEY;
  const { GROK_API_KEY } = await import("./grok-key");
  return GROK_API_KEY;
});

type XaiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

async function xai<T>(path: string, init: RequestInit, timeoutMs = 45000): Promise<XaiResult<T>> {
  const apiKey = await grokKey();
  if (!apiKey) return { ok: false, error: "Grok is not configured on this server.", status: 0 };
  try {
    const response = await fetch(`https://api.x.ai${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text.slice(0, 300) };
    }
    if (!response.ok) {
      const message =
        typeof data === "object" && data && "error" in data
          ? JSON.stringify((data as { error: unknown }).error).slice(0, 400)
          : `xAI returned ${response.status}`;
      return { ok: false, error: message, status: response.status };
    }
    return { ok: true, data: data as T };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error contacting xAI.";
    return { ok: false, error: message, status: 0 };
  }
}

const DIRECTOR_SYSTEM = `You are the creative director for NomadGuard, a fictional travel-confidence brand. You write short social ads that an image model and a video model can shoot without inventing a new person each scene.

Rules:
- Offer 3 genuinely different angles. Select the one with the strongest opening two seconds and a single clear idea.
- Do not invent coverage, payouts, prices, or guarantees.
- One hero only, unless the brief explicitly asks for more people. That is the same individual in every scene.
- characterRegistry is the identity lock. Describe age range, presentation, hair, face in plain words, exact clothing, and one signature prop. Copy that description into every imagePrompt and videoPrompt.
- Hair, clothing, and the prop never change between scenes.
- Shape the film as hook, tension, relief, then the brand line. The hook is a visible action, not a slogan.
- imagePrompt is one photograph: subject, action, place, camera, light. About 50 to 90 words. No collage and no rendered text.
- videoPrompt is only what that same person does in that beat.
- Leave onScreenText empty. Put the line in voiceover. Models draw text badly.
- Prefer medium and medium-close shots. Show hands only when the action needs them.
- Photoreal, natural skin, no celebrity likeness.

Return only valid JSON in the requested shape. Scene durations must sum exactly to the requested duration.`;

const PLAN_INSTRUCTION = `Return only JSON with this shape:
{"angles":[{"id":"angle-01","name":"","targetEmotion":"","audienceInsight":"","hook":"","concept":"","cta":"","scores":{"hookStrength":8,"audienceRelevance":8,"brandAlignment":8,"visualFeasibility":8}}],"selectedAngleId":"angle-01","selectionReason":"","expectedAdvertisingStrength":"","creativeRisks":[""],"storyboard":{"title":"","duration":12,"aspectRatio":"9:16","visualStyle":"","narration":"","characterRegistry":[{"id":"traveler-01","description":""}],"continuityRules":[""],"scenes":[{"id":"scene-01","start":0,"end":3,"duration":3,"purpose":"hook","description":"","camera":"","lighting":"","environment":"","characterAction":"","imagePrompt":"","videoPrompt":"","negativePrompt":"","voiceover":"","onScreenText":"","soundEffects":[],"transition":"cut"}]}}
Use 3 or 4 scenes. The character description must be specific enough to regenerate the same person. Repeat it inside every imagePrompt and videoPrompt.`;

async function completeJson(user: string) {
  return xai<{ choices: { message: { content: string } }[] }>("/v1/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.4,
      max_tokens: 4200,
      messages: [
        {
          role: "system",
          content: DIRECTOR_SYSTEM,
        },
        { role: "user", content: user },
      ],
    }),
  });
}

const providerSecrets = createServerOnlyFn(async () => import("./provider-keys"));

async function savedOrBuiltIn(cookieName: string, envName: string, builtIn: "GEMINI_API_KEY" | "CARTESIA_API_KEY" | "HIGGSFIELD_API_KEY") {
  const { getCookie } = await cookieStore();
  const fromEnv = process.env[envName]?.trim();
  const fromCookie = getCookie(cookieName)?.trim();
  if (fromEnv) return fromEnv;
  if (fromCookie) return fromCookie;
  const secrets = await providerSecrets();
  return secrets[builtIn];
}
const GEMINI_COOKIE = "ng_gemini";
const HIGGSFIELD_COOKIE = "ng_higgs";
const CARTESIA_COOKIE = "ng_cartesia";

async function cookieStore() {
  return import("@tanstack/react-start/server");
}

function secretCookie(maxAge: number) {
  return {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge,
  };
}

export const getStudioStatus = createServerFn({ method: "GET" }).handler(async () => {
  const geminiConfigured = Boolean(await savedOrBuiltIn(GEMINI_COOKIE, "GEMINI_API_KEY", "GEMINI_API_KEY"));
  const higgsfieldConfigured = Boolean(await savedOrBuiltIn(HIGGSFIELD_COOKIE, "HF_API_KEY", "HIGGSFIELD_API_KEY"));
  const cartesiaConfigured = Boolean(await savedOrBuiltIn(CARTESIA_COOKIE, "CARTESIA_API_KEY", "CARTESIA_API_KEY"));
  const xaiConfigured = Boolean(await grokKey());
  return {
    xaiConfigured,
    geminiConfigured,
    higgsfieldConfigured,
    cartesiaConfigured,
    providers: {
      xai: {
        label: "Grok / xAI",
        configured: xaiConfigured,
        capabilities: ["text", "vision", "image", "video", "tts"],
      },
      gemini: {
        label: "Gemini",
        configured: geminiConfigured,
        capabilities: geminiConfigured ? ["text", "vision", "image", "video", "tts"] : [],
      },
      higgsfield: {
        label: "Higgsfield",
        configured: higgsfieldConfigured,
        capabilities: higgsfieldConfigured ? ["image", "video"] : [],
      },
      cartesia: {
        label: "Cartesia",
        configured: cartesiaConfigured,
        capabilities: cartesiaConfigured ? ["tts"] : [],
      },
    },
  };
});

export const saveGeminiKey = createServerFn({ method: "POST" })
  .validator((input: { apiKey: string }) => {
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 20 || apiKey.length > 256) throw new Error("Paste a Gemini API key.");
    if (/\s/.test(apiKey)) throw new Error("The Gemini key should be one line, without spaces.");
    return { apiKey };
  })
  .handler(async ({ data }) => {
    const { setCookie } = await cookieStore();
    setCookie(GEMINI_COOKIE, data.apiKey, secretCookie(60 * 60 * 24 * 30));
    return { ok: true as const };
  });

export const clearGeminiKey = createServerFn({ method: "POST" }).handler(async () => {
  const { setCookie } = await cookieStore();
  setCookie(GEMINI_COOKIE, "", secretCookie(0));
  return { ok: true as const };
});

export const saveHiggsfieldKey = createServerFn({ method: "POST" })
  .validator((input: { apiKey: string }) => {
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 8 || apiKey.length > 500) throw new Error("Paste the Higgsfield API key copied from the app.");
    if (/[\r\n]/.test(apiKey)) throw new Error("Paste the key as a single line.");
    return { apiKey };
  })
  .handler(async ({ data }) => {
    const { setCookie } = await cookieStore();
    setCookie(HIGGSFIELD_COOKIE, data.apiKey, secretCookie(60 * 60 * 24 * 30));
    return { ok: true as const };
  });

export const clearHiggsfieldKey = createServerFn({ method: "POST" }).handler(async () => {
  const { setCookie } = await cookieStore();
  setCookie(HIGGSFIELD_COOKIE, "", secretCookie(0));
  return { ok: true as const };
});

export const saveCartesiaKey = createServerFn({ method: "POST" })
  .validator((input: { apiKey: string }) => {
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 12 || apiKey.length > 256) throw new Error("Paste a Cartesia API key.");
    if (/\s/.test(apiKey)) throw new Error("The Cartesia key should be one line, without spaces.");
    return { apiKey };
  })
  .handler(async ({ data }) => {
    const { setCookie } = await cookieStore();
    setCookie(CARTESIA_COOKIE, data.apiKey, secretCookie(60 * 60 * 24 * 30));
    return { ok: true as const };
  });

export const clearCartesiaKey = createServerFn({ method: "POST" }).handler(async () => {
  const { setCookie } = await cookieStore();
  setCookie(CARTESIA_COOKIE, "", secretCookie(0));
  return { ok: true as const };
});

export const testXai = createServerFn({ method: "POST" }).handler(async () => {
  const listed = await xai<{ data?: { id: string }[] }>("/v1/models", { method: "GET" }, 20000);
  if (!listed.ok) return listed;
  const ids = (listed.data.data ?? []).map((model) => model.id);
  return { ok: true as const, modelCount: ids.length, models: ids };
});

export const planAdvertisement = createServerFn({ method: "POST" })
  .validator((input: { brief: string; duration: number; aspectRatio: string; revision?: string }) => {
    const brief = input.brief?.trim() ?? "";
    if (brief.length < 12) throw new Error("Describe the advertisement in a little more detail.");
    if (brief.length > 4000) throw new Error("Brief is too long.");
    const duration = [6, 10, 12, 15].includes(input.duration) ? input.duration : 12;
    const aspectRatio = ["9:16", "16:9", "1:1"].includes(input.aspectRatio) ? input.aspectRatio : "9:16";
    return { brief, duration, aspectRatio, revision: input.revision?.slice(0, 1000) ?? "" };
  })
  .handler(async ({ data }) => {
    const ask = `${PLAN_INSTRUCTION}\nDuration: ${data.duration} seconds. Aspect ratio: ${data.aspectRatio}.\nBrief:\n${data.brief}${data.revision ? `\nRevision request:\n${data.revision}` : ""}`;
    const first = await completeJson(ask);
    if (!first.ok) return { ok: false as const, error: first.error };
    const content = first.data.choices?.[0]?.message?.content ?? "";
    try {
      const plan = normalizePlan(JSON.parse(extractLoose(content)));
      return { ok: true as const, ...plan, model: "grok-4.5" };
    } catch (error) {
      const repair = await completeJson(
        `${ask}\n\nThe previous response failed validation: ${planFailureMessage(error)}\nPrevious response:\n${content.slice(0, 4000)}\nReturn corrected JSON only.`,
      );
      if (!repair.ok) return { ok: false as const, error: repair.error };
      try {
        const plan = normalizePlan(JSON.parse(extractLoose(repair.data.choices?.[0]?.message?.content ?? "")));
        return { ok: true as const, ...plan, model: "grok-4.5", repaired: true };
      } catch (repairError) {
        return { ok: false as const, error: planFailureMessage(repairError) };
      }
    }
  });

function extractLoose(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start >= 0 && end > start) return body.slice(start, end + 1);
  return body;
}

type VideoBody = {
  request_id?: string;
  id?: string;
  status?: string;
  state?: string;
  error?: string | { message?: string };
  video?: { url?: string };
  url?: string;
};

function videoUrl(body: VideoBody | null): string | null {
  return body?.video?.url || body?.url || null;
}

function videoId(body: VideoBody | null): string | null {
  return body?.request_id || body?.id || null;
}

type HiggsBody = VideoBody & { detail?: string | { message?: string } };

function higgsMessage(data: unknown, status: number): string {
  if (typeof data === "object" && data) {
    const body = data as HiggsBody;
    if (typeof body.detail === "string") return body.detail.slice(0, 400);
    if (body.detail && typeof body.detail === "object" && body.detail.message) return body.detail.message.slice(0, 400);
    if (typeof body.error === "string") return body.error.slice(0, 400);
    if (body.error && typeof body.error === "object" && body.error.message) return body.error.message.slice(0, 400);
  }
  return `Higgsfield returned ${status}`;
}

async function higgsfieldCredential(): Promise<string | null> {
  const saved = (await savedOrBuiltIn(HIGGSFIELD_COOKIE, "HF_API_KEY", "HIGGSFIELD_API_KEY")).trim().replace(/^Key\s+/i, "");
  return saved || null;
}

async function higgs<T>(path: string, init: RequestInit, timeoutMs = 40000): Promise<XaiResult<T>> {
  const credential = await higgsfieldCredential();
  if (!credential) return { ok: false, error: "Connect a Higgsfield API key in Settings first.", status: 0 };
  try {
    const response = await fetch(`https://api.higgsfield.ai${path}`, {
      ...init,
      headers: {
        Authorization: `Key ${credential}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.method === "POST" ? { "Idempotency-Key": crypto.randomUUID() } : {}),
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { detail: text.slice(0, 300) };
    }
    if (!response.ok) return { ok: false, error: higgsMessage(data, response.status), status: response.status };
    return { ok: true, data: data as T };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error contacting Higgsfield.";
    return { ok: false, error: message, status: 0 };
  }
}

function higgsRoute(model: VideoChoice, hasImage: boolean): { path: string; jobPrefix: string } | null {
  if (model === "kling-3-std") {
    return {
      path: hasImage ? "/kling-video/v3.0/std/image-to-video" : "/kling-video/v3.0/std/text-to-video",
      jobPrefix: "hf_kling",
    };
  }
  if (model === "seedance-2.5") {
    return {
      path: hasImage ? "/bytedance/seedance-2.5/image-to-video" : "/bytedance/seedance-2.5/text-to-video",
      jobPrefix: "hf_seedance",
    };
  }
  return null;
}

export const testHiggsfield = createServerFn({ method: "POST" }).handler(async () => {
  const probed = await higgs<HiggsBody>("/requests/00000000-0000-4000-8000-000000000000/status", { method: "GET" }, 20000);
  if (!probed.ok && probed.status === 401) return { ok: false as const, error: "Higgsfield rejected that API key." };
  if (!probed.ok && (probed.status === 404 || probed.status === 422 || probed.status === 400)) {
    return { ok: true as const, message: "Higgsfield accepted the API key." };
  }
  if (probed.ok) return { ok: true as const, message: "Higgsfield accepted the API key." };
  return { ok: false as const, error: probed.error };
});

export const startImagineVideo = createServerFn({ method: "POST" })
  .validator((input: { prompt: string; duration: number; aspectRatio: string; imageUrl?: string; model?: string }) => {
    const prompt = input.prompt?.trim() ?? "";
    if (prompt.length < 8) throw new Error("Video prompt is empty.");
    const model = VIDEO_CHOICES.some((choice) => choice.id === input.model) ? (input.model as VideoChoice) : "grok-imagine-video-1.5";
    const aspectRatio = ["9:16", "16:9", "1:1"].includes(input.aspectRatio) ? input.aspectRatio : "9:16";
    const imageUrl = input.imageUrl?.startsWith("https://") ? input.imageUrl : "";
    const requested = [6, 10, 12, 15].includes(input.duration) ? input.duration : 12;
    const duration = model === "grok-imagine-video-1.5" ? (requested >= 12 ? 12 : requested >= 8 ? 10 : 6) : requested;
    return { prompt: prompt.slice(0, model === "kling-3-std" ? 2400 : 3500), duration, aspectRatio, imageUrl, model };
  })
  .handler(async ({ data }) => {
    const route = higgsRoute(data.model, Boolean(data.imageUrl));
    if (route) {
      const body: Record<string, unknown> = {
        prompt: data.prompt,
        duration: data.duration,
      };
      if (data.model === "kling-3-std") {
        body.sound = "on";
        if (data.imageUrl) body.image_url = data.imageUrl;
        else body.aspect_ratio = data.aspectRatio;
      } else {
        body.resolution = "720p";
        body.aspect_ratio = data.aspectRatio;
        body.generate_audio = true;
        if (data.imageUrl) body.image_url = data.imageUrl;
      }
      const started = await higgs<HiggsBody>(route.path, { method: "POST", body: JSON.stringify(body) });
      if (!started.ok) return started;
      const id = videoId(started.data);
      if (!id) return { ok: false as const, error: "Higgsfield did not return a request id.", status: 502 };
      return { ok: true as const, providerJobId: `${route.jobPrefix}_${id}`, status: started.data.status ?? "queued", model: data.model };
    }
    const body: Record<string, unknown> = {
      model: VIDEO_MODEL,
      prompt: data.prompt,
      duration: data.duration,
      aspect_ratio: data.aspectRatio,
      resolution: "720p",
    };
    if (data.imageUrl) body.image = { url: data.imageUrl };
    const started = await xai<VideoBody>(
      "/v1/videos/generations",
      { method: "POST", body: JSON.stringify(body) },
      40000,
    );
    if (!started.ok) return started;
    const id = videoId(started.data);
    if (!id) return { ok: false as const, error: "The video provider did not return a job id.", status: 502 };
    return { ok: true as const, providerJobId: id, status: started.data.status ?? "pending", model: VIDEO_MODEL };
  });

export const pollImagineVideo = createServerFn({ method: "POST" })
  .validator((input: { providerJobId: string }) => {
    if (!input.providerJobId || !/^[\w-]+$/.test(input.providerJobId)) throw new Error("Missing provider job id.");
    return { providerJobId: input.providerJobId };
  })
  .handler(async ({ data }) => {
    const higgsJob = data.providerJobId.match(/^hf_(?:kling|seedance)_(.+)$/);
    if (higgsJob) {
      const polled = await higgs<HiggsBody>(`/requests/${higgsJob[1]}/status`, { method: "GET" }, 20000);
      if (!polled.ok) return polled;
      const status = (polled.data.status || "queued").toLowerCase();
      const url = videoUrl(polled.data);
      const failed = status === "failed" || status === "nsfw" || status === "canceled";
      const detail = higgsMessage(polled.data, 200);
      return {
        ok: true as const,
        status,
        outputUrl: url,
        done: status === "completed" && Boolean(url),
        failed,
        error: failed ? (detail.startsWith("Higgsfield returned") ? `Higgsfield marked this render as ${status}.` : detail) : null,
      };
    }
    const polled = await xai<VideoBody>(`/v1/videos/${data.providerJobId}`, { method: "GET" }, 20000);
    if (!polled.ok) return polled;
    const status = (polled.data.status || polled.data.state || "pending").toLowerCase();
    const url = videoUrl(polled.data);
    const failed = status === "failed" || status === "expired";
    const errorText =
      typeof polled.data.error === "string" ? polled.data.error : polled.data.error?.message || null;
    return {
      ok: true as const,
      status,
      outputUrl: url,
      done: Boolean(url) && (status === "done" || status === "completed" || status === "succeeded" || status === "success"),
      failed,
      error: failed ? errorText || "Video generation failed." : null,
    };
  });

export const generateStill = createServerFn({ method: "POST" })
  .validator((input: { prompt: string; aspectRatio?: string }) => {
    const prompt = input.prompt?.trim() ?? "";
    if (prompt.length < 8) throw new Error("Image prompt is empty.");
    const aspectRatio = ["9:16", "16:9", "1:1"].includes(input.aspectRatio ?? "") ? input.aspectRatio! : "9:16";
    return { prompt: prompt.slice(0, 2200), aspectRatio };
  })
  .handler(async ({ data }) => {
    const generated = await xai<{ data?: { url?: string }[] }>(
      "/v1/images/generations",
      {
        method: "POST",
        body: JSON.stringify({
          model: IMAGE_MODEL,
          prompt: data.prompt,
          aspect_ratio: data.aspectRatio,
          resolution: "1k",
          n: 1,
          response_format: "url",
        }),
      },
      40000,
    );
    if (!generated.ok) return generated;
    const url = generated.data.data?.[0]?.url;
    if (!url) return { ok: false as const, error: "Image provider returned no URL.", status: 502 };
    return { ok: true as const, url, model: IMAGE_MODEL };
  });

export const previewNarration = createServerFn({ method: "POST" })
  .validator((input: { text: string; voiceId?: string }) => {
    const text = input.text?.trim() ?? "";
    if (text.length < 2) throw new Error("Narration is empty.");
    if (text.length > 500) throw new Error("Keep the preview under 500 characters.");
    const voiceId = /^[a-z0-9_-]{2,32}$/i.test(input.voiceId ?? "") ? input.voiceId! : "ara";
    return { text, voiceId };
  })
  .handler(async ({ data }) => {
    const apiKey = await grokKey();
    if (!apiKey) return { ok: false as const, error: "Grok is not configured on this server." };
    try {
      const response = await fetch("https://api.x.ai/v1/tts", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text: data.text, voice_id: data.voiceId, language: "en" }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) return { ok: false as const, error: `Voice preview failed (${response.status}).` };
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return { ok: true as const, mime: "audio/mpeg", base64: btoa(binary), voiceId: data.voiceId };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Voice preview failed." };
    }
  });

export const listVoices = createServerFn({ method: "GET" }).handler(async () => {
  const listed = await xai<{ voices?: { voice_id: string; name: string }[] }>("/v1/tts/voices", { method: "GET" }, 20000);
  if (!listed.ok) return listed;
  return { ok: true as const, voices: (listed.data.voices ?? []).map((voice) => ({ id: voice.voice_id, name: voice.name })) };
});
