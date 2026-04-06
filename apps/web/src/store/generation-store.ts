import { create } from "zustand";

export type UiPromptStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

export type UiAudio = {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  createdAt?: string;
};

export type UiPrompt = {
  id: string;
  text: string;
  status: UiPromptStatus;
  error?: string | null;
  progress?: number;
  progressMessage?: string;
  audio?: UiAudio | null;
  createdAt: string;
};

type GenState = {
  prompts: UiPrompt[];
  setPrompts: (items: UiPrompt[]) => void;
  upsertPrompt: (p: UiPrompt) => void;
  patchPrompt: (id: string, patch: Partial<UiPrompt>) => void;
  completedCount: () => number;
};

export const useGenerationStore = create<GenState>((set, get) => ({
  prompts: [],
  setPrompts: (items) => set({ prompts: items }),
  upsertPrompt: (p) =>
    set((s) => {
      const i = s.prompts.findIndex((x) => x.id === p.id);
      if (i === -1) return { prompts: [p, ...s.prompts] };
      const next = [...s.prompts];
      next[i] = { ...next[i], ...p };
      return { prompts: next };
    }),
  patchPrompt: (id, patch) =>
    set((s) => ({
      prompts: s.prompts.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    })),
  completedCount: () => get().prompts.filter((p) => p.status === "COMPLETED").length,
}));
