import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { storageFileUrl } from "@/lib/firebase";
import { useStudio } from "@/lib/nomadguard/store";
import { DEMO_ID } from "@/lib/nomadguard/types";

export const Route = createFileRoute("/gallery")({ component: GalleryPage });

const SAMPLES = [
  {
    id: "emotional-baggage",
    title: "Emotional Baggage",
    note: "Generated sample",
    path: "videos/NomadGuard — Emotional Baggage.mp4",
    poster: "/samples/emotional-baggage.jpg",
  },
  {
    id: "youre-protected",
    title: "You're Protected",
    note: "Generated sample",
    path: "videos/grok-video-47181bb3-738c-4c3b-9cca-d4862cccbfd4.mp4",
    poster: "/samples/youre-protected.jpg",
  },
] as const;

function GalleryPage() {
  const projects = useStudio((state) => state.projects);
  const [ready, setReady] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [storageError, setStorageError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<(typeof SAMPLES)[number]["id"]>("emotional-baggage");
  useEffect(() => {
    void useStudio.persist.rehydrate();
    setReady(true);
  }, []);
  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      SAMPLES.map(async (sample) => {
        const src = await storageFileUrl(sample.path);
        return [sample.id, src] as const;
      }),
    )
      .then((pairs) => {
        if (!cancelled) setUrls(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (!cancelled) setStorageError("The sample videos could not be loaded from Firebase Storage.");
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const films = Object.values(projects).filter((project) => project.videoUrl);
  const active = SAMPLES.find((sample) => sample.id === activeId) ?? SAMPLES[0];
  const activeSrc = urls[active.id];

  return (
    <Shell>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        <h1 className="text-3xl text-ink sm:text-4xl">Gallery</h1>
        <p className="mt-2 max-w-xl text-muted">Finished films and the generated samples stored in Firebase.</p>
        {storageError && <p className="mt-3 text-sm text-danger">{storageError}</p>}

        <section className="mt-6 rounded-card border border-line bg-mist p-3 sm:p-4">
          {activeSrc ? (
            <video key={activeSrc} className="reel-frame mx-auto" controls playsInline preload="metadata" poster={active.poster} src={activeSrc} />
          ) : (
            <img src={active.poster} alt="" className="reel-frame mx-auto object-cover" />
          )}
          <div className="mx-auto mt-3 flex max-w-sm items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-emerald">Generated sample</p>
              <p className="font-medium">{active.title}</p>
            </div>
            {activeSrc && (
              <a href={activeSrc} download className="min-h-11 rounded-full bg-navy px-4 py-2 text-sm text-on-navy">
                Download
              </a>
            )}
          </div>
        </section>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => setActiveId(sample.id)}
              className={`overflow-hidden rounded-card border bg-mist text-left ${activeId === sample.id ? "border-emerald" : "border-line"}`}
            >
              <img src={sample.poster} alt="" className="gallery-still" />
              <span className="block px-4 py-3">
                <span className="block text-xs font-medium tracking-wide text-emerald">{sample.note}</span>
                <span className="font-medium">{sample.title}</span>
              </span>
            </button>
          ))}
          <Link to="/studio/$projectId" params={{ projectId: DEMO_ID }} className="overflow-hidden rounded-card border border-line bg-mist">
            <img src="/demo/thumbnail.jpg" alt="NomadGuard advertisement end card" className="gallery-still" />
            <span className="block px-4 py-3">
              <span className="block text-xs font-medium tracking-wide text-emerald">Demo</span>
              <span className="font-medium">Travel with confidence</span>
            </span>
          </Link>
          {ready &&
            films.map((project) => (
              <Link key={project.id} to="/studio/$projectId" params={{ projectId: project.id }} className="overflow-hidden rounded-card border border-line bg-mist">
                <video src={project.videoUrl ?? undefined} muted playsInline preload="metadata" className="gallery-still" />
                <span className="block px-4 py-3 font-medium">{project.name}</span>
              </Link>
            ))}
        </div>
      </main>
    </Shell>
  );
}
