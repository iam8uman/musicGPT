import path from "path";
import { config } from "dotenv";
import http from "http";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { getRedisSubscriber, NOTIFY_CHANNEL } from "@music-gpt/shared";

config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), ".env") });

const PORT = Number(process.env.REALTIME_PORT ?? 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "http://localhost:3000";

function getAccessSecret(): string {
  const s = process.env.JWT_ACCESS_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_ACCESS_SECRET must be at least 32 characters");
  return s;
}

const httpServer = http.createServer(
  cors({
    origin: CORS_ORIGIN,
    credentials: true,
  })
);

const io = new Server(httpServer, {
  cors: { origin: CORS_ORIGIN, credentials: true },
});

io.use((socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ??
      (typeof socket.handshake.headers.authorization === "string"
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, "")
        : null);
    if (!token) return next(new Error("Unauthorized"));
    const payload = jwt.verify(token, getAccessSecret()) as { sub: string };
    socket.data.userId = payload.sub;
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId as string;
  const room = `user:${userId}`;
  socket.join(room);
  socket.emit("ready", { room });
});

const sub = getRedisSubscriber();
sub
  .subscribe(NOTIFY_CHANNEL)
  .catch((err) => console.error("redis subscribe error", err));

sub.on("message", (_channel, message) => {
  try {
    const parsed = JSON.parse(message) as {
      userId: string;
      type: string;
      payload: unknown;
    };
    const room = `user:${parsed.userId}`;
    io.to(room).emit(parsed.type, parsed.payload);
  } catch (e) {
    console.error("bad notify message", e);
  }
});

httpServer.listen(PORT, () => {
  console.log(`Realtime server on :${PORT}`);
});
