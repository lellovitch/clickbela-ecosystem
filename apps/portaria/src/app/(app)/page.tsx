import Painel from "@/components/Painel";
import { requireCtx } from "@/lib/auth";
import { visitasAbertas } from "@/lib/visitas";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireCtx();
  const sp = await searchParams;
  return <Painel inicial={visitasAbertas()} negado={!!sp.negado} />;
}
