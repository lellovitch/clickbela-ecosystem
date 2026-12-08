import { fail, route } from "@/lib/api";
import { getFoto } from "@/lib/pessoas";
import { fotoPorToken } from "@/lib/visitas";

export const GET = route(async (_req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  const pessoaId = fotoPorToken(token);
  const foto = pessoaId ? getFoto(pessoaId) : null;
  if (!foto) return fail(404, "Sem foto.");
  return new Response(new Uint8Array(foto), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store, private" },
  });
});
