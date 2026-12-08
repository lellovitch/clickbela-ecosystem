import "server-only";
import { NextResponse } from "next/server";
import { HttpError } from "./auth";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers || {}) } });
}

export function fail(status: number, erro: string) {
  return NextResponse.json({ erro }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Envolve um handler de rota: converte HttpError em JSON { erro } com o status certo. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      console.error(e);
      return fail(500, "Erro inesperado. Tente novamente.");
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Requisição inválida.");
  }
}

export const idParam = async (params: Promise<{ id: string }>) => {
  const n = Number((await params).id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Identificador inválido.");
  return n;
};
