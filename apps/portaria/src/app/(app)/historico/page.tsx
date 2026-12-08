import Link from "next/link";
import { requireCtx } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { historico, STATUS_LABEL } from "@/lib/visitas";

export const dynamic = "force-dynamic";

export default async function HistoricoPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireCtx("supervisor");
  const sp = await searchParams;
  const dias = [1, 7, 30].includes(Number(sp.dias)) ? Number(sp.dias) : 1;
  const lista = historico(300, Date.now() - dias * 24 * 60 * 60 * 1000);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Histórico de acessos</h1>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          {[1, 7, 30].map((d) => (
            <Link key={d} href={`/historico?dias=${d}`} className={`rounded-lg px-3 py-1.5 ${d === dias ? "bg-white shadow" : "text-slate-500"}`}>
              {d === 1 ? "24 horas" : `${d} dias`}
            </Link>
          ))}
        </div>
      </div>
      <div className="card overflow-x-auto p-2">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-400">
            <tr>
              <th className="p-2">Pessoa</th>
              <th className="p-2">Destino</th>
              <th className="p-2">Situação</th>
              <th className="p-2">Autorizado por</th>
              <th className="p-2">Entrada</th>
              <th className="p-2">Saída</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lista.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  Nenhum registro no período.
                </td>
              </tr>
            )}
            {lista.map((v) => (
              <tr key={v.id} className={v.restrito ? "bg-red-50" : ""}>
                <td className="p-2">
                  <Link className="font-medium hover:underline" href={`/pessoas/${v.pessoa_id}`}>
                    {v.pessoa_nome}
                  </Link>
                </td>
                <td className="p-2">{v.unidade}</td>
                <td className="p-2">{STATUS_LABEL[v.status]}</td>
                <td className="p-2">{v.autorizado_por ?? "—"}</td>
                <td className="whitespace-nowrap p-2">{formatDateTime(v.entrada_em)}</td>
                <td className="whitespace-nowrap p-2">{formatDateTime(v.saida_em)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Por segurança, não há exportação de dados. Para relatórios oficiais, fale com o gestor.</p>
    </div>
  );
}
