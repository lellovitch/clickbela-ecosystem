import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/auth";
import { getConfig, getConfigNum } from "@/lib/db";
import { housekeeping } from "@/lib/pessoas";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  housekeeping();
  return (
    <Shell user={ctx.user} local={getConfig("nome_local")} inatividadeMin={getConfigNum("inatividade_min")}>
      {children}
    </Shell>
  );
}
