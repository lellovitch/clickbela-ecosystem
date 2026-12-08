import "server-only";
import { db, getConfigNum, now } from "./db";
import type { Ctx } from "./auth";

export const ACOES: Record<string, string> = {
  login: "Entrou no sistema",
  login_falhou: "Tentativa de login falhou",
  login_dispositivo: "Login bloqueado: dispositivo não aprovado",
  logout: "Saiu do sistema",
  busca: "Busca por texto",
  busca_facial: "Busca facial",
  prova_vida_falhou: "Prova de vida falhou",
  ver_pessoa: "Abriu cadastro",
  ver_dados_completos: "Revelou dados completos",
  cadastro: "Novo cadastro",
  edicao: "Editou cadastro",
  face_adicionada: "Adicionou foto facial",
  restricao: "Alterou restrição",
  exclusao: "Excluiu cadastro",
  entrada: "Registrou entrada",
  saida: "Registrou saída",
  autorizacao_pedida: "Pediu confirmação a quem convidou",
  autorizacao_resposta: "Anfitrião respondeu a confirmação",
  limite_excedido: "Excedeu o limite de consultas",
  usuario: "Gerenciou usuário",
  dispositivo: "Gerenciou dispositivo",
  config: "Alterou configurações",
  limpeza: "Limpeza automática (LGPD)",
};

export function audit(
  ctx: Pick<Ctx, "user" | "deviceId" | "ip"> | null,
  acao: keyof typeof ACOES | string,
  opts: { pessoaId?: number | null; detalhe?: string; alerta?: boolean } = {},
) {
  db()
    .prepare(
      `INSERT INTO auditoria (em, usuario_id, usuario_nome, acao, pessoa_id, detalhe, ip, dispositivo_id, alerta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      now(),
      ctx?.user.id ?? null,
      ctx?.user.nome ?? null,
      acao,
      opts.pessoaId ?? null,
      opts.detalhe ?? null,
      ctx?.ip ?? null,
      ctx?.deviceId ?? null,
      opts.alerta ? 1 : 0,
    );
}

// ---- Limite de consultas (contra cópia em massa) ----
type G = typeof globalThis & { __portariaRate?: Map<string, number[]> };
function buckets() {
  const g = globalThis as G;
  g.__portariaRate ??= new Map();
  return g.__portariaRate;
}

/**
 * Registra uma consulta. Retorna false quando o usuário passou do limite por minuto.
 * Busca facial e por texto contam juntas.
 */
export function consumeQuota(ctx: Ctx, kind: "consulta" | "foto" = "consulta"): boolean {
  const limit = kind === "foto" ? 120 : getConfigNum("limite_buscas_min");
  const key = `${ctx.user.id}:${kind}`;
  const t = now();
  const arr = (buckets().get(key) ?? []).filter((x) => t - x < 60_000);
  if (arr.length >= limit) {
    buckets().set(key, arr);
    // registra só o primeiro estouro de cada janela, para não inundar o log
    if (arr.length === limit) {
      arr.push(t);
      audit(ctx, "limite_excedido", { detalhe: `${limit} ${kind}s por minuto`, alerta: true });
    }
    return false;
  }
  arr.push(t);
  buckets().set(key, arr);
  return true;
}
