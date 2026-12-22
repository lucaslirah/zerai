import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Local: DATABASE_URL. Vercel: POSTGRES_URL, criada pela integração do Supabase
// (transaction pooler, adequado para funções serverless).
function getConnectionString() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) {
    throw new Error("DATABASE_URL (ou POSTGRES_URL) não está definida");
  }
  // O pg trata sslmode=require como verify-full, e o certificado do pooler do
  // Supabase é assinado por uma CA própria. uselibpqcompat mantém o significado
  // do libpq: conexão criptografada, sem verificar a CA.
  const parsed = new URL(url);
  if (
    parsed.searchParams.get("sslmode") === "require" &&
    !parsed.searchParams.has("uselibpqcompat")
  ) {
    parsed.searchParams.set("uselibpqcompat", "true");
  }
  return parsed.toString();
}

function createClient() {
  const connectionString = getConnectionString();
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// Reaproveita o cliente entre recargas do servidor de desenvolvimento.
export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
