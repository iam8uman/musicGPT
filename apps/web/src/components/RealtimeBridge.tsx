"use client";

import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuthStore } from "@/store/auth-store";
import { useGenerationStore } from "@/store/generation-store";

const socketUrl = () => process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";

export function RealtimeBridge() {
  const accessToken = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    if (!accessToken) return;
    const socket: Socket = io(socketUrl(), {
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });

    const { patchPrompt } = useGenerationStore.getState();

    socket.on("prompt:processing", (payload: { promptId: string }) => {
      patchPrompt(payload.promptId, { status: "PROCESSING", progress: 5 });
    });

    socket.on(
      "prompt:progress",
      (payload: { promptId: string; progress: number; message?: string }) => {
        patchPrompt(payload.promptId, {
          status: "PROCESSING",
          progress: payload.progress,
          progressMessage: payload.message,
        });
      }
    );

    socket.on(
      "prompt:completed",
      (payload: {
        promptId: string;
        audio: {
          id: string;
          title: string;
          url: string;
          durationSec: number;
          createdAt: string;
        };
      }) => {
        patchPrompt(payload.promptId, {
          status: "COMPLETED",
          audio: payload.audio,
          progress: 100,
          progressMessage: undefined,
          error: null,
        });
      }
    );

    socket.on("prompt:failed", (payload: { promptId: string; error: string }) => {
      patchPrompt(payload.promptId, {
        status: "FAILED",
        error: payload.error,
        progress: undefined,
        progressMessage: undefined,
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken]);

  return null;
}
