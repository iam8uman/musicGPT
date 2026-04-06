import path from "path";
import { config } from "dotenv";
import { Worker, Queue } from "bullmq";
import {
  prisma,
  getRedisUrl,
  PROMPT_QUEUE_NAME,
  tierJobPriority,
  notifyUser,
  invalidateAudioCache,
} from "@music-gpt/shared";

config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), ".env") });

const connection = { url: getRedisUrl() };

const queue = new Queue(PROMPT_QUEUE_NAME, { connection });

async function enqueuePending(): Promise<void> {
  const pending = await prisma.prompt.findMany({
    where: { status: "PENDING" },
    take: 100,
    orderBy: { createdAt: "asc" },
    include: { user: true },
  });

  for (const p of pending) {
    const priority = tierJobPriority(p.user.tier === "PAID");
    try {
      await queue.add(
        "generate",
        { promptId: p.id, userId: p.userId },
        {
          jobId: p.id,
          priority,
        }
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("already exists") && !msg.includes("duplicate")) {
        console.warn("enqueue skip", p.id, msg);
      }
    }
  }
}

setInterval(() => {
  enqueuePending().catch((err) => console.error("scheduler", err));
}, 5000);
enqueuePending().catch(console.error);

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

const worker = new Worker(
  PROMPT_QUEUE_NAME,
  async (job) => {
    const { promptId, userId } = job.data as { promptId: string; userId: string };

    const existing = await prisma.prompt.findUnique({
      where: { id: promptId },
      include: { user: true, audio: true },
    });
    if (!existing) return;
    if (existing.status === "FAILED") return;
    if (existing.status === "COMPLETED" && !existing.audio) return;

    if (existing.audio) {
      await invalidateAudioCache().catch(() => {});
      await notifyUser(userId, {
        type: "prompt:completed",
        payload: {
          promptId,
          audio: {
            id: existing.audio.id,
            title: existing.audio.title,
            url: existing.audio.url,
            durationSec: existing.audio.durationSec,
            createdAt: existing.audio.createdAt.toISOString(),
          },
        },
      });
      return;
    }

    try {
      if (existing.status === "PENDING") {
        await prisma.prompt.update({
          where: { id: promptId },
          data: { status: "PROCESSING" },
        });
      }

      await notifyUser(userId, {
        type: "prompt:processing",
        payload: { promptId },
      });

      await notifyUser(userId, {
        type: "prompt:progress",
        payload: { promptId, progress: 35, message: "Shaping arrangement…" },
      });

      const ms = 5000 + Math.floor(Math.random() * 5000);
      await delay(ms);

      await notifyUser(userId, {
        type: "prompt:progress",
        payload: { promptId, progress: 78, message: "Mastering output…" },
      });

      const fail = Math.random() < 0.08;
      if (fail) {
        await prisma.prompt.update({
          where: { id: promptId },
          data: { status: "FAILED", error: "Generation failed (simulated)." },
        });
        await notifyUser(userId, {
          type: "prompt:failed",
          payload: { promptId, error: "Generation failed (simulated)." },
        });
        return;
      }

      const title =
        existing.text.length > 48 ? `${existing.text.slice(0, 45)}…` : existing.text;

      const audio = await prisma.audio.create({
        data: {
          userId,
          promptId,
          title,
          url: `https://example.com/audio/${promptId}.mp3`,
          durationSec: 120 + Math.floor(Math.random() * 180),
        },
      });

      await prisma.prompt.update({
        where: { id: promptId },
        data: { status: "COMPLETED" },
      });

      await invalidateAudioCache().catch(() => {});

      await notifyUser(userId, {
        type: "prompt:completed",
        payload: {
          promptId,
          audio: {
            id: audio.id,
            title: audio.title,
            url: audio.url,
            durationSec: audio.durationSec,
            createdAt: audio.createdAt.toISOString(),
          },
        },
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Worker error";
      await prisma.prompt.updateMany({
        where: { id: promptId, status: { not: "COMPLETED" } },
        data: { status: "FAILED", error: message },
      });
      await notifyUser(userId, {
        type: "prompt:failed",
        payload: { promptId, error: message },
      });
      throw e;
    }
  },
  { connection }
);

worker.on("failed", (job, err) => {
  console.error("job failed", job?.id, err);
});

worker.on("completed", (job) => {
  console.log("completed", job.id);
});

console.log("Worker listening on queue", PROMPT_QUEUE_NAME);
