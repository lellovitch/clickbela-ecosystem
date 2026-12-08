import { ok, route } from "@/lib/api";
import { destroySession, getCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const POST = route(async () => {
  const ctx = await getCtx();
  if (ctx) audit(ctx, "logout");
  await destroySession();
  return ok({ ok: true });
});
