import { notFound } from "next/navigation";
import PessoaForm from "@/components/PessoaForm";
import { requireCtx } from "@/lib/auth";
import { getPessoa } from "@/lib/pessoas";

export const dynamic = "force-dynamic";

export default async function EditarPessoa({ params }: { params: Promise<{ id: string }> }) {
  await requireCtx("supervisor");
  const p = getPessoa(Number((await params).id));
  if (!p) notFound();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Editar cadastro</h1>
      <p className="text-sm text-slate-500">CPF, RG e telefone só mudam se você digitar um valor novo.</p>
      <PessoaForm liveness={false} editar={p} />
    </div>
  );
}
