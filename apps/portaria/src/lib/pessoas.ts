import "server-only";
import { db, getConfig, getConfigNum, now, setConfig, tx } from "./db";
import { blindIndex, decryptBuf, decryptText, encryptBuf, encryptText } from "./crypto";
import {
  faceDistance,
  formatCpf,
  formatPhone,
  isValidCpf,
  maskCpf,
  maskDoc,
  maskPhone,
  normalizeName,
  normalizePlate,
  onlyDigits,
  TIPOS,
  type Papel,
  type Tipo,
} from "./format";
import { audit } from "./audit";
import { HttpError, type Ctx } from "./auth";

type Row = {
  id: number;
  nome: string;
  tipo: Tipo;
  unidade: string | null;
  empresa: string | null;
  cpf_enc: string | null;
  rg_enc: string | null;
  tel_enc: string | null;
  placa: string | null;
  tem_foto: number;
  doc_distancia: number | null;
  consentimento_em: number | null;
  restrito: number;
  restrito_motivo: string | null;
  obs: string | null;
  criado_em: number;
  atualizado_em: number;
  ultimo_acesso: number | null;
  dentro: number;
  faces: number;
};

const SELECT = `
  SELECT p.id, p.nome, p.tipo, p.unidade, p.empresa, p.cpf_enc, p.rg_enc, p.tel_enc, p.placa,
         (p.foto_enc IS NOT NULL) AS tem_foto, p.doc_distancia, p.consentimento_em,
         p.restrito, p.restrito_motivo, p.obs, p.criado_em, p.atualizado_em, p.ultimo_acesso,
         EXISTS (SELECT 1 FROM visitas v WHERE v.pessoa_id = p.id AND v.status = 'dentro') AS dentro,
         (SELECT COUNT(*) FROM faces f WHERE f.pessoa_id = p.id) AS faces
  FROM pessoas p`;

export type PessoaView = {
  id: number;
  nome: string;
  tipo: Tipo;
  tipoLabel: string;
  unidade: string | null;
  empresa: string | null;
  cpf: string;
  rg: string;
  telefone: string;
  placa: string | null;
  temFoto: boolean;
  docConfere: "sim" | "nao" | "sem" ;
  consentimentoEm: number | null;
  restrito: boolean;
  restritoMotivo: string | null;
  obs: string | null;
  criadoEm: number;
  ultimoAcesso: number | null;
  dentro: boolean;
  faces: number;
  mascarado: boolean;
};

export const DOC_LIMIAR = 0.55;

function toView(r: Row, revelar: boolean): PessoaView {
  const cpf = decryptText(r.cpf_enc);
  const rg = decryptText(r.rg_enc);
  const tel = decryptText(r.tel_enc);
  return {
    id: r.id,
    nome: r.nome,
    tipo: r.tipo,
    tipoLabel: TIPOS[r.tipo],
    unidade: r.unidade,
    empresa: r.empresa,
    cpf: revelar ? formatCpf(cpf) : maskCpf(cpf),
    rg: revelar ? (rg ?? "") : maskDoc(rg),
    telefone: revelar ? formatPhone(tel) : maskPhone(tel),
    placa: r.placa,
    temFoto: !!r.tem_foto,
    docConfere: r.doc_distancia == null ? "sem" : r.doc_distancia <= DOC_LIMIAR ? "sim" : "nao",
    consentimentoEm: r.consentimento_em,
    restrito: !!r.restrito,
    restritoMotivo: r.restrito_motivo,
    obs: r.obs,
    criadoEm: r.criado_em,
    ultimoAcesso: r.ultimo_acesso,
    dentro: !!r.dentro,
    faces: r.faces,
    mascarado: !revelar,
  };
}

export function getPessoa(id: number, revelar = false): PessoaView | null {
  const r = db().prepare(`${SELECT} WHERE p.id = ?`).get(id) as Row | undefined;
  return r ? toView(r, revelar) : null;
}

export function getPessoasByIds(ids: number[]): PessoaView[] {
  if (!ids.length) return [];
  const rows = db()
    .prepare(`${SELECT} WHERE p.id IN (${ids.map(() => "?").join(",")})`)
    .all(...ids) as Row[];
  const byId = new Map(rows.map((r) => [r.id, toView(r, false)]));
  return ids.map((i) => byId.get(i)).filter(Boolean) as PessoaView[];
}

const PLACA_RE = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;

/** Busca por nome, CPF, telefone ou placa. Nunca lista a base inteira. */
export function searchPessoas(q: string): PessoaView[] {
  const query = q.trim();
  const d = db();
  const ids = new Set<number>();
  const digits = onlyDigits(query);
  const onlyNumeric = digits.length > 0 && digits.length === query.replace(/[\s.\-()/]/g, "").length;

  if (onlyNumeric) {
    if (digits.length === 11 && isValidCpf(digits)) {
      for (const r of d.prepare("SELECT id FROM pessoas WHERE cpf_hash = ?").all(blindIndex(digits)) as { id: number }[])
        ids.add(r.id);
    }
    if (digits.length === 10 || digits.length === 11) {
      for (const r of d.prepare("SELECT id FROM pessoas WHERE tel_hash = ?").all(blindIndex(digits)) as { id: number }[])
        ids.add(r.id);
    }
  }
  const placa = normalizePlate(query);
  if (PLACA_RE.test(placa)) {
    for (const r of d.prepare("SELECT id FROM pessoas WHERE placa = ?").all(placa) as { id: number }[]) ids.add(r.id);
  }
  if (!onlyNumeric) {
    const tokens = normalizeName(query).split(" ").filter((t) => t.length >= 2);
    if (tokens.length && normalizeName(query).length >= 3) {
      const where = tokens.map(() => "(' ' || nome_busca) LIKE ?").join(" AND ");
      const params = tokens.map((t) => `% ${t}%`);
      const rows = d
        .prepare(`SELECT id FROM pessoas WHERE ${where} ORDER BY restrito DESC, COALESCE(ultimo_acesso, criado_em) DESC LIMIT 8`)
        .all(...params) as { id: number }[];
      for (const r of rows) ids.add(r.id);
    }
  }
  return getPessoasByIds([...ids].slice(0, 8));
}

// ---- Cadastro ----
export type PessoaInput = {
  nome: string;
  tipo: Tipo;
  unidade?: string;
  empresa?: string;
  cpf?: string;
  rg?: string;
  telefone?: string;
  placa?: string;
  obs?: string;
  fotoBase64?: string | null; // JPEG
  descritor?: number[] | null;
  docDistancia?: number | null;
  consentimento?: boolean;
};

function validate(input: PessoaInput, excludeId?: number): { cpf: string; tel: string; placa: string } {
  const nome = input.nome?.trim();
  if (!nome || nome.length < 3) throw new HttpError(400, "Informe o nome completo.");
  if (!(input.tipo in TIPOS)) throw new HttpError(400, "Tipo de cadastro inválido.");
  const cpf = onlyDigits(input.cpf);
  if (cpf && !isValidCpf(cpf)) throw new HttpError(400, "CPF inválido. Confira os números.");
  const tel = onlyDigits(input.telefone);
  if (tel && (tel.length < 10 || tel.length > 11)) throw new HttpError(400, "Telefone deve ter DDD + número.");
  const placa = normalizePlate(input.placa);
  if (placa && !PLACA_RE.test(placa)) throw new HttpError(400, "Placa inválida (ex.: ABC1D23 ou ABC1234).");
  if (input.tipo === "morador" && !input.unidade?.trim())
    throw new HttpError(400, "Informe a unidade do morador.");
  if (cpf) {
    const dup = db().prepare("SELECT id, nome FROM pessoas WHERE cpf_hash = ? AND id != ?").get(blindIndex(cpf), excludeId ?? -1) as
      | { id: number; nome: string }
      | undefined;
    if (dup) throw new HttpError(409, `Este CPF já está cadastrado (cadastro nº ${dup.id}).`);
  }
  if (input.descritor && (!Array.isArray(input.descritor) || input.descritor.length !== 128))
    throw new HttpError(400, "Leitura facial inválida. Capture o rosto novamente.");
  if (input.descritor && !input.consentimento)
    throw new HttpError(400, "Para guardar a biometria facial é preciso registrar o consentimento da pessoa.");
  return { cpf, tel, placa };
}

function fotoBlob(b64?: string | null): Buffer | null {
  if (!b64) return null;
  const raw = Buffer.from(b64.replace(/^data:image\/\w+;base64,/, ""), "base64");
  if (raw.length > 600_000) throw new HttpError(400, "Foto muito grande.");
  if (raw[0] !== 0xff || raw[1] !== 0xd8) throw new HttpError(400, "Formato de foto inválido.");
  return encryptBuf(raw);
}

export function createPessoa(ctx: Ctx, input: PessoaInput): number {
  const { cpf, tel, placa } = validate(input);
  const t = now();
  const id = tx(() => {
    const r = db()
      .prepare(
        `INSERT INTO pessoas (nome, nome_busca, tipo, unidade, empresa, cpf_enc, cpf_hash, rg_enc, tel_enc, tel_hash, placa,
           foto_enc, doc_distancia, consentimento_em, obs, criado_por, criado_em, atualizado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.nome.trim(),
        normalizeName(input.nome),
        input.tipo,
        input.unidade?.trim() || null,
        input.empresa?.trim() || null,
        encryptText(cpf),
        blindIndex(cpf),
        encryptText(input.rg?.trim()),
        encryptText(tel),
        blindIndex(tel),
        placa || null,
        fotoBlob(input.fotoBase64),
        input.docDistancia ?? null,
        input.consentimento ? t : null,
        input.obs?.trim() || null,
        ctx.user.id,
        t,
        t,
      );
    const id = Number(r.lastInsertRowid);
    if (input.descritor) addFaceRow(id, input.descritor);
    return id;
  });
  invalidateFaces();
  audit(ctx, "cadastro", { pessoaId: id, detalhe: `${TIPOS[input.tipo]}${input.descritor ? " com biometria" : ""}` });
  return id;
}

export function updatePessoa(ctx: Ctx, id: number, input: PessoaInput) {
  if (!getPessoa(id)) throw new HttpError(404, "Cadastro não encontrado.");
  const { cpf, tel, placa } = validate({ ...input, descritor: null }, id);
  const sets: string[] = [
    "nome = ?",
    "nome_busca = ?",
    "tipo = ?",
    "unidade = ?",
    "empresa = ?",
    "placa = ?",
    "obs = ?",
    "atualizado_em = ?",
  ];
  const vals: (string | number | null | Buffer)[] = [
    input.nome.trim(),
    normalizeName(input.nome),
    input.tipo,
    input.unidade?.trim() || null,
    input.empresa?.trim() || null,
    placa || null,
    input.obs?.trim() || null,
    now(),
  ];
  // Campos sensíveis só são trocados se vierem preenchidos (a tela mostra mascarado).
  if (cpf) sets.push("cpf_enc = ?", "cpf_hash = ?"), vals.push(encryptText(cpf), blindIndex(cpf));
  if (tel) sets.push("tel_enc = ?", "tel_hash = ?"), vals.push(encryptText(tel), blindIndex(tel));
  if (input.rg?.trim()) sets.push("rg_enc = ?"), vals.push(encryptText(input.rg.trim()));
  if (input.fotoBase64) sets.push("foto_enc = ?"), vals.push(fotoBlob(input.fotoBase64));
  db()
    .prepare(`UPDATE pessoas SET ${sets.join(", ")} WHERE id = ?`)
    .run(...vals, id);
  audit(ctx, "edicao", { pessoaId: id });
}

export function setRestrito(ctx: Ctx, id: number, restrito: boolean, motivo: string) {
  if (restrito && motivo.trim().length < 5) throw new HttpError(400, "Descreva o motivo da restrição.");
  db()
    .prepare("UPDATE pessoas SET restrito = ?, restrito_motivo = ?, atualizado_em = ? WHERE id = ?")
    .run(restrito ? 1 : 0, restrito ? motivo.trim() : null, now(), id);
  audit(ctx, "restricao", { pessoaId: id, detalhe: restrito ? `Restrito: ${motivo.trim()}` : "Restrição removida", alerta: restrito });
}

export function deletePessoa(ctx: Ctx | null, id: number, motivo: string) {
  const p = db().prepare("SELECT nome FROM pessoas WHERE id = ?").get(id) as { nome: string } | undefined;
  if (!p) return;
  db().prepare("DELETE FROM pessoas WHERE id = ?").run(id);
  // O log mantém só a referência numérica: o nome não fica guardado após a exclusão.
  invalidateFaces();
  audit(ctx, "exclusao", { pessoaId: id, detalhe: motivo });
}

export function getFoto(id: number): Buffer | null {
  const r = db().prepare("SELECT foto_enc FROM pessoas WHERE id = ?").get(id) as { foto_enc: Uint8Array | null } | undefined;
  if (!r?.foto_enc) return null;
  return decryptBuf(r.foto_enc);
}

// ---- Biometria facial (somente contra a base do próprio local) ----
function addFaceRow(pessoaId: number, descritor: number[]) {
  const buf = Buffer.from(new Float32Array(descritor).buffer);
  db()
    .prepare("INSERT INTO faces (pessoa_id, descritor_enc, criado_em) VALUES (?, ?, ?)")
    .run(pessoaId, encryptBuf(buf).toString("base64"), now());
  // guarda no máximo 5 leituras por pessoa (as mais recentes)
  db()
    .prepare(
      "DELETE FROM faces WHERE pessoa_id = ? AND id NOT IN (SELECT id FROM faces WHERE pessoa_id = ? ORDER BY id DESC LIMIT 5)",
    )
    .run(pessoaId, pessoaId);
}

export function addFace(ctx: Ctx, pessoaId: number, descritor: number[], consentimento: boolean) {
  if (!Array.isArray(descritor) || descritor.length !== 128) throw new HttpError(400, "Leitura facial inválida.");
  const p = db().prepare("SELECT consentimento_em FROM pessoas WHERE id = ?").get(pessoaId) as
    | { consentimento_em: number | null }
    | undefined;
  if (!p) throw new HttpError(404, "Cadastro não encontrado.");
  if (!p.consentimento_em && !consentimento)
    throw new HttpError(400, "Registre o consentimento da pessoa antes de guardar a biometria.");
  if (!p.consentimento_em) db().prepare("UPDATE pessoas SET consentimento_em = ? WHERE id = ?").run(now(), pessoaId);
  addFaceRow(pessoaId, descritor);
  invalidateFaces();
  audit(ctx, "face_adicionada", { pessoaId });
}

type FaceCache = { pessoaId: number; d: Float32Array }[];
type G = typeof globalThis & { __portariaFaces?: FaceCache | null };

function invalidateFaces() {
  (globalThis as G).__portariaFaces = null;
}

function loadFaces(): FaceCache {
  const g = globalThis as G;
  if (!g.__portariaFaces) {
    const rows = db().prepare("SELECT pessoa_id, descritor_enc FROM faces").all() as { pessoa_id: number; descritor_enc: string }[];
    g.__portariaFaces = rows.map((r) => {
      const b = decryptBuf(Buffer.from(r.descritor_enc, "base64"));
      return { pessoaId: r.pessoa_id, d: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4) };
    });
  }
  return g.__portariaFaces;
}

export type FaceMatch = { pessoa: PessoaView; distancia: number; confianca: "alta" | "media" };

export function matchFace(descritor: number[]): FaceMatch[] {
  if (!Array.isArray(descritor) || descritor.length !== 128) throw new HttpError(400, "Leitura facial inválida.");
  const limiar = getConfigNum("limiar_facial");
  const best = new Map<number, number>();
  for (const f of loadFaces()) {
    const dist = faceDistance(descritor, f.d);
    const prev = best.get(f.pessoaId);
    if (prev === undefined || dist < prev) best.set(f.pessoaId, dist);
  }
  const ranked = [...best.entries()].filter(([, d]) => d <= limiar + 0.08).sort((a, b) => a[1] - b[1]).slice(0, 3);
  const pessoas = getPessoasByIds(ranked.map(([id]) => id));
  return ranked.map(([, d], i) => ({
    pessoa: pessoas[i],
    distancia: Math.round(d * 1000) / 1000,
    confianca: d <= limiar ? "alta" : "media",
  }));
}

// ---- Manutenção / LGPD ----
export function housekeeping(force = false) {
  const t = now();
  const last = Number(getConfig("ultima_limpeza"));
  if (!force && t - last < 6 * 60 * 60 * 1000) return null;
  setConfig("ultima_limpeza", String(t));
  const d = db();
  d.prepare("UPDATE visitas SET status = 'expirada' WHERE status = 'aguardando' AND token_expira < ?").run(t);
  const limite = t - getConfigNum("retencao_dias") * 24 * 60 * 60 * 1000;
  const velhos = d
    .prepare(
      `SELECT id FROM pessoas WHERE tipo IN ('visitante','prestador') AND restrito = 0
       AND COALESCE(ultimo_acesso, criado_em) < ?
       AND NOT EXISTS (SELECT 1 FROM visitas v WHERE v.pessoa_id = pessoas.id AND v.status IN ('dentro','aguardando','autorizada'))`,
    )
    .all(limite) as { id: number }[];
  for (const v of velhos) d.prepare("DELETE FROM pessoas WHERE id = ?").run(v.id);
  // registros de auditoria ficam 1 ano
  d.prepare("DELETE FROM auditoria WHERE em < ?").run(t - 365 * 24 * 60 * 60 * 1000);
  if (velhos.length) {
    invalidateFaces();
    audit(null, "limpeza", { detalhe: `${velhos.length} cadastro(s) sem acesso há mais de ${getConfig("retencao_dias")} dias excluído(s)` });
  }
  return velhos.length;
}

export function canReveal(papel: Papel) {
  return papel === "supervisor" || papel === "gestor";
}
