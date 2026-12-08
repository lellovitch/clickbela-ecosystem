import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, getConfig, getConfigNum, now } from "./db";
import { hashPassword, randomToken, sha256, verifyPassword } from "./crypto";
import type { Papel } from "./format";

export const SESSION_COOKIE = "portaria_sessao";
export const DEVICE_COOKIE = "portaria_dispositivo";
const SESSION_MAX_MS = 12 * 60 * 60 * 1000; // sessão dura no máximo 12h

const RANK: Record<Papel, number> = { porteiro: 1, supervisor: 2, gestor: 3 };
export const canAtLeast = (p: Papel, min: Papel) => RANK[p] >= RANK[min];

export type Usuario = { id: number; nome: string; login: string; papel: Papel };
export type Ctx = { user: Usuario; deviceId: string | null; ip: string };

export async function requestMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  const ua = h.get("user-agent") || "";
  const c = await cookies();
  const deviceId = c.get(DEVICE_COOKIE)?.value || null;
  return { ip, ua, deviceId };
}

export function hasUsers(): boolean {
  return !!db().prepare("SELECT 1 FROM usuarios LIMIT 1").get();
}

export function registerDevice(deviceId: string, ua: string) {
  const d = db();
  const row = d.prepare("SELECT id FROM dispositivos WHERE id = ?").get(deviceId);
  if (row) d.prepare("UPDATE dispositivos SET ultimo_uso = ?, user_agent = ? WHERE id = ?").run(now(), ua, deviceId);
  else
    d.prepare("INSERT INTO dispositivos (id, nome, aprovado, user_agent, criado_em, ultimo_uso) VALUES (?, ?, 0, ?, ?, ?)").run(
      deviceId,
      null,
      ua,
      now(),
      now(),
    );
}

export function deviceApproved(deviceId: string | null): boolean {
  if (!deviceId) return false;
  const r = db().prepare("SELECT aprovado FROM dispositivos WHERE id = ?").get(deviceId) as { aprovado: number } | undefined;
  return r?.aprovado === 1;
}

export async function getCtx(): Promise<Ctx | null> {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const d = db();
  const row = d
    .prepare(
      `SELECT s.token_hash, s.criado_em, s.ultimo_uso, s.dispositivo_id, u.id, u.nome, u.login, u.papel, u.ativo
       FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as
    | {
        token_hash: string;
        criado_em: number;
        ultimo_uso: number;
        dispositivo_id: string | null;
        id: number;
        nome: string;
        login: string;
        papel: Papel;
        ativo: number;
      }
    | undefined;
  if (!row) return null;
  const t = now();
  const idleMs = getConfigNum("inatividade_min") * 60 * 1000;
  const meta = await requestMeta();
  const expired = t - row.criado_em > SESSION_MAX_MS || t - row.ultimo_uso > idleMs || !row.ativo;
  const deviceChanged = row.dispositivo_id !== meta.deviceId;
  const deviceBlocked =
    getConfig("exigir_dispositivo") === "1" && row.papel !== "gestor" && !deviceApproved(meta.deviceId);
  if (expired || deviceChanged || deviceBlocked) {
    d.prepare("DELETE FROM sessoes WHERE token_hash = ?").run(row.token_hash);
    return null;
  }
  d.prepare("UPDATE sessoes SET ultimo_uso = ? WHERE token_hash = ?").run(t, row.token_hash);
  return {
    user: { id: row.id, nome: row.nome, login: row.login, papel: row.papel },
    deviceId: meta.deviceId,
    ip: meta.ip,
  };
}

/** Para páginas: redireciona ao login se não houver sessão válida ou papel suficiente. */
export async function requireCtx(min: Papel = "porteiro"): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect(hasUsers() ? "/login" : "/configurar");
  if (!canAtLeast(ctx.user.papel, min)) redirect("/?negado=1");
  return ctx;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Para rotas de API e server actions: lança HttpError. */
export async function apiCtx(min: Papel = "porteiro"): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new HttpError(401, "Sessão expirada. Entre novamente.");
  if (!canAtLeast(ctx.user.papel, min)) throw new HttpError(403, "Seu perfil não tem acesso a esta função.");
  return ctx;
}

export async function createSession(userId: number, deviceId: string | null, ip: string) {
  const token = randomToken();
  const t = now();
  db()
    .prepare("INSERT INTO sessoes (token_hash, usuario_id, dispositivo_id, ip, criado_em, ultimo_uso) VALUES (?, ?, ?, ?, ?, ?)")
    .run(sha256(token), userId, deviceId, ip, t, t);
  const c = await cookies();
  c.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && process.env.PORTARIA_HTTP !== "1",
    path: "/",
    maxAge: SESSION_MAX_MS / 1000,
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessoes WHERE token_hash = ?").run(sha256(token));
  c.delete(SESSION_COOKIE);
}

export function checkLogin(login: string, senha: string): Usuario | null {
  const row = db()
    .prepare("SELECT id, nome, login, papel, senha_hash, ativo FROM usuarios WHERE login = ?")
    .get(login.trim().toLowerCase()) as (Usuario & { senha_hash: string; ativo: number }) | undefined;
  if (!row) {
    // mantém o tempo de resposta parecido para não revelar quais logins existem
    verifyPassword(senha, hashPassword("x"));
    return null;
  }
  if (!row.ativo || !verifyPassword(senha, row.senha_hash)) return null;
  return { id: row.id, nome: row.nome, login: row.login, papel: row.papel };
}

export function createUser(nome: string, login: string, senha: string, papel: Papel): number {
  const r = db()
    .prepare("INSERT INTO usuarios (nome, login, senha_hash, papel, ativo, criado_em) VALUES (?, ?, ?, ?, 1, ?)")
    .run(nome.trim(), login.trim().toLowerCase(), hashPassword(senha), papel, now());
  return Number(r.lastInsertRowid);
}

export function passwordProblem(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) return "Use letras e números na senha.";
  return null;
}
