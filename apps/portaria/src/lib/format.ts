// Funções puras: podem ser usadas no servidor e no navegador.

export const onlyDigits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizePlate(s: string | null | undefined): string {
  return (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidCpf(raw: string): boolean {
  const c = onlyDigits(raw);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(c[9]) && calc(10) === Number(c[10]);
}

export function formatCpf(raw: string | null | undefined): string {
  const c = onlyDigits(raw);
  if (c.length !== 11) return raw ?? "";
  return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
}

export function maskCpf(raw: string | null | undefined): string {
  const c = onlyDigits(raw);
  if (c.length !== 11) return c ? "***" : "";
  return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`;
}

export function formatPhone(raw: string | null | undefined): string {
  const t = onlyDigits(raw);
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
  return raw ?? "";
}

export function maskPhone(raw: string | null | undefined): string {
  const t = onlyDigits(raw);
  if (t.length < 4) return t ? "****" : "";
  return `(**) *****-${t.slice(-4)}`;
}

export function maskDoc(raw: string | null | undefined): string {
  const t = (raw ?? "").replace(/\s/g, "");
  if (!t) return "";
  if (t.length <= 3) return "***";
  return "*".repeat(Math.max(3, t.length - 3)) + t.slice(-3);
}

export function formatDateTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeAgo(ms: number | null | undefined): string {
  if (!ms) return "nunca";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "agora";
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dia${d > 1 ? "s" : ""}`;
}

export const TIPOS = {
  membro: "Membro da comunidade",
  visitante: "Visitante",
  convidado: "Convidado de evento",
  prestador: "Prestador de serviço",
  funcionario: "Funcionário / voluntário",
} as const;
export type Tipo = keyof typeof TIPOS;

export const PAPEIS = {
  porteiro: "Portaria / Segurança",
  supervisor: "Coordenador de segurança",
  gestor: "Gestor / Diretoria",
} as const;
export type Papel = keyof typeof PAPEIS;

/** Distância euclidiana entre descritores faciais (128 posições). */
export function faceDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}
