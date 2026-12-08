import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "./db";

type Keys = { enc: Buffer; mac: Buffer };
type G = typeof globalThis & { __portariaKeys?: Keys };

function master(): Buffer {
  const env = process.env.PORTARIA_SECRET;
  if (env && env.length >= 32) return Buffer.from(env, "utf8");
  // Piloto: gera e guarda uma chave local. Em produção defina PORTARIA_SECRET.
  mkdirSync(DATA_DIR, { recursive: true });
  const f = join(DATA_DIR, ".chave-mestra");
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString("hex"), { mode: 0o600 });
  return Buffer.from(readFileSync(f, "utf8").trim(), "utf8");
}

function keys(): Keys {
  const g = globalThis as G;
  if (!g.__portariaKeys) {
    const m = master();
    g.__portariaKeys = {
      enc: Buffer.from(hkdfSync("sha256", m, "portaria", "cifra-dados", 32)),
      mac: Buffer.from(hkdfSync("sha256", m, "portaria", "indice-busca", 32)),
    };
  }
  return g.__portariaKeys;
}

/** Cifra AES-256-GCM. Saída: iv(12) | tag(16) | dados */
export function encryptBuf(data: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keys().enc, iv);
  const out = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), out]);
}

export function decryptBuf(blob: Buffer | Uint8Array): Buffer {
  const b = Buffer.from(blob);
  const d = createDecipheriv("aes-256-gcm", keys().enc, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

export function encryptText(s: string | null | undefined): string | null {
  if (!s) return null;
  return encryptBuf(Buffer.from(s, "utf8")).toString("base64");
}

export function decryptText(s: string | null | undefined): string | null {
  if (!s) return null;
  try {
    return decryptBuf(Buffer.from(s, "base64")).toString("utf8");
  } catch {
    return null;
  }
}

/** Índice determinístico para busca exata (CPF, telefone) sem guardar o valor em claro. */
export function blindIndex(s: string | null | undefined): string | null {
  if (!s) return null;
  return createHmac("sha256", keys().mac).update(s).digest("hex");
}

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

const SCRYPT = { N: 16384, r: 8, p: 1 };

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 64, SCRYPT);
  return ["scrypt", salt.toString("base64"), h.toString("base64")].join(":");
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split(":");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const h = scryptSync(pw, Buffer.from(salt, "base64"), expected.length, SCRYPT);
  return timingSafeEqual(h, expected);
}
