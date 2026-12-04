import type { TechnicalQa } from "./types";

export type QaRequirements = {
  minDuration: number;
  maxDuration: number;
  aspectWidth: number;
  aspectHeight: number;
  aspectTolerance: number;
  requireAudio: boolean;
};

export const PORTRAIT_REQUIREMENTS: QaRequirements = {
  minDuration: 10,
  maxDuration: 15,
  aspectWidth: 9,
  aspectHeight: 16,
  aspectTolerance: 0.02,
  requireAudio: true,
};

export function parseFfmpegReport(stderr: string): {
  duration: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
} {
  const durationMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const videoMatch = stderr.match(/Video:\s*(\w+)[^\n]*?(\d{2,5})x(\d{2,5})/);
  const audioMatch = stderr.match(/Audio:\s*(\w+)/);
  const duration = durationMatch
    ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
    : null;
  return {
    duration,
    videoCodec: videoMatch?.[1] ?? null,
    width: videoMatch ? Number(videoMatch[2]) : null,
    height: videoMatch ? Number(videoMatch[3]) : null,
    audioCodec: audioMatch?.[1] ?? null,
  };
}

export function evaluateTechnical(input: {
  fileExists: boolean;
  fileSizeBytes: number;
  exitCode: number | null;
  stderr: string;
  requirements?: QaRequirements;
}): TechnicalQa {
  const requirements = input.requirements ?? PORTRAIT_REQUIREMENTS;
  const failures: string[] = [];
  if (!input.fileExists) failures.push("Final file is missing.");
  if (input.fileExists && input.fileSizeBytes <= 0) failures.push("Final file is empty.");

  const parsed = parseFfmpegReport(input.stderr);
  const decodable = input.fileExists && input.exitCode === 0 && parsed.videoCodec !== null;
  if (input.fileExists && !decodable) failures.push("File could not be decoded as video.");

  if (parsed.duration === null) {
    if (input.fileExists) failures.push("Duration could not be read.");
  } else if (parsed.duration < requirements.minDuration || parsed.duration > requirements.maxDuration) {
    failures.push(
      `Duration ${parsed.duration.toFixed(2)}s is outside ${requirements.minDuration}–${requirements.maxDuration}s.`,
    );
  }

  let aspectRatio: string | null = null;
  if (parsed.width && parsed.height) {
    const actual = parsed.width / parsed.height;
    const expected = requirements.aspectWidth / requirements.aspectHeight;
    aspectRatio = `${requirements.aspectWidth}:${requirements.aspectHeight}`;
    if (Math.abs(actual - expected) / expected > requirements.aspectTolerance) {
      failures.push(`Aspect ratio ${parsed.width}x${parsed.height} is not ${aspectRatio}.`);
      aspectRatio = `${parsed.width}:${parsed.height}`;
    }
  } else if (input.fileExists) {
    failures.push("Resolution could not be read.");
  }

  if (requirements.requireAudio && !parsed.audioCodec) failures.push("Required audio stream is missing.");

  return {
    fileExists: input.fileExists,
    decodable,
    fileSizeBytes: input.fileSizeBytes,
    duration: parsed.duration,
    resolution: parsed.width && parsed.height ? `${parsed.width}x${parsed.height}` : null,
    aspectRatio,
    videoCodec: parsed.videoCodec,
    audioCodec: parsed.audioCodec,
    valid: failures.length === 0,
    failures,
  };
}
