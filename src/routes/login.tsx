import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { authErrorMessage, useAccount } from "@/lib/nomadguard/session";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const { user, signIn, signUp, google } = useAccount();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "up") await signUp(email, password);
      else await signIn(email, password);
      void navigate({ to: "/" });
    } catch (caught) {
      setError(authErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function withGoogle() {
    setBusy(true);
    setError(null);
    try {
      await google();
      void navigate({ to: "/" });
    } catch (caught) {
      setError(authErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-md px-4 py-8 sm:py-12">
        <h1 className="text-3xl text-ink">{mode === "up" ? "Create an account" : "Sign in"}</h1>
        <p className="mt-2 text-sm text-muted">
          Email or Google. Your projects and reference uploads are stored in Firebase under your account. The finished NomadGuard film stays available without signing in.
        </p>
        {user && <p className="mt-4 text-sm">You are signed in as {user.email ?? "your Google account"}.</p>}
        <form className="mt-6 space-y-3" onSubmit={(event) => void submit(event)}>
          <label className="block text-sm">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-card border border-line bg-mist px-3 py-3 outline-none"
            />
          </label>
          <label className="block text-sm">
            Password
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-card border border-line bg-mist px-3 py-3 outline-none"
            />
          </label>
          {error && (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="w-full rounded-full bg-navy px-4 py-3 text-sm text-on-navy disabled:opacity-60">
            {busy ? "Working…" : mode === "up" ? "Create account" : "Sign in with email"}
          </button>
        </form>
        <button
          type="button"
          disabled={busy}
          onClick={() => void withGoogle()}
          className="mt-3 w-full rounded-full border border-line bg-mist px-4 py-3 text-sm disabled:opacity-60"
        >
          Continue with Google
        </button>
        <button
          type="button"
          className="mt-4 text-sm text-emerald"
          onClick={() => {
            setMode(mode === "up" ? "in" : "up");
            setError(null);
          }}
        >
          {mode === "up" ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
        <Link to="/" className="mt-6 block text-sm text-muted">
          Back to the studio
        </Link>
      </main>
    </Shell>
  );
}
