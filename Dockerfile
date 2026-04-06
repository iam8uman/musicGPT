FROM node:20-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

COPY package.json ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY apps/realtime/package.json apps/realtime/
COPY packages/shared/package.json packages/shared/
COPY prisma ./prisma

RUN npm install

COPY packages/shared packages/shared
COPY apps/web apps/web
COPY apps/worker apps/worker
COPY apps/realtime apps/realtime

RUN npx prisma generate
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w web

# --- Web ---
FROM node:20-alpine AS web
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk add --no-cache libc6-compat openssl
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/web ./apps/web
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "web"]

# --- Worker ---
FROM node:20-alpine AS worker
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/worker ./apps/worker
CMD ["npm", "run", "start", "-w", "worker"]

# --- Realtime ---
FROM node:20-alpine AS realtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/realtime ./apps/realtime
CMD ["npm", "run", "start", "-w", "realtime"]
