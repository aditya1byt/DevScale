import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const { Pool } = pg;

interface GlobalPrisma {
  prisma?: PrismaClient;
  pool?: pg.Pool;
}

const globalForPrisma = globalThis as unknown as GlobalPrisma;

function getPrismaClient() {
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }

  let pool = globalForPrisma.pool;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5, // Limit connections to prevent Neon pool exhaustion
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
    });
    pool.on("error", () => {
      console.error("[prisma/pg] Unexpected pool error");
    });
    globalForPrisma.pool = pool;
  }

  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
  }

  return client;
}

export const prisma = getPrismaClient();
