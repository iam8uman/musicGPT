import { create } from "zustand";
import { persist } from "zustand/middleware";
import { apiFetch, apiJson } from "@/lib/api";

export type Tier = "FREE" | "PAID";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string | null;
  tier: Tier;
};

type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  setSession: (accessToken: string, refreshToken: string | null, user: AuthUser) => void;
  clear: () => void;
  refreshAccess: () => Promise<boolean>;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: (accessToken, refreshToken, user) =>
        set({ accessToken, refreshToken: refreshToken ?? get().refreshToken, user }),
      clear: () => set({ accessToken: null, refreshToken: null, user: null }),
      refreshAccess: async () => {
        const rt = get().refreshToken;
        const res = await apiFetch("/api/auth/refresh", {
          method: "POST",
          body: rt ? JSON.stringify({ refreshToken: rt }) : "{}",
        });
        if (!res.ok) return false;
        const data = (await res.json()) as {
          accessToken: string;
          refreshToken?: string;
          user: AuthUser;
        };
        set({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken ?? get().refreshToken,
          user: data.user,
        });
        return true;
      },
    }),
    {
      name: "musicgpt-auth",
      partialize: (s) => ({
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
        user: s.user,
      }),
    }
  )
);

export async function loginRequest(email: string, password: string) {
  const data = await apiJson<{
    accessToken: string;
    refreshToken: string;
    user: AuthUser;
  }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  useAuthStore.getState().setSession(data.accessToken, data.refreshToken, data.user);
}

export async function registerRequest(
  email: string,
  password: string,
  displayName?: string
) {
  const data = await apiJson<{
    accessToken: string;
    refreshToken: string;
    user: AuthUser;
  }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, displayName }),
  });
  useAuthStore.getState().setSession(data.accessToken, data.refreshToken, data.user);
}

export async function logoutRequest() {
  const { accessToken, refreshToken, clear } = useAuthStore.getState();
  try {
    await apiFetch("/api/auth/logout", {
      method: "POST",
      accessToken,
      body: JSON.stringify({ refreshToken }),
    });
  } finally {
    clear();
  }
}
