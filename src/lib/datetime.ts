// Datas das jogatinas. O grupo inteiro usa o horário de Brasília.

export const TIME_ZONE = "America/Sao_Paulo";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function zonedParts(date: Date) {
  const p = Object.fromEntries(partsFormatter.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
  };
}

/** Diferença, em ms, entre o horário de Brasília e o UTC no instante dado. */
function offsetMs(date: Date) {
  const p = zonedParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(date.getTime() / 60000) * 60000;
}

/**
 * Converte o valor de um <input type="datetime-local"> ("2026-12-26T21:00"),
 * lido como horário de Brasília, para um Date. Retorna null se for inválido.
 */
export function parseLocalDateTime(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Duas passadas acertam o fuso mesmo perto de uma troca de horário de verão.
  let ts = guess - offsetMs(new Date(guess));
  ts = guess - offsetMs(new Date(ts));
  const result = new Date(ts);
  const back = zonedParts(result);
  if (back.year !== y || back.month !== mo || back.day !== d || back.hour !== h || back.minute !== mi) {
    return null;
  }
  return result;
}

/** Valor para um <input type="datetime-local"> no horário de Brasília. */
export function toLocalInputValue(date: Date) {
  const p = zonedParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

const longFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const dayFormatter = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, dateStyle: "short" });

/** "sexta, 26/12 às 21h" ou "sexta, 26/12 às 21h30". */
export function formatSessionDate(date: Date) {
  const p = Object.fromEntries(longFormatter.formatToParts(date).map((x) => [x.type, x.value]));
  const weekday = p.weekday.replace("-feira", "");
  const time = p.minute === "00" ? `${Number(p.hour)}h` : `${Number(p.hour)}h${p.minute}`;
  return `${weekday}, ${p.day}/${p.month} às ${time}`;
}

/** Dia do calendário em Brasília, para comparar "hoje" e "amanhã". */
function dayKey(date: Date) {
  return dayFormatter.format(date);
}

/** "hoje às 21h", "amanhã às 21h" ou a data completa. */
export function formatSessionDateRelative(date: Date, now = new Date()) {
  const full = formatSessionDate(date);
  const time = full.slice(full.indexOf(" às ") + 1);
  if (dayKey(date) === dayKey(now)) return `hoje ${time}`;
  if (dayKey(date) === dayKey(new Date(now.getTime() + 86400000))) return `amanhã ${time}`;
  return full;
}

/** "2h30", "45 min", "3h". */
export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
