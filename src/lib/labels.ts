import type { GameStatus, Rsvp } from "@/generated/prisma/enums";
import { formatDuration, formatSessionDate } from "./datetime";

export const STATUS_LABEL: Record<GameStatus, string> = {
  QUERO_JOGAR: "Quero jogar",
  JOGANDO: "Jogando",
  PAUSADO: "Pausado",
  FINALIZADO: "Finalizado",
  DROPADO: "Dropado",
};

/**
 * Status que qualquer participante pode definir direto num jogo do grupo.
 * Dropar exige votação (fase 2), por isso fica fora daqui.
 */
export const GROUP_EDITABLE_STATUSES: GameStatus[] = [
  "QUERO_JOGAR",
  "JOGANDO",
  "PAUSADO",
  "FINALIZADO",
];

export const ALL_STATUSES: GameStatus[] = [
  "QUERO_JOGAR",
  "JOGANDO",
  "PAUSADO",
  "FINALIZADO",
  "DROPADO",
];

export const STATUS_COLOR: Record<GameStatus, string> = {
  QUERO_JOGAR: "bg-slate-700 text-slate-100",
  JOGANDO: "bg-emerald-600 text-white",
  PAUSADO: "bg-amber-500 text-black",
  FINALIZADO: "bg-sky-600 text-white",
  DROPADO: "bg-rose-700 text-white",
};

export const RSVP_LABEL: Record<Rsvp, string> = {
  VOU: "Vou",
  TALVEZ: "Talvez",
  NAO_VOU: "Não vou",
};

export const RSVPS: Rsvp[] = ["VOU", "TALVEZ", "NAO_VOU"];

/** Data guardada no histórico como ISO; mostra "sexta, 26/12 às 21h". */
function when(iso: string | null) {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? formatSessionDate(d) : "";
}

export const PROPOSAL_LABEL: Record<"REMOVER" | "DROPAR", string> = {
  REMOVER: "remover",
  DROPAR: "dropar",
};

function verb(kind: string | null) {
  return kind === "REMOVER" ? "remover" : "dropar";
}

/** Texto legível para cada tipo de registro do histórico. */
export function describeActivity(a: {
  action: string;
  label: string | null;
  oldValue: string | null;
  newValue: string | null;
}): string {
  const game = a.label ? `"${a.label}"` : "um jogo";
  const st = (v: string | null) =>
    v && v in STATUS_LABEL ? STATUS_LABEL[v as GameStatus] : (v ?? "");
  switch (a.action) {
    case "group.created":
      return `criou o grupo ${a.label ?? ""}`.trim();
    case "group.joined":
      return "entrou no grupo";
    case "group_game.added":
      return `adicionou ${game} à fila do grupo`;
    case "group_game.status":
      return `mudou ${game} de ${st(a.oldValue)} para ${st(a.newValue)}`;
    case "group_game.moved":
      return `moveu ${game} da posição ${a.oldValue} para ${a.newValue} na fila do grupo`;
    case "group_game.participant_added":
      return `adicionou ${a.newValue} como participante de ${game}`;
    case "group_game.participant_removed":
      return `removeu ${a.oldValue} dos participantes de ${game}`;
    case "group_game.cover":
      return `trocou a capa de ${game}`;
    case "group_game.cover_removed":
      return `removeu a capa de ${game}`;
    case "user_game.cover":
      return `trocou a capa de ${game} na lista pessoal`;
    case "user_game.cover_removed":
      return `removeu a capa de ${game} na lista pessoal`;
    case "user_game.added":
      return `adicionou ${game} à lista pessoal`;
    case "user_game.status":
      return `mudou ${game} da lista pessoal de ${st(a.oldValue)} para ${st(a.newValue)}`;
    case "user_game.moved":
      return `moveu ${game} da posição ${a.oldValue} para ${a.newValue} na lista pessoal`;
    case "user_game.removed":
      return `removeu ${game} da lista pessoal`;
    case "session.scheduled":
      return `agendou uma jogatina de ${game} para ${when(a.newValue)}`;
    case "session.cancelled":
      return `cancelou a jogatina de ${game} de ${when(a.oldValue)}`;
    case "session.rsvp": {
      const [iso, answer] = (a.newValue ?? "").split("|");
      const text = answer === "VOU" ? "confirmou presença" : answer === "TALVEZ" ? "respondeu talvez" : "avisou que não vai";
      return `${text} na jogatina de ${game} de ${when(iso)}`;
    }
    case "session.registered": {
      const [iso, minutes] = (a.newValue ?? "").split("|");
      return `registrou ${formatDuration(Number(minutes))} de ${game} na jogatina de ${when(iso)}`;
    }
    case "group_game.estimate":
      if (!a.newValue) return `removeu o tempo para zerar de ${game}`;
      return a.oldValue
        ? `mudou o tempo para zerar de ${game} de ${a.oldValue}h para ${a.newValue}h`
        : `informou ${a.newValue}h como tempo para zerar ${game}`;
    case "group_game.progress_override":
      return a.newValue === null
        ? `voltou o progresso de ${game} ao cálculo automático`
        : `corrigiu o progresso de ${game} para ${a.newValue}%`;
    case "milestones.updated":
      return a.newValue === "0"
        ? `removeu os marcos da história de ${game}`
        : `definiu ${a.newValue} ${a.newValue === "1" ? "marco" : "marcos"} da história de ${game}`;
    case "interest.added":
      return `marcou interesse em ${game}`;
    case "interest.removed":
      return `tirou o interesse em ${game}`;
    case "proposal.opened":
      return `abriu uma votação para ${verb(a.newValue)} ${game}`;
    case "proposal.vote":
      return `votou ${a.newValue === "A_FAVOR" ? "a favor de" : "contra"} ${verb(a.oldValue)} ${game}`;
    case "proposal.approved":
      return a.newValue === "REMOVER"
        ? `fechou a votação: ${game} foi removido do grupo`
        : `fechou a votação: ${game} foi dropado`;
    case "proposal.rejected":
      return `fechou a votação: o grupo decidiu não ${verb(a.newValue)} ${game}`;
    case "proposal.expired":
      return `teve a votação para ${verb(a.newValue)} ${game} expirada sem maioria`;
    case "user.steam_linked":
      return "vinculou o perfil Steam";
    default:
      return a.action;
  }
}
