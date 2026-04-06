"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionTemplate,
  useMotionValue,
} from "framer-motion";
import Link from "next/link";
import { ApiError, apiJson } from "@/lib/api";
import {
  loginRequest,
  logoutRequest,
  registerRequest,
  useAuthStore,
} from "@/store/auth-store";
import { useGenerationStore, type UiPrompt } from "@/store/generation-store";
import { RealtimeBridge } from "./RealtimeBridge";

const PLACEHOLDERS = [
  "Neon-lit synthwave with tape-saturated drums…",
  "Sparse piano under rainfall and distant thunder…",
  "UK garage shuffle, pitched vocal chops, midnight city…",
  "Chamber strings that swell into broken-beat electronica…",
];

function GeneratingBars() {
  return (
    <div className="flex h-10 items-end gap-1" aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <motion.span
          key={i}
          className="w-1 rounded-full bg-volt/90"
          style={{ height: 6, originY: 1 }}
          animate={{ scaleY: [0.35, 1, 0.45, 0.9, 0.35] }}
          transition={{
            duration: 1.1,
            repeat: Infinity,
            delay: i * 0.08,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

function TrackCard({ prompt }: { prompt: UiPrompt }) {
  const a = prompt.audio;
  if (!a) return null;
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-surface/80 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <div className="pointer-events-none absolute -right-8 -top-16 h-40 w-40 rounded-full bg-ember/20 blur-3xl" />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">Track</p>
          <h3 className="font-display text-lg text-mist">{a.title}</h3>
          <p className="mt-1 line-clamp-2 font-body text-sm text-white/55">{prompt.text}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-white/40">
            {`${Math.floor(a.durationSec / 60)}:${String(a.durationSec % 60).padStart(2, "0")}`}
          </span>
          <a
            href={a.url}
            className="rounded-full border border-volt/50 bg-volt/10 px-4 py-2 font-mono text-xs text-volt transition hover:bg-volt/20"
          >
            Open
          </a>
        </div>
      </div>
    </motion.article>
  );
}

export function PromptStudio() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshAccess = useAuthStore((s) => s.refreshAccess);
  const prompts = useGenerationStore((s) => s.prompts);
  const setPrompts = useGenerationStore((s) => s.setPrompts);
  const upsertPrompt = useGenerationStore((s) => s.upsertPrompt);
  const completedCount = useGenerationStore((s) => s.completedCount);

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("demo@musicgpt.local");
  const [password, setPassword] = useState("password123");
  const [displayName, setDisplayName] = useState("Creator");
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [phIndex, setPhIndex] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const mountedBorder = useRef(false);
  const angle = useMotionValue(0);
  const borderBg = useMotionTemplate`conic-gradient(from ${angle}deg, rgba(200,255,0,0.95), rgba(255,77,46,0.85), rgba(200,255,0,0.35), rgba(200,255,0,0.95))`;

  useEffect(() => {
    mountedBorder.current = true;
    let raf = 0;
    const tick = () => {
      angle.set(angle.get() + 1.2);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [angle]);

  useEffect(() => {
    const t = setInterval(() => setPhIndex((i) => (i + 1) % PLACEHOLDERS.length), 3200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    (async () => {
      try {
        const data = await apiJson<{
          items: Array<{
            id: string;
            text: string;
            status: UiPrompt["status"];
            error: string | null;
            createdAt: string;
            audio: UiPrompt["audio"];
          }>;
        }>("/api/prompts", { accessToken });
        setPrompts(
          data.items.map((p) => ({
            id: p.id,
            text: p.text,
            status: p.status,
            error: p.error,
            createdAt: p.createdAt,
            audio: p.audio
              ? {
                  id: p.audio.id,
                  title: p.audio.title,
                  url: p.audio.url,
                  durationSec: p.audio.durationSec,
                }
              : null,
          }))
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          const ok = await refreshAccess();
          if (ok) return;
        }
      }
    })();
  }, [accessToken, refreshAccess, setPrompts]);

  const activeGeneration = useMemo(
    () => prompts.some((p) => p.status === "PENDING" || p.status === "PROCESSING"),
    [prompts]
  );

  async function onAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      if (authTab === "login") await loginRequest(email, password);
      else await registerRequest(email, password, displayName);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Auth failed");
    } finally {
      setBusy(false);
    }
  }

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !text.trim()) return;
    setSubmitError(null);
    setBusy(true);
    try {
      const res = await apiJson<{
        id: string;
        text: string;
        status: UiPrompt["status"];
        createdAt: string;
      }>("/api/prompts", {
        method: "POST",
        accessToken,
        body: JSON.stringify({ text: text.trim() }),
      });
      upsertPrompt({
        id: res.id,
        text: res.text,
        status: res.status,
        createdAt: res.createdAt,
      });
      setText("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setSubmitError("Rate limited — try again shortly.");
      } else if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Could not queue generation.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!user || !accessToken) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-8 px-4">
        <div>
          <h1 className="font-display text-4xl tracking-tight text-mist">MusicGPT</h1>
          <p className="mt-2 font-body text-white/55">
            Sign in to compose, queue, and stream realtime studio updates.
          </p>
        </div>
        <div className="flex gap-2 rounded-full border border-white/10 bg-surface/60 p-1 font-mono text-xs">
          {(["login", "register"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setAuthTab(tab)}
              className={`flex-1 rounded-full px-4 py-2 transition ${
                authTab === tab ? "bg-white/10 text-mist" : "text-white/45"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <form onSubmit={onAuthSubmit} className="flex flex-col gap-4">
          {authTab === "register" && (
            <label className="flex flex-col gap-1 font-body text-sm text-white/70">
              Display name
              <input
                className="rounded-xl border border-white/10 bg-deep/80 px-4 py-3 text-mist outline-none ring-volt/40 focus:ring-2"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
          )}
          <label className="flex flex-col gap-1 font-body text-sm text-white/70">
            Email
            <input
              type="email"
              required
              className="rounded-xl border border-white/10 bg-deep/80 px-4 py-3 text-mist outline-none ring-volt/40 focus:ring-2"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 font-body text-sm text-white/70">
            Password
            <input
              type="password"
              required
              minLength={8}
              className="rounded-xl border border-white/10 bg-deep/80 px-4 py-3 text-mist outline-none ring-volt/40 focus:ring-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {authError && <p className="text-sm text-ember">{authError}</p>}
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-gradient-to-r from-volt/90 to-ember/90 py-3 font-display text-ink transition hover:opacity-95 disabled:opacity-40"
          >
            {busy ? "…" : authTab === "login" ? "Enter studio" : "Create account"}
          </button>
        </form>
        <p className="font-mono text-[11px] text-white/35">
          Tip: first run <code className="text-volt/80">docker compose up</code> then register.
        </p>
      </div>
    );
  }

  return (
    <LayoutGroup>
      <RealtimeBridge />
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-white/40">Studio</p>
          <h1 className="font-display text-2xl text-mist sm:text-3xl">MusicGPT</h1>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-3 rounded-full border border-white/10 bg-surface/70 px-3 py-2 pr-4 shadow-lg backdrop-blur transition hover:border-volt/30"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-volt to-ember font-display text-sm text-ink">
              {(user.displayName ?? user.email).slice(0, 1).toUpperCase()}
            </span>
            <div className="hidden text-left sm:block">
              <p className="font-body text-sm text-mist">{user.displayName ?? user.email}</p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">{user.tier}</p>
            </div>
          </button>
          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
                className="absolute right-0 z-40 mt-3 w-72 overflow-hidden rounded-2xl border border-white/10 bg-deep/95 p-4 shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-3">
                  <motion.div
                    layoutId="profile-avatar"
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-volt to-ember font-display text-ink"
                  >
                    {(user.displayName ?? user.email).slice(0, 1).toUpperCase()}
                  </motion.div>
                  <div>
                    <p className="font-body text-sm text-mist">{user.displayName ?? user.email}</p>
                    <p className="font-mono text-[10px] text-white/45">{user.email}</p>
                  </div>
                </div>
                <dl className="mt-3 space-y-2 font-mono text-xs text-white/55">
                  <div className="flex justify-between">
                    <dt>Tier</dt>
                    <dd className="text-volt">{user.tier}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Completed tracks</dt>
                    <motion.dd
                      key={completedCount()}
                      initial={{ opacity: 0.4, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      {completedCount()}
                    </motion.dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-col gap-2 border-t border-white/5 pt-3">
                  <Link
                    href="/docs"
                    className="rounded-xl border border-white/10 px-3 py-2 text-center font-mono text-xs text-mist hover:bg-white/5"
                    onClick={() => setProfileOpen(false)}
                  >
                    API docs
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void logoutRequest();
                    }}
                    className="rounded-xl bg-white/5 px-3 py-2 font-mono text-xs text-ember hover:bg-ember/10"
                  >
                    Log out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      <section className="mt-10">
        <motion.form
          layout
          onSubmit={onGenerate}
          className={`relative mx-auto max-w-3xl transition-all ${focused ? "scale-[1.02]" : "scale-100"}`}
        >
          <motion.div
            className="rounded-[1.35rem] p-[1px]"
            style={{ background: borderBg }}
            initial={{ opacity: 0.3 }}
            animate={{ opacity: mountedBorder.current ? 1 : 0.3 }}
            transition={{ duration: 0.8 }}
          >
            <div className="rounded-[1.3rem] bg-deep/90 p-[1px] shadow-[0_0_80px_rgba(200,255,0,0.08)]">
              <div className="rounded-[1.25rem] bg-ink/90 px-4 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4">
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/35">
                    Prompt
                  </span>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={PLACEHOLDERS[phIndex]}
                    rows={focused ? 5 : 3}
                    className="mt-2 w-full resize-none bg-transparent font-body text-base text-mist outline-none placeholder:text-white/25"
                  />
                </label>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-white/45">
                    {activeGeneration ? (
                      <>
                        <GeneratingBars />
                        <span className="font-mono text-[11px] uppercase tracking-widest text-volt/90">
                          Generating
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-[11px] text-white/35">Queue is idle</span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !text.trim()}
                    className="rounded-full bg-mist px-6 py-2 font-display text-sm text-ink shadow-[0_0_40px_rgba(232,230,225,0.25)] transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-35"
                  >
                    Generate
                  </button>
                </div>
                {submitError && <p className="mt-3 font-mono text-xs text-ember">{submitError}</p>}
              </div>
            </div>
          </motion.div>
        </motion.form>
      </section>

      <section className="mt-16">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl text-mist">Recent generations</h2>
            <p className="font-body text-sm text-white/45">Synced live with your profile panel.</p>
          </div>
          <motion.span
            key={completedCount()}
            layout
            className="font-mono text-xs text-volt/90"
          >
            {completedCount()} ready
          </motion.span>
        </div>

        {prompts.length === 0 ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-2xl border border-dashed border-white/15 bg-surface/40 px-6 py-12 text-center font-body text-white/45"
          >
            Empty canvas — describe a mood, scene, or texture to begin.
          </motion.p>
        ) : (
          <div className="flex flex-col gap-4">
            <AnimatePresence mode="popLayout">
              {prompts.map((p) => (
                <motion.div key={p.id} layout className="flex flex-col gap-3">
                  {(p.status === "PENDING" || p.status === "PROCESSING") && (
                    <motion.div
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-surface/60 px-4 py-4 backdrop-blur"
                    >
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
                          {p.status}
                        </p>
                        <p className="mt-1 max-w-xl font-body text-sm text-mist">{p.text}</p>
                        {p.progressMessage && (
                          <p className="mt-2 font-mono text-xs text-volt/80">{p.progressMessage}</p>
                        )}
                      </div>
                      <GeneratingBars />
                    </motion.div>
                  )}
                  {p.status === "FAILED" && (
                    <motion.div
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="rounded-2xl border border-ember/40 bg-ember/5 px-4 py-4"
                    >
                      <p className="font-mono text-[10px] uppercase text-ember">Failed</p>
                      <p className="mt-1 font-body text-sm text-mist">{p.text}</p>
                      <p className="mt-2 font-mono text-xs text-ember/90">{p.error}</p>
                    </motion.div>
                  )}
                  {p.status === "COMPLETED" && <TrackCard prompt={p} />}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>
    </LayoutGroup>
  );
}
