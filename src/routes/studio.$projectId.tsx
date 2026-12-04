import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { StudioView, type StudioModel } from "@/components/studio-view";
import { planAdvertisement } from "@/lib/nomadguard/api";
import { useStudio, type StudioProject } from "@/lib/nomadguard/store";
import { DEMO_ID, type QaReport, type Storyboard, type Strategy } from "@/lib/nomadguard/types";

export const Route = createFileRoute("/studio/$projectId")({
  component: StudioPage,
});

function StudioPage() {
  const { projectId } = Route.useParams();
  if (projectId === DEMO_ID) return <DemoStudio />;
  return <LiveStudio id={projectId} />;
}

function DemoStudio() {
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [qa, setQa] = useState<QaReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch("/demo/strategy.json").then((response) => response.json()),
      fetch("/demo/storyboard.json").then((response) => response.json()),
      fetch("/demo/qa-report.json").then((response) => response.json()),
    ])
      .then(([nextStrategy, nextStoryboard, nextQa]) => {
        if (cancelled) return;
        setStrategy(nextStrategy as Strategy);
        setStoryboard(nextStoryboard as Storyboard);
        setQa(nextQa as QaReport);
      })
      .catch(() => {
        if (!cancelled) setError("The completed example could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const model: StudioModel = {
    demo: true,
    name: storyboard?.title || "NomadGuard — Travel with confidence",
    briefText:
      "Create a premium 12-second advertisement for NomadGuard showing how travelers can feel confident when unexpected travel disruptions occur.",
    strategy,
    storyboard,
    videoUrl: "/demo/final-ad.mp4",
    narrationUrl: "/demo/narration.mp3",
    qa,
    status: "ready",
    error,
  };

  return (
    <Shell>
      <StudioView model={model} />
    </Shell>
  );
}

function LiveStudio({ id }: { id: string }) {
  const project = useStudio((state) => state.projects[id]);
  const patch = useStudio((state) => state.patch);
  const [hydrated, setHydrated] = useState(false);
  const planned = useRef<string | null>(null);

  useEffect(() => {
    void useStudio.persist.rehydrate();
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!project || project.strategy || project.status !== "planning") return;
    if (planned.current === id) return;
    planned.current = id;
    let cancelled = false;
    void planAdvertisement({
      data: { brief: project.briefText, duration: project.duration, aspectRatio: project.aspectRatio },
    }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        patch(id, { status: "failed", error: result.error });
        return;
      }
      const title = result.storyboard.title || "Untitled advertisement";
      patch(id, {
        name: title,
        strategy: result.strategy,
        storyboard: result.storyboard,
        model: result.model,
        status: "planned",
        error: null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [id, patch, project]);

  if (!hydrated) {
    return (
      <Shell>
        <p className="px-4 py-10 text-sm text-muted">Opening project…</p>
      </Shell>
    );
  }

  if (!project) {
    return (
      <Shell>
        <main className="mx-auto max-w-xl px-4 py-16">
          <h1 className="text-3xl">This project is not on this device.</h1>
          <p className="mt-3 text-muted">Sign in so the film can be saved to your Firebase account. The completed example does not need an account.</p>
          <Link to="/studio/$projectId" params={{ projectId: DEMO_ID }} className="mt-6 inline-block rounded-full bg-navy px-4 py-3 text-sm text-on-navy">
            Open the NomadGuard advertisement
          </Link>
        </main>
      </Shell>
    );
  }

  return (
    <Shell>
      <StudioView model={toModel(project, patch)} />
    </Shell>
  );
}

function toModel(project: StudioProject, patch: (id: string, partial: Partial<StudioProject>) => void): StudioModel {
  return {
    demo: false,
    name: project.name,
    briefText: project.briefText,
    strategy: project.strategy,
    storyboard: project.storyboard,
    videoUrl: project.videoUrl,
    qa: project.qa,
    status: project.status,
    error: project.error,
    providerJobId: project.providerJobId,
    onPatchStoryboard: (storyboard) => patch(project.id, { storyboard }),
    onVideo: (videoUrl, providerJobId) => patch(project.id, { videoUrl, providerJobId, status: "ready", error: null }),
    onStatus: (status, error, providerJobId) =>
      patch(project.id, {
        status: status as StudioProject["status"],
        error: error ?? null,
        providerJobId: providerJobId === undefined ? project.providerJobId : providerJobId,
      }),
    onRevise: async (note) => {
      patch(project.id, { status: "planning", error: null });
      const result = await planAdvertisement({
        data: {
          brief: project.briefText,
          duration: project.duration,
          aspectRatio: project.aspectRatio,
          revision: note,
        },
      });
      if (!result.ok) {
        patch(project.id, { status: "failed", error: result.error });
        return;
      }
      patch(project.id, {
        name: result.storyboard.title || project.name,
        strategy: result.strategy,
        storyboard: result.storyboard,
        videoUrl: null,
        providerJobId: null,
        qa: null,
        status: "planned",
        error: null,
        model: result.model,
      });
    },
  };
}
