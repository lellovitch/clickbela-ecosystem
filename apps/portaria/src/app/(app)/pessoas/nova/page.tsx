import PessoaForm from "@/components/PessoaForm";
import { requireCtx } from "@/lib/auth";
import { getConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NovaPessoa({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireCtx();
  const sp = await searchParams;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Novo cadastro</h1>
      <PessoaForm liveness={getConfig("prova_de_vida") === "1"} nomeInicial={sp.nome?.slice(0, 80)} />
    </div>
  );
}
