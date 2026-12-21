import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { prisma } from "./prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  user: {
    additionalFields: {
      // SteamID64 do perfil vinculado. Definido pelo app, nunca pelo cliente.
      steamId: { type: "string", required: false, input: false },
    },
  },
  // nextCookies precisa ser o último plugin.
  plugins: [nextCookies()],
});
