import { body, ok, route } from "@/lib/api";
import { apiCtx, HttpError } from "@/lib/auth";
import {
  cancelarVisita,
  liberarAutorizada,
  pedirAutorizacao,
  registrarEntrada,
  registrarSaida,
  visitasAbertas,
} from "@/lib/visitas";

export const GET = route(async () => {
  await apiCtx();
  return ok({ visitas: visitasAbertas() });
});

type Body = {
  acao?: "entrada" | "pedir" | "liberar" | "saida" | "cancelar";
  pessoaId?: number;
  visitaId?: number;
  unidade?: string;
  anfitriao?: string;
  autorizadoPor?: string;
};

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx();
  const b = await body<Body>(req);
  switch (b.acao) {
    case "entrada":
      return ok({ id: registrarEntrada(ctx, Number(b.pessoaId), b.unidade || "", b.anfitriao || "", b.autorizadoPor || "") });
    case "pedir": {
      const { id, token } = pedirAutorizacao(ctx, Number(b.pessoaId), b.unidade || "", b.anfitriao || "");
      const origin = req.headers.get("origin") || new URL(req.url).origin;
      return ok({ id, link: `${origin}/autorizar/${token}` });
    }
    case "liberar":
      liberarAutorizada(ctx, Number(b.visitaId));
      return ok({ ok: true });
    case "saida":
      registrarSaida(ctx, Number(b.visitaId));
      return ok({ ok: true });
    case "cancelar":
      cancelarVisita(ctx, Number(b.visitaId));
      return ok({ ok: true });
    default:
      throw new HttpError(400, "Ação inválida.");
  }
});
