import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { clearIntegration, saveIntegration } from "@/lib/firebase";
import { clearCartesiaKey, clearGeminiKey, clearHiggsfieldKey, getStudioStatus, listVoices, saveCartesiaKey, saveGeminiKey, saveHiggsfieldKey, testHiggsfield, testXai } from "@/lib/nomadguard/api";
import { INTEGRATION_MODELS } from "@/lib/nomadguard/models";
import { useAccount } from "@/lib/nomadguard/session";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

type Status = Awaited<ReturnType<typeof getStudioStatus>>;

function SettingsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [voices, setVoices] = useState<{ id: string; name: string }[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiNote, setGeminiNote] = useState<string | null>(null);
  const [higgsOpen, setHiggsOpen] = useState(false);
  const [higgsKey, setHiggsKey] = useState("");
  const [higgsNote, setHiggsNote] = useState<string | null>(null);
  const [cartesiaKey, setCartesiaKey] = useState("");
  const [cartesiaNote, setCartesiaNote] = useState<string | null>(null);
  const { user } = useAccount();

  useEffect(() => {
    void getStudioStatus().then(setStatus);
  }, []);

  async function test() {
    setBusy(true);
    setMessage(null);
    const result = await testXai();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setMessage(`Connected. Whitelisted models for this key are listed below.`);
  }

  async function voicesAction() {
    setBusy(true);
    const result = await listVoices();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setVoices(result.voices);
  }

  return (
    <Shell>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:py-10">
        <h1 className="text-3xl text-ink sm:text-4xl">Server settings</h1>
        <p className="text-muted">
          Grok is configured for this deployment. Other keys are saved to your Firebase account when you are signed in, and to this browser so the server can use them. Model names are listed only here.
        </p>

        <section className="rounded-card border border-line bg-mist p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Firebase</h2>
            <span className="text-sm text-emerald">{user ? "Signed in" : "Signed out"}</span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Email and Google sign-in, projects, generated images, and saved API keys use your Beatrice Firebase project.
            {user?.email ? ` Signed in as ${user.email}.` : " Sign in so films, images, and keys stay on your account."}
          </p>
        </section>

        <section className="rounded-card border border-line bg-mist p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Grok / xAI</h2>
            <span className="text-sm text-emerald">{status?.xaiConfigured ? "Configured" : "Not configured"}</span>
          </div>
          <p className="mt-2 text-sm text-muted">The key is stored for this deployment and is not shown here.</p>
          <ModelList models={INTEGRATION_MODELS.xai} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void test()} className="rounded-full bg-navy px-4 py-2 text-sm text-on-navy disabled:opacity-60">
              Test connection
            </button>
            <button type="button" disabled={busy} onClick={() => void voicesAction()} className="rounded-full border border-line px-4 py-2 text-sm">
              Refresh voices
            </button>
          </div>
          {message && <p className="mt-3 text-sm">{message}</p>}
          {voices && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {voices.map((voice) => (
                <li key={voice.id} className="rounded-full bg-paper px-3 py-1 text-xs">
                  {voice.name}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-card border border-line bg-mist p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Gemini API</h2>
            <span className={`text-sm ${status?.geminiConfigured ? "text-emerald" : "text-warn"}`}>
              {status?.geminiConfigured ? "Key saved" : "Not configured"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">Paste the key from Google AI Studio. Signed-in keys are stored on your Firebase account and are not shown again.</p>
          <ModelList models={INTEGRATION_MODELS.gemini} />
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              setGeminiNote(null);
              void saveGeminiKey({ data: { apiKey: geminiKey } })
                .then(async () => {
                  if (user) await saveIntegration(user.uid, "gemini", geminiKey);
                  setGeminiKey("");
                  setGeminiNote(user ? "Gemini API key saved to your Firebase account." : "Gemini API key saved for this browser. Sign in to keep it on your account.");
                  setStatus(await getStudioStatus());
                })
                .catch((error: unknown) => {
                  setGeminiNote(error instanceof Error ? error.message : "The Gemini key could not be saved.");
                })
                .finally(() => setBusy(false));
            }}
          >
            <label className="block text-sm" htmlFor="gemini-key">
              API key
              <input
                id="gemini-key"
                type="password"
                name="gemini-api-key"
                autoComplete="off"
                value={geminiKey}
                onChange={(event) => setGeminiKey(event.target.value)}
                placeholder="AIza…"
                className="mt-1 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-ink outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy || geminiKey.trim().length < 20} className="min-h-11 rounded-full bg-navy px-4 text-sm text-on-navy disabled:opacity-60">
                Save Gemini key
              </button>
              {status?.geminiConfigured && (
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-11 rounded-full border border-line px-4 text-sm"
                  onClick={() => {
                    setBusy(true);
                    void clearGeminiKey()
                      .then(async () => {
                        if (user) await clearIntegration(user.uid, "gemini");
                        setGeminiNote("Gemini API key removed.");
                        setStatus(await getStudioStatus());
                      })
                      .finally(() => setBusy(false));
                  }}
                >
                  Remove key
                </button>
              )}
            </div>
          </form>
          {geminiNote && <p className="mt-3 text-sm">{geminiNote}</p>}
        </section>

        <section className="rounded-card border border-line bg-mist p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Higgsfield</h2>
            <span className={`text-sm ${status?.higgsfieldConfigured ? "text-emerald" : "text-warn"}`}>
              {status?.higgsfieldConfigured ? "Connected" : "Not connected"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Paste the API key copied from Higgsfield. Paste it as-is. Signed-in keys are stored on your Firebase account.
          </p>
          <ModelList models={INTEGRATION_MODELS.higgsfield} />
          <button
            type="button"
            className="mt-3 min-h-11 rounded-full bg-navy px-4 text-sm text-on-navy"
            onClick={() => {
              setHiggsOpen(true);
              if (!status?.higgsfieldConfigured) {
                window.open("https://open.higgsfield.ai/api-keys", "_blank", "noopener,noreferrer");
              }
            }}
          >
            Connect to Higgsfield app
          </button>
          {higgsOpen && (
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setBusy(true);
                setHiggsNote(null);
                void saveHiggsfieldKey({ data: { apiKey: higgsKey } })
                  .then(async () => {
                    const note = user
                      ? "Higgsfield API key saved to your Firebase account."
                      : "Higgsfield API key saved for this browser. Sign in to keep it on your account.";
                    if (user) await saveIntegration(user.uid, "higgsfield", higgsKey);
                    setHiggsKey("");
                    setHiggsNote(note);
                    setStatus(await getStudioStatus());
                  })
                  .catch((error: unknown) => {
                    setHiggsNote(error instanceof Error ? error.message : "The Higgsfield key could not be saved.");
                  })
                  .finally(() => setBusy(false));
              }}
            >
              <label className="block text-sm" htmlFor="higgs-key">
                API key
                <input
                  id="higgs-key"
                  type="password"
                  name="higgsfield-api-key"
                  autoComplete="off"
                  value={higgsKey}
                  onChange={(event) => setHiggsKey(event.target.value)}
                  placeholder="Paste the API key copied from Higgsfield"
                  className="mt-1 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-ink outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busy || higgsKey.trim().length < 8} className="min-h-11 rounded-full bg-emerald px-4 text-sm text-on-navy disabled:opacity-60">
                  Save connection
                </button>
                <button
                  type="button"
                  disabled={busy || !status?.higgsfieldConfigured}
                  className="min-h-11 rounded-full border border-line px-4 text-sm disabled:opacity-60"
                  onClick={() => {
                    setBusy(true);
                    setHiggsNote(null);
                    void testHiggsfield()
                      .then((result) => setHiggsNote(result.ok ? result.message : result.error))
                      .finally(() => setBusy(false));
                  }}
                >
                  Test connection
                </button>
                {status?.higgsfieldConfigured && (
                  <button
                    type="button"
                    disabled={busy}
                    className="min-h-11 rounded-full border border-line px-4 text-sm"
                    onClick={() => {
                      setBusy(true);
                      void clearHiggsfieldKey()
                        .then(async () => {
                          if (user) await clearIntegration(user.uid, "higgsfield");
                          setHiggsNote("Higgsfield connection removed.");
                          setStatus(await getStudioStatus());
                        })
                        .finally(() => setBusy(false));
                    }}
                  >
                    Remove key
                  </button>
                )}
              </div>
            </form>
          )}
          {higgsNote && <p className="mt-3 text-sm">{higgsNote}</p>}
        </section>

        <section className="rounded-card border border-line bg-mist p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Cartesia API</h2>
            <span className={`text-sm ${status?.cartesiaConfigured ? "text-emerald" : "text-warn"}`}>
              {status?.cartesiaConfigured ? "Key saved" : "Not configured"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">Paste the key from the Cartesia dashboard. Signed-in keys are stored on your Firebase account and are not shown again.</p>
          <ModelList models={INTEGRATION_MODELS.cartesia} />
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              setCartesiaNote(null);
              void saveCartesiaKey({ data: { apiKey: cartesiaKey } })
                .then(async () => {
                  if (user) await saveIntegration(user.uid, "cartesia", cartesiaKey);
                  setCartesiaKey("");
                  setCartesiaNote(user ? "Cartesia API key saved to your Firebase account." : "Cartesia API key saved for this browser. Sign in to keep it on your account.");
                  setStatus(await getStudioStatus());
                })
                .catch((error: unknown) => {
                  setCartesiaNote(error instanceof Error ? error.message : "The Cartesia key could not be saved.");
                })
                .finally(() => setBusy(false));
            }}
          >
            <label className="block text-sm" htmlFor="cartesia-key">
              API key
              <input
                id="cartesia-key"
                type="password"
                name="cartesia-api-key"
                autoComplete="off"
                value={cartesiaKey}
                onChange={(event) => setCartesiaKey(event.target.value)}
                placeholder="sk_car_…"
                className="mt-1 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-ink outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy || cartesiaKey.trim().length < 12} className="min-h-11 rounded-full bg-navy px-4 text-sm text-on-navy disabled:opacity-60">
                Save Cartesia key
              </button>
              {status?.cartesiaConfigured && (
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-11 rounded-full border border-line px-4 text-sm"
                  onClick={() => {
                    setBusy(true);
                    void clearCartesiaKey()
                      .then(async () => {
                        if (user) await clearIntegration(user.uid, "cartesia");
                        setCartesiaNote("Cartesia API key removed.");
                        setStatus(await getStudioStatus());
                      })
                      .finally(() => setBusy(false));
                  }}
                >
                  Remove key
                </button>
              )}
            </div>
          </form>
          {cartesiaNote && <p className="mt-3 text-sm">{cartesiaNote}</p>}
        </section>

        <section className="rounded-card border border-line bg-mist p-4 text-sm">
          <h2 className="font-medium">Workflow defaults</h2>
          <dl className="mt-3 space-y-2 text-muted">
            <Row k="Duration" v="12 seconds" />
            <Row k="Aspect" v="9:16" />
            <Row k="Retries" v="One bounded retry for 429 and 5xx. Auth failures stop." />
            <Row k="Approval" v="Storyboard is shown before a paid video render." />
          </dl>
        </section>
      </main>
    </Shell>
  );
}

function ModelList({ models }: { models: readonly string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {models.map((model) => (
        <li key={model} className="rounded-full bg-paper px-3 py-1 text-xs">
          {model}
        </li>
      ))}
    </ul>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt>{k}</dt>
      <dd className="text-right text-ink">{v}</dd>
    </div>
  );
}
