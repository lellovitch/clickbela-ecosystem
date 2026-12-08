import { ShieldCheck } from "lucide-react";
import Responder from "@/components/Responder";
import { getConfig } from "@/lib/db";
import { TIPOS, type Tipo } from "@/lib/format";
import { visitaPorToken } from "@/lib/visitas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirmar convidado", robots: { index: false } };

// Página aberta por quem convidou, sem login: mostra o mínimo necessário para reconhecer o visitante.
export default async function AutorizarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = visitaPorToken(token);
  return (
    <div className="flex min-h-dvh items-start justify-center bg-slate-100 p-4 sm:items-center">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center gap-2 text-brand-700">
          <ShieldCheck size={22} />
          <span className="font-bold">Portaria · {getConfig("nome_local")}</span>
        </div>
        {!v ? (
          <p className="text-slate-600">Link inválido ou já removido.</p>
        ) : (
          <Responder
            token={token}
            status={v.status}
            nome={`${v.primeiroNome} ${v.sobrenomeInicial}`.trim()}
            tipo={TIPOS[v.tipo as Tipo] ?? v.tipo}
            empresa={v.empresa}
            unidade={v.unidade}
            temFoto={v.temFoto}
          />
        )}
      </div>
    </div>
  );
}
