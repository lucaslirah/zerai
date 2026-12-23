import type { GameStatus } from "@/generated/prisma/enums";
import { STATUS_COLOR, STATUS_LABEL } from "@/lib/labels";

export function StatusBadge({ status }: { status: GameStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Avatar({ name, image, size = 28 }: { name: string; image: string | null; size?: number }) {
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt={name}
        title={name}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="rounded-full"
      />
    );
  }
  return (
    <span
      title={name}
      style={{ width: size, height: size }}
      className="inline-flex items-center justify-center rounded-full bg-slate-700 text-xs"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Cover({ url, name }: { url: string | null; name: string }) {
  if (!url) {
    return (
      <div className="flex h-14 w-32 shrink-0 items-center justify-center rounded bg-slate-800 text-center text-xs text-slate-400">
        {name}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="h-14 w-32 shrink-0 rounded object-cover" />;
}

export function Loading() {
  return <p className="text-slate-400">Carregando…</p>;
}

export function timeAgo(date: Date) {
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "agora";
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  return date.toLocaleDateString("pt-BR");
}

/** Barra de progresso de 0 a 100. */
export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  return (
    <div className="flex items-center gap-2" title={label}>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Progresso"}
        className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-slate-800"
      >
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-400">{percent}%</span>
    </div>
  );
}
