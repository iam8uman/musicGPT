import { prisma } from "@music-gpt/shared";

export type SearchHit =
  | {
      type: "user";
      id: string;
      email: string;
      displayName: string | null;
      tier: string;
      score: number;
    }
  | {
      type: "audio";
      id: string;
      title: string;
      url: string;
      durationSec: number;
      userId: string;
      promptId: string;
      score: number;
    };

function scoreText(field: string | null | undefined, q: string, qLower: string): number {
  if (!field) return 0;
  const f = field.toLowerCase();
  if (f === qLower) return 100;
  if (f.startsWith(qLower)) return 85;
  if (f.includes(qLower)) return 70;
  const words = qLower.split(/\s+/).filter(Boolean);
  if (words.every((w) => f.includes(w))) return 55;
  return 0;
}

const PAGE = 20;

export async function unifiedSearch(
  q: string,
  cursor: string | null
): Promise<{ items: SearchHit[]; nextCursor: string | null }> {
  const trimmed = q.trim();
  if (!trimmed) return { items: [], nextCursor: null };

  const qLower = trimmed.toLowerCase();
  const offset = cursor ? parseInt(cursor, 10) || 0 : 0;

  const [users, audios] = await Promise.all([
    prisma.user.findMany({
      where: {
        OR: [
          { email: { contains: trimmed, mode: "insensitive" } },
          { displayName: { contains: trimmed, mode: "insensitive" } },
        ],
      },
      take: PAGE + 5,
      skip: 0,
    }),
    prisma.audio.findMany({
      where: { title: { contains: trimmed, mode: "insensitive" } },
      take: PAGE + 5,
      skip: 0,
    }),
  ]);

  const hits: SearchHit[] = [];

  for (const u of users) {
    const s = Math.max(scoreText(u.email, trimmed, qLower), scoreText(u.displayName, trimmed, qLower));
    if (s > 0) {
      hits.push({
        type: "user",
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        tier: u.tier,
        score: s,
      });
    }
  }

  for (const a of audios) {
    const s = scoreText(a.title, trimmed, qLower);
    if (s > 0) {
      hits.push({
        type: "audio",
        id: a.id,
        title: a.title,
        url: a.url,
        durationSec: a.durationSec,
        userId: a.userId,
        promptId: a.promptId,
        score: s,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || a.type.localeCompare(b.type));
  const sliced = hits.slice(offset, offset + PAGE);
  const nextCursor = offset + PAGE < hits.length ? String(offset + PAGE) : null;

  return { items: sliced, nextCursor };
}
