import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { Shell } from "@/components/shell";
import { uploadReference } from "@/lib/firebase";
import { useAccount } from "@/lib/nomadguard/session";
import { useStudio } from "@/lib/nomadguard/store";
import { DEFAULT_PROMPT, DEMO_ID, TEMPLATES } from "@/lib/nomadguard/types";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const upsert = useStudio((state) => state.upsert);
  const { user } = useAccount();
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [duration, setDuration] = useState(12);
  const [aspect, setAspect] = useState<"9:16" | "16:9" | "1:1">("9:16");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem("ng-draft");
    if (!raw) return;
    try {
      const draft = JSON.parse(raw) as { prompt?: string; duration?: number; aspect?: "9:16" | "16:9" | "1:1" };
      if (draft.prompt) setPrompt(draft.prompt);
      if (draft.duration) setDuration(draft.duration);
      if (draft.aspect) setAspect(draft.aspect);
    } catch {
      sessionStorage.removeItem("ng-draft");
    }
  }, []);

  async function createProject() {
    const text = prompt.trim();
    if (text.length < 12) return;
    if (!user) {
      sessionStorage.setItem("ng-draft", JSON.stringify({ prompt: text, duration, aspect }));
      void navigate({ to: "/login" });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let referenceUrl: string | null = null;
      if (file) {
        if (!file.type.startsWith("image/") || file.size > 8_000_000) {
          throw new Error("Use an image under 8 MB.");
        }
        referenceUrl = await uploadReference(user.uid, file);
      }
      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      sessionStorage.removeItem("ng-draft");
      upsert({
        id,
        name: "Untitled advertisement",
        briefText: text,
        duration,
        aspectRatio: aspect,
        strategy: null,
        storyboard: null,
        status: "planning",
        error: null,
        videoUrl: null,
        providerJobId: null,
        model: null,
        qa: null,
        referenceUrl,
        createdAt: now,
        updatedAt: now,
      });
      void navigate({ to: "/studio/$projectId", params: { projectId: id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The reference image could not be uploaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto flex max-w-3xl flex-col px-4 pb-6 pt-6 md:pt-16">
        <p className="text-sm font-medium text-emerald">Advertisement studio</p>
        <h1 className="mt-2 text-[1.75rem] leading-tight text-ink sm:text-5xl">What do you want to create today?</h1>
        <p className="mt-3 max-w-xl text-sm text-muted sm:text-base">
          Describe a film. Sign in to save it to your account. The finished NomadGuard spot can be watched without an account.
        </p>

        <form
          className="mt-8 rounded-card border border-line bg-mist p-3 shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            void createProject();
          }}
        >
          <label className="sr-only" htmlFor="brief">
            Describe your product or advertisement
          </label>
          <textarea
            id="brief"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe your product or advertisement..."
            suppressHydrationWarning
            className="min-h-36 w-full resize-none bg-transparent px-3 py-2 text-base outline-none"
          />
          {error && (
            <p className="px-3 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2 px-1 pb-1 sm:flex sm:flex-wrap sm:items-center">
            <label className="col-span-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border border-line px-3 py-2 text-sm text-muted sm:w-auto">
              <Plus className="size-4 shrink-0" />
              <span className="truncate">{file ? file.name : "Upload reference"}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                suppressHydrationWarning
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <label className="flex min-h-11 items-center justify-between gap-2 rounded-full border border-line bg-paper px-3 text-xs text-muted sm:w-auto sm:border-0 sm:bg-transparent sm:px-0">
              Length
              <select
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="bg-transparent text-sm text-ink outline-none"
              >
                <option value={10}>10s</option>
                <option value={12}>12s</option>
                <option value={15}>15s</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center justify-between gap-2 rounded-full border border-line bg-paper px-3 text-xs text-muted sm:w-auto sm:border-0 sm:bg-transparent sm:px-0">
              Ratio
              <select
                value={aspect}
                onChange={(event) => setAspect(event.target.value as "9:16" | "16:9" | "1:1")}
                className="bg-transparent text-sm text-ink outline-none"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <button type="submit" disabled={busy} className="col-span-2 min-h-11 rounded-full bg-navy px-4 text-sm text-on-navy disabled:opacity-60 sm:ml-auto sm:w-auto">
              {user ? "Create video" : "Sign in to create"}
            </button>
          </div>
        </form>

        <div className="mt-5 flex flex-wrap gap-2">
          {TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => setPrompt(template.prompt)}
              className="rounded-full border border-line bg-mist px-3 py-2 text-sm text-ink hover:border-emerald"
            >
              {template.label}
            </button>
          ))}
        </div>

        <a href={`/studio/${DEMO_ID}`} className="mt-8 flex items-center gap-3 overflow-hidden rounded-card border border-line bg-mist p-3">
          <img src="/demo/thumbnail.jpg" alt="" className="h-20 w-12 shrink-0 rounded-lg object-cover" />
          <span className="min-w-0">
            <span className="block text-xs font-medium text-emerald">Completed example</span>
            <span className="mt-1 block text-lg leading-tight text-ink">Watch the NomadGuard advertisement</span>
            <span className="mt-1 block text-sm text-muted">Strategy, storyboard, voice, and QA. No account required.</span>
          </span>
          <ArrowUpRight className="ml-auto hidden size-5 shrink-0 text-muted sm:block" />
        </a>
      </main>
    </Shell>
  );
}
