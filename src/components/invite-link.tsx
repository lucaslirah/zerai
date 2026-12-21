"use client";

import { useState } from "react";

/** Link de convite com botões de copiar e de compartilhar no WhatsApp. */
export function InviteLink({
  code,
  groupName,
  baseUrl,
}: {
  code: string;
  groupName: string;
  baseUrl: string;
}) {
  const [copied, setCopied] = useState(false);
  const url = `${baseUrl.replace(/\/$/, "")}/convite/${code}`;
  const message = `Entra no grupo "${groupName}" no Zeraí pra gente organizar as jogatinas: ${url}`;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <code className="rounded bg-slate-800 px-2 py-1">{url}</code>
      <button
        type="button"
        className="btn-secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copiado!" : "Copiar"}
      </button>
      <a
        className="btn-secondary"
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Enviar no WhatsApp
      </a>
    </div>
  );
}
