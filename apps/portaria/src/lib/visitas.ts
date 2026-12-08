import "server-only";
import { db, now, plain } from "./db";
import { randomToken, sha256 } from "./crypto";
import { audit } from "./audit";
import { HttpError, type Ctx } from "./auth";

export type Visita = {
  id: number;
  pessoa_id: number;
  pessoa_nome: string;
  pessoa_tipo: string;
  restrito: number;
  unidade: string;
  anfitriao: string | null;
  status: "aguardando" | "autorizada" | "negada" | "dentro" | "saiu" | "expirada";
  autorizado_por: string | null;
  criado_em: number;
  resposta_em: number | null;
  entrada_em: number | null;
  saida_em: number | null;
  token_expira: number | null;
};

export const STATUS_LABEL: Record<Visita["status"], string> = {
  aguardando: "Aguardando confirmação",
  autorizada: "Autorizada",
  negada: "Negada",
  dentro: "Dentro",
  saiu: "Saiu",
  expirada: "Pedido expirou",
};

const SELECT = `SELECT v.*, p.nome AS pessoa_nome, p.tipo AS pessoa_tipo, p.restrito FROM visitas v JOIN pessoas p ON p.id = v.pessoa_id`;
const TOKEN_TTL = 2 * 60 * 60 * 1000;

export function visitasAbertas(): Visita[] {
  const rows = db()
    .prepare(`${SELECT} WHERE v.status IN ('aguardando','autorizada','negada','dentro') AND (v.status != 'negada' OR v.resposta_em > ?) ORDER BY v.status = 'dentro', v.criado_em DESC`)
    .all(now() - 30 * 60 * 1000);
  return plain<Visita>(rows);
}

export function visitasDaPessoa(pessoaId: number, limit = 10): Visita[] {
  return plain<Visita>(db().prepare(`${SELECT} WHERE v.pessoa_id = ? ORDER BY v.criado_em DESC LIMIT ?`).all(pessoaId, limit));
}

export function historico(limit = 200, desde?: number): Visita[] {
  return plain<Visita>(db().prepare(`${SELECT} WHERE v.criado_em >= ? ORDER BY v.criado_em DESC LIMIT ?`).all(desde ?? 0, limit));
}

function getVisita(id: number): Visita {
  const v = db().prepare(`${SELECT} WHERE v.id = ?`).get(id) as Visita | undefined;
  if (!v) throw new HttpError(404, "Visita não encontrada.");
  return v;
}

function assertNotRestrito(pessoaId: number, ctx: Ctx) {
  const p = db().prepare("SELECT restrito FROM pessoas WHERE id = ?").get(pessoaId) as { restrito: number } | undefined;
  if (!p) throw new HttpError(404, "Cadastro não encontrado.");
  if (p.restrito && ctx.user.papel === "porteiro")
    throw new HttpError(403, "Pessoa com restrição: chame o supervisor para liberar.");
}

/** Entrada direta (liberada pela segurança, secretaria ou por telefone). */
export function registrarEntrada(ctx: Ctx, pessoaId: number, unidade: string, anfitriao: string, autorizadoPor: string) {
  if (!unidade.trim()) throw new HttpError(400, "Informe o motivo ou o evento.");
  if (!autorizadoPor.trim()) throw new HttpError(400, "Informe quem autorizou (ex.: secretaria por telefone).");
  assertNotRestrito(pessoaId, ctx);
  const aberta = db().prepare("SELECT id FROM visitas WHERE pessoa_id = ? AND status = 'dentro'").get(pessoaId);
  if (aberta) throw new HttpError(409, "Esta pessoa já está registrada como dentro.");
  const t = now();
  const r = db()
    .prepare(
      `INSERT INTO visitas (pessoa_id, unidade, anfitriao, status, autorizado_por, criado_por, criado_em, entrada_em)
       VALUES (?, ?, ?, 'dentro', ?, ?, ?, ?)`,
    )
    .run(pessoaId, unidade.trim(), anfitriao.trim() || null, autorizadoPor.trim(), ctx.user.id, t, t);
  db().prepare("UPDATE pessoas SET ultimo_acesso = ? WHERE id = ?").run(t, pessoaId);
  audit(ctx, "entrada", { pessoaId, detalhe: `${unidade.trim()} — autorizado por ${autorizadoPor.trim()}` });
  return Number(r.lastInsertRowid);
}

/** Cria um pedido de confirmação e devolve o link para enviar a quem convidou. */
export function pedirAutorizacao(ctx: Ctx, pessoaId: number, unidade: string, anfitriao: string) {
  if (!unidade.trim()) throw new HttpError(400, "Informe o motivo ou o evento.");
  assertNotRestrito(pessoaId, ctx);
  const token = randomToken(18);
  const t = now();
  const r = db()
    .prepare(
      `INSERT INTO visitas (pessoa_id, unidade, anfitriao, status, token_hash, token_expira, criado_por, criado_em)
       VALUES (?, ?, ?, 'aguardando', ?, ?, ?, ?)`,
    )
    .run(pessoaId, unidade.trim(), anfitriao.trim() || null, sha256(token), t + TOKEN_TTL, ctx.user.id, t);
  audit(ctx, "autorizacao_pedida", { pessoaId, detalhe: unidade.trim() });
  return { id: Number(r.lastInsertRowid), token };
}

export function liberarAutorizada(ctx: Ctx, visitaId: number) {
  const v = getVisita(visitaId);
  if (v.status !== "autorizada") throw new HttpError(409, "Esta visita não está autorizada.");
  assertNotRestrito(v.pessoa_id, ctx);
  const t = now();
  db().prepare("UPDATE visitas SET status = 'dentro', entrada_em = ? WHERE id = ?").run(t, visitaId);
  db().prepare("UPDATE pessoas SET ultimo_acesso = ? WHERE id = ?").run(t, v.pessoa_id);
  audit(ctx, "entrada", { pessoaId: v.pessoa_id, detalhe: `${v.unidade} — confirmado por ${v.autorizado_por ?? "link"}` });
}

export function registrarSaida(ctx: Ctx, visitaId: number) {
  const v = getVisita(visitaId);
  if (v.status !== "dentro") throw new HttpError(409, "Esta pessoa não está registrada como dentro.");
  const t = now();
  db().prepare("UPDATE visitas SET status = 'saiu', saida_em = ? WHERE id = ?").run(t, visitaId);
  db().prepare("UPDATE pessoas SET ultimo_acesso = ? WHERE id = ?").run(t, v.pessoa_id);
  audit(ctx, "saida", { pessoaId: v.pessoa_id, detalhe: v.unidade });
}

export function cancelarVisita(ctx: Ctx, visitaId: number) {
  const v = getVisita(visitaId);
  if (!["aguardando", "autorizada", "negada"].includes(v.status)) throw new HttpError(409, "Não é possível cancelar.");
  db().prepare("UPDATE visitas SET status = 'expirada', token_hash = NULL WHERE id = ?").run(visitaId);
  audit(ctx, "autorizacao_resposta", { pessoaId: v.pessoa_id, detalhe: "Pedido cancelado pela portaria" });
}

// ---- Página pública de quem convidou (sem login, só com o link) ----
export function visitaPorToken(token: string) {
  const v = db()
    .prepare(
      `SELECT v.id, v.status, v.unidade, v.anfitriao, v.token_expira, v.criado_em, p.nome, p.tipo, p.empresa, (p.foto_enc IS NOT NULL) AS tem_foto
       FROM visitas v JOIN pessoas p ON p.id = v.pessoa_id WHERE v.token_hash = ?`,
    )
    .get(sha256(token)) as
    | {
        id: number;
        status: Visita["status"];
        unidade: string;
        anfitriao: string | null;
        token_expira: number;
        criado_em: number;
        nome: string;
        tipo: string;
        empresa: string | null;
        tem_foto: number;
      }
    | undefined;
  if (!v) return null;
  const expirada = v.status === "aguardando" && v.token_expira < now();
  // Quem convidou vê só o primeiro nome e a foto: o suficiente para reconhecer o visitante.
  return {
    id: v.id,
    status: expirada ? ("expirada" as const) : v.status,
    unidade: v.unidade,
    anfitriao: v.anfitriao,
    primeiroNome: v.nome.split(" ")[0],
    sobrenomeInicial: v.nome.split(" ").length > 1 ? v.nome.split(" ").slice(-1)[0][0] + "." : "",
    tipo: v.tipo,
    empresa: v.empresa,
    temFoto: !!v.tem_foto,
    criadoEm: v.criado_em,
  };
}

export function responderPorToken(token: string, autorizar: boolean, nomeAnfitriao: string, ip: string) {
  const v = db().prepare("SELECT id, pessoa_id, status, token_expira FROM visitas WHERE token_hash = ?").get(sha256(token)) as
    | { id: number; pessoa_id: number; status: string; token_expira: number }
    | undefined;
  if (!v) throw new HttpError(404, "Link inválido.");
  if (v.status !== "aguardando" || v.token_expira < now()) throw new HttpError(409, "Este pedido já foi respondido ou expirou.");
  const quem = nomeAnfitriao.trim().slice(0, 60) || "anfitrião (link)";
  db()
    .prepare("UPDATE visitas SET status = ?, autorizado_por = ?, resposta_em = ? WHERE id = ?")
    .run(autorizar ? "autorizada" : "negada", quem, now(), v.id);
  audit({ user: { id: 0, nome: `Anfitrião: ${quem}`, login: "", papel: "porteiro" }, deviceId: null, ip }, "autorizacao_resposta", {
    pessoaId: v.pessoa_id,
    detalhe: autorizar ? "Confirmou a entrada" : "Não confirmou a entrada",
  });
}

export function fotoPorToken(token: string): number | null {
  const v = db().prepare("SELECT pessoa_id, status, token_expira FROM visitas WHERE token_hash = ?").get(sha256(token)) as
    | { pessoa_id: number; status: string; token_expira: number }
    | undefined;
  if (!v || v.token_expira < now()) return null;
  return v.pessoa_id;
}
