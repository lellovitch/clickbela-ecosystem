import { body, ok, route } from "@/lib/api";
import { requestMeta } from "@/lib/auth";
import { responderPorToken } from "@/lib/visitas";

export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  const { autorizar, nome } = await body<{ autorizar?: boolean; nome?: string }>(req);
  const meta = await requestMeta();
  responderPorToken(token, !!autorizar, nome || "", meta.ip);
  return ok({ ok: true });
});
