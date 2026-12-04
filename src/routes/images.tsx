import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Shell } from "@/components/shell";
import { saveImage, uploadGeneratedImage, watchImages, type SavedImage } from "@/lib/firebase";
import { generateStill } from "@/lib/nomadguard/api";
import { useAccount } from "@/lib/nomadguard/session";

export const Route = createFileRoute("/images")({ component: ImagesPage });

const RATIOS = ["9:16", "1:1", "16:9"] as const;

type Shot = SavedImage;

function ImagesPage() {
  const { user } = useAccount();
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<(typeof RATIOS)[number]>("9:16");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);

  useEffect(() => {
    if (!user) {
      setShots([]);
      return;
    }
    return watchImages(user.uid, setShots);
  }, [user]);

  async function generate() {
    const text = prompt.trim();
    if (text.length < 8) {
      setError("Describe the image in a little more detail.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await generateStill({ data: { prompt: text, aspectRatio: aspect } });
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    const shot: Shot = {
      id: crypto.randomUUID(),
      prompt: text,
      url: result.url,
      aspectRatio: aspect,
      createdAt: new Date().toISOString(),
    };
    setShots((current) => [shot, ...current.filter((item) => item.id !== shot.id)].slice(0, 24));
    if (user) {
      try {
        const response = await fetch(result.url);
        if (response.ok) {
          const blob = await response.blob();
          shot.url = await uploadGeneratedImage(user.uid, shot.id, blob, blob.type || "image/jpeg");
        }
      } catch {
        shot.url = result.url;
      }
      try {
        await saveImage(user.uid, shot);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "The image was made, but Firebase did not keep it.");
      }
    } else {
      setError("Sign in to keep this image on your account.");
    }
    setBusy(false);
  }

  const latest = shots[0];

  return (
    <Shell>
      <main className="mx-auto flex max-w-3xl flex-col px-4 py-6 sm:py-10">
        <h1 className="mt-2 text-3xl text-ink sm:text-4xl">Image</h1>
        <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">
          Generate a still on its own. Signed-in images are saved to your Firebase account.
        </p>

        <form
          className="mt-6 rounded-card border border-line bg-mist p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void generate();
          }}
        >
          <label className="sr-only" htmlFor="image-prompt">
            Describe the image
          </label>
          <textarea
            id="image-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="A Filipino traveler in a sand coat, bright airport, medium close-up, natural light."
            className="min-h-32 w-full resize-none bg-transparent px-2 py-2 text-base outline-none"
          />
          <div className="mt-2 grid grid-cols-3 gap-2">
            {RATIOS.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspect(ratio)}
                className={`min-h-11 rounded-full border text-sm ${aspect === ratio ? "border-emerald bg-paper text-ink" : "border-line text-muted"}`}
              >
                {ratio}
              </button>
            ))}
          </div>
          {error && (
            <p className="mt-3 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="mt-3 min-h-11 w-full rounded-full bg-navy text-sm text-on-navy disabled:opacity-60">
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle className="size-4 animate-spin" /> Generating
              </span>
            ) : (
              "Generate image"
            )}
          </button>
        </form>

        {latest && (
          <figure className="mt-6">
            <img
              src={latest.url}
              alt={latest.prompt}
              className={`mx-auto w-full rounded-card border border-line object-cover ${latest.aspectRatio === "16:9" ? "max-w-3xl" : latest.aspectRatio === "1:1" ? "max-w-md" : "max-w-sm"}`}
            />
            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
              <span>
                {latest.aspectRatio}
              </span>
              <a href={latest.url} target="_blank" rel="noreferrer" className="min-h-11 rounded-full bg-navy px-4 py-2 text-on-navy">
                Open image
              </a>
            </figcaption>
          </figure>
        )}

        {shots.length > 1 && (
          <div className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {shots.slice(1).map((shot) => (
              <a key={shot.id} href={shot.url} target="_blank" rel="noreferrer">
                <img src={shot.url} alt="" className="aspect-[3/4] w-full rounded-xl object-cover" />
              </a>
            ))}
          </div>
        )}
      </main>
    </Shell>
  );
}
