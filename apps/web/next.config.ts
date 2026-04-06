import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@music-gpt/shared"],
  serverExternalPackages: ["@prisma/client", "ioredis", "bullmq"],
};

export default nextConfig;
