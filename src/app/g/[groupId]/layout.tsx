import { Suspense } from "react";
import Link from "next/link";
import { requireMember } from "@/lib/session";

export default function GroupLayout({ children, params }: LayoutProps<"/g/[groupId]">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<div className="h-16" />}>
        <GroupHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function GroupHeader({ params }: Pick<LayoutProps<"/g/[groupId]">, "params">) {
  const { groupId } = await params;
  const { group, user } = await requireMember(groupId);
  const base = `/g/${group.id}`;
  const tabs = [
    { href: base, label: "Fila do grupo" },
    { href: `${base}/jogatinas`, label: "Jogatinas" },
    { href: `${base}/membros/${user.id}`, label: "Minha lista" },
    { href: `${base}/membros`, label: "Membros" },
    { href: `${base}/historico`, label: "Histórico" },
  ];
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{group.name}</h1>
      <nav className="flex flex-wrap gap-2 text-sm">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className="btn-secondary">
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
