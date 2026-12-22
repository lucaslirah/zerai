import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { getCurrentUser } from "@/lib/session";
import { signOut } from "@/app/actions/groups";
import { Avatar } from "@/components/ui";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Zeraí",
  description: "Organize os jogos que você e seus amigos querem zerar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      data-accent="emerald"
      // O script de tema troca data-theme e data-accent antes da hidratação.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-slate-800">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
            <Link href="/grupos" className="text-lg font-bold">
              Zera<span className="text-emerald-400">í</span>
            </Link>
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <div className="flex items-center gap-3 text-sm">
      <Link href="/perfil" className="flex items-center gap-2 hover:underline">
        <Avatar name={user.name} image={user.image} />
        <span className="hidden sm:inline">{user.name}</span>
      </Link>
      <form action={signOut}>
        <button type="submit" className="btn-icon">
          Sair
        </button>
      </form>
    </div>
  );
}
