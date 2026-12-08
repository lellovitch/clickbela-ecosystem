import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertOctagon, BadgeCheck, Car, CheckCircle2, Pencil, ScanFace, XCircle } from "lucide-react";
import { AdicionarFace, Excluir, RegistrarVisita, Restricao, RevelarDados } from "@/components/PessoaAcoes";
import { Foto, StatusChips } from "@/components/PessoaCard";
import { canAtLeast, requireCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { formatDateTime } from "@/lib/format";
import { getPessoa } from "@/lib/pessoas";
import { STATUS_LABEL, visitasDaPessoa } from "@/lib/visitas";

export const dynamic = "force-dynamic";

export default async function PessoaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireCtx();
  const id = Number((await params).id);
  const p = Number.isInteger(id) ? getPessoa(id) : null;
  if (!p) notFound();
  const sp = await searchParams;
  audit(ctx, "ver_pessoa", { pessoaId: id });
  const sup = canAtLeast(ctx.user.papel, "supervisor");
  const gestor = ctx.user.papel === "gestor";
  const visitas = visitasDaPessoa(id);
  const aberta = visitas.find((v) => ["dentro", "aguardando", "autorizada"].includes(v.status));

  return (
    <div className="space-y-5">
      {sp.novo && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 size={18} /> Cadastro salvo. Registre a entrada abaixo.
        </p>
      )}
      {p.restrito && (
        <div className="flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white">
          <AlertOctagon size={30} />
          <div>
            <div className="text-lg font-bold">PESSOA COM RESTRIÇÃO</div>
            <div className="text-sm">{p.restritoMotivo}</div>
          </div>
        </div>
      )}

      <section className="card flex flex-col gap-4 p-4 sm:flex-row">
        <Foto id={p.id} temFoto={p.temFoto} size={140} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="text-2xl font-bold">{p.nome}</h1>
            {sup && (
              <Link href={`/pessoas/${p.id}/editar`} className="btn-ghost px-3 py-1.5">
                <Pencil size={15} /> Editar
              </Link>
            )}
          </div>
          <StatusChips p={p} />
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 pt-1 text-sm sm:grid-cols-3">
            <Info k="Unidade" v={p.unidade} />
            <Info k="Empresa" v={p.empresa} />
            <Info k="CPF" v={p.cpf} />
            <Info k="RG" v={p.rg} />
            <Info k="Telefone" v={p.telefone} />
            <Info
              k="Placa"
              v={
                p.placa && (
                  <span className="inline-flex items-center gap-1">
                    <Car size={13} /> {p.placa}
                  </span>
                )
              }
            />
            <Info k="Cadastrado em" v={formatDateTime(p.criadoEm)} />
            <Info k="Último acesso" v={formatDateTime(p.ultimoAcesso)} />
            <Info
              k="Biometria"
              v={
                p.faces ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <ScanFace size={13} /> {p.faces} leitura(s)
                  </span>
                ) : (
                  "não cadastrada"
                )
              }
            />
            <Info
              k="Documento"
              v={
                p.docConfere === "sim" ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <BadgeCheck size={13} /> rosto confere
                  </span>
                ) : p.docConfere === "nao" ? (
                  <span className="inline-flex items-center gap-1 text-red-700">
                    <XCircle size={13} /> não confere
                  </span>
                ) : (
                  "não conferido"
                )
              }
            />
            <Info k="Consentimento LGPD" v={p.consentimentoEm ? formatDateTime(p.consentimentoEm) : "—"} />
          </dl>
          {p.obs && <p className="rounded-xl bg-slate-50 p-2.5 text-sm text-slate-600">{p.obs}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {sup && <RevelarDados pessoaId={p.id} />}
            {!p.faces && <AdicionarFace pessoaId={p.id} temConsentimento={!!p.consentimentoEm} />}
            {sup && <Restricao pessoaId={p.id} restrito={p.restrito} />}
            {gestor && <Excluir pessoaId={p.id} />}
          </div>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="mb-3 font-bold">Registrar visita</h2>
        {aberta ? (
          <p className="text-sm text-slate-600">
            Já existe uma visita em aberto ({STATUS_LABEL[aberta.status]} → {aberta.unidade}).{" "}
            <Link href="/" className="font-semibold text-brand-600">
              Ver no painel
            </Link>
          </p>
        ) : (
          <RegistrarVisita pessoaId={p.id} unidadePadrao={p.unidade ?? ""} restrito={p.restrito} podeLiberarRestrito={sup} />
        )}
      </section>

      <section className="card p-4">
        <h2 className="mb-3 font-bold">Últimas visitas</h2>
        {visitas.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma visita registrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Data</th>
                  <th className="pr-3">Destino</th>
                  <th className="pr-3">Situação</th>
                  <th className="pr-3">Autorizado por</th>
                  <th>Saída</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visitas.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(v.entrada_em ?? v.criado_em)}</td>
                    <td className="pr-3">{v.unidade}</td>
                    <td className="pr-3">{STATUS_LABEL[v.status]}</td>
                    <td className="pr-3">{v.autorizado_por ?? "—"}</td>
                    <td className="whitespace-nowrap">{formatDateTime(v.saida_em)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{k}</dt>
      <dd className="font-medium">{v || "—"}</dd>
    </div>
  );
}
