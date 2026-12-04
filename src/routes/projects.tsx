import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { useStudio } from "@/lib/nomadguard/store";
import { DEMO_ID } from "@/lib/nomadguard/types";

export const Route = createFileRoute("/projects")({ component: ProjectsPage });

function ProjectsPage() {
  const projects = useStudio((state) => state.projects);
  const remove = useStudio((state) => state.remove);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void useStudio.persist.rehydrate();
    setReady(true);
  }, []);
  const list = Object.values(projects).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <h1 className="text-3xl text-ink sm:text-4xl">Projects</h1>
        <p className="mt-2 text-muted">The completed NomadGuard film is always here. Films you start are saved to Firebase after you sign in.</p>
        <ul className="mt-8 space-y-3">
          <li>
            <Link to="/studio/$projectId" params={{ projectId: DEMO_ID }} className="flex items-center gap-4 rounded-card border border-line bg-mist p-3">
              <img src="/demo/thumbnail.jpg" alt="" className="h-20 w-12 rounded-lg object-cover" />
              <span>
                <span className="block text-xs font-medium tracking-wide text-emerald">Demo</span>
                <span className="block font-medium">NomadGuard — Travel with confidence</span>
                <span className="text-sm text-muted">Finalized · 12.04s · 1080×1920</span>
              </span>
            </Link>
          </li>
          {ready &&
            list.map((project) => (
              <li key={project.id} className="flex items-center gap-3 rounded-card border border-line bg-mist p-3">
                <Link to="/studio/$projectId" params={{ projectId: project.id }} className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{project.name}</span>
                  <span className="text-sm text-muted capitalize">{project.status}</span>
                </Link>
                <button type="button" className="rounded-full px-3 py-2 text-sm text-danger" onClick={() => remove(project.id)}>
                  Remove
                </button>
              </li>
            ))}
        </ul>
      </main>
    </Shell>
  );
}
