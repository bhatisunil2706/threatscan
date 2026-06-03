FROM node:25-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat openssl ca-certificates
WORKDIR /app

# Trust corporate proxy CA (Zscaler)
COPY zscaler-ca.pem /usr/local/share/ca-certificates/zscaler-ca.crt
RUN update-ca-certificates

# Install dependencies
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma Client
RUN npx prisma generate

# Build Next.js — provide a dummy DB URL so Prisma client can initialise during
# static page-data collection (no actual connection is made at build time)
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NODE_OPTIONS=--use-openssl-ca
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt

RUN apk add --no-cache ca-certificates

# Trust corporate proxy CA (Zscaler) in the runtime image
COPY zscaler-ca.pem /usr/local/share/ca-certificates/zscaler-ca.crt
RUN update-ca-certificates

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy necessary files
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

USER nextjs

EXPOSE 3000

ENV PORT=3000

CMD ["node", "server.js"]
