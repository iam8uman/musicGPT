import { Queue } from "bullmq";
import { getRedisUrl } from "./redis";

export const PROMPT_QUEUE_NAME = "prompt-generation";

let promptQueue: Queue | null = null;

export function getPromptQueue(): Queue {
  if (!promptQueue) {
    promptQueue = new Queue(PROMPT_QUEUE_NAME, {
      connection: { url: getRedisUrl() },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }
  return promptQueue;
}

/** PAID = 1, FREE = 10 (lower number = higher priority in BullMQ). */
export function tierJobPriority(isPaid: boolean): number {
  return isPaid ? 1 : 10;
}
