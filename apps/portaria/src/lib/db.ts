import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export const DATA_DIR = process.env.PORTARIA_DATA_DIR || join(process.cwd(), "data");

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('porteiro','supervisor','gestor')),
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS dispositivos (
  id TEXT PRIMARY KEY,
  nome TEXT,
  aprovado INTEGER NOT NULL DEFAULT 0,
  user_agent TEXT,
  criado_em INTEGER NOT NULL,
  ultimo_uso INTEGER
);

CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  dispositivo_id TEXT,
  ip TEXT,
  criado_em INTEGER NOT NULL,
  ultimo_uso INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pessoas (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  nome_busca TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('membro','visitante','convidado','prestador','funcionario')),
  unidade TEXT,
  empresa TEXT,
  cpf_enc TEXT,
  cpf_hash TEXT,
  rg_enc TEXT,
  tel_enc TEXT,
  tel_hash TEXT,
  placa TEXT,
  foto_enc BLOB,
  doc_distancia REAL,
  consentimento_em INTEGER,
  restrito INTEGER NOT NULL DEFAULT 0,
  restrito_motivo TEXT,
  obs TEXT,
  criado_por INTEGER,
  criado_em INTEGER NOT NULL,
  atualizado_em INTEGER NOT NULL,
  ultimo_acesso INTEGER
);
CREATE INDEX IF NOT EXISTS idx_pessoas_nome ON pessoas(nome_busca);
CREATE INDEX IF NOT EXISTS idx_pessoas_cpf ON pessoas(cpf_hash);
CREATE INDEX IF NOT EXISTS idx_pessoas_tel ON pessoas(tel_hash);
CREATE INDEX IF NOT EXISTS idx_pessoas_placa ON pessoas(placa);

CREATE TABLE IF NOT EXISTS faces (
  id INTEGER PRIMARY KEY,
  pessoa_id INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
  descritor_enc TEXT NOT NULL,
  criado_em INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS visitas (
  id INTEGER PRIMARY KEY,
  pessoa_id INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
  unidade TEXT NOT NULL,
  anfitriao TEXT,
  status TEXT NOT NULL CHECK (status IN ('aguardando','autorizada','negada','dentro','saiu','expirada')),
  token_hash TEXT,
  token_expira INTEGER,
  autorizado_por TEXT,
  criado_por INTEGER,
  criado_em INTEGER NOT NULL,
  resposta_em INTEGER,
  entrada_em INTEGER,
  saida_em INTEGER
);
CREATE INDEX IF NOT EXISTS idx_visitas_status ON visitas(status);
CREATE INDEX IF NOT EXISTS idx_visitas_token ON visitas(token_hash);

CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY,
  em INTEGER NOT NULL,
  usuario_id INTEGER,
  usuario_nome TEXT,
  acao TEXT NOT NULL,
  pessoa_id INTEGER,
  detalhe TEXT,
  ip TEXT,
  dispositivo_id TEXT,
  alerta INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_auditoria_em ON auditoria(em);

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`;

type G = typeof globalThis & { __portariaDb?: DatabaseSync };

export function db(): DatabaseSync {
  const g = globalThis as G;
  if (!g.__portariaDb) {
    mkdirSync(DATA_DIR, { recursive: true });
    const d = new DatabaseSync(join(DATA_DIR, "portaria.db"));
    d.exec(SCHEMA);
    g.__portariaDb = d;
  }
  return g.__portariaDb;
}

/** O node:sqlite devolve objetos sem protótipo; o React só serializa objetos comuns. */
export function plain<T>(rows: unknown[]): T[] {
  return rows.map((r) => ({ ...(r as object) })) as T[];
}

export function now(): number {
  return Date.now();
}

export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

// ---- Configurações ----
export const DEFAULT_CONFIG = {
  nome_local: "Sinagoga",
  retencao_dias: "180",
  exigir_dispositivo: "0",
  prova_de_vida: "1",
  limite_buscas_min: "30",
  inatividade_min: "30",
  limiar_facial: "0.5",
  ultima_limpeza: "0",
} as const;
export type ConfigKey = keyof typeof DEFAULT_CONFIG;

export function getConfig(k: ConfigKey): string {
  const row = db().prepare("SELECT valor FROM config WHERE chave = ?").get(k) as { valor: string } | undefined;
  return row?.valor ?? DEFAULT_CONFIG[k];
}
export function getConfigNum(k: ConfigKey): number {
  const n = Number(getConfig(k));
  return Number.isFinite(n) ? n : Number(DEFAULT_CONFIG[k]);
}
export function setConfig(k: ConfigKey, v: string) {
  db()
    .prepare("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
    .run(k, v);
}
