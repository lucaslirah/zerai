import { Suspense } from "react";
import { requireMember } from "@/lib/session";
import { getActivities } from "@/lib/activity";
import { describeActivity } from "@/lib/labels";
import { Avatar, Loading, timeAgo } from "@/components/ui";

export default function HistoryPage({ params }: PageProps<"/g/[groupId]/historico">) {
  return (
    <Suspense fallback={<Loading />}>
      <History params={params} />
    </Suspense>
  );
}

async function History({ params }: Pick<PageProps<"/g/[groupId]/historico">, "params">) {
  const { groupId } = await params;
  await requireMember(groupId);
  const activities = await getActivities(groupId, 100);

  if (activities.length === 0) return <p className="text-slate-400">Nada por aqui ainda.</p>;

  return (
    <ul className="space-y-2">
      {activities.map((a) => (
        <li key={a.id} className="flex items-start gap-3 text-sm">
          <Avatar name={a.actor.name} image={a.actor.image} size={24} />
          <p>
            <span className="font-medium">{a.actor.name}</span> {describeActivity(a)}
            <span className="text-slate-500"> · {timeAgo(a.createdAt)}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
