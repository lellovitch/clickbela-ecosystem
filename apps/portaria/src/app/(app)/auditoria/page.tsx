import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { requireCtx } from "@/lib/auth";
import { ACOES } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

type Row = {
  id: number;
  em: number;
  usuario_nome: string | null;
  acao: string;
  pessoa_id: number | null;
  pessoa_nome: string | null;
  detalhe: string | null;
  ip: string | null;
  dispositivo_id: string | null;
  dispositivo_nome: string | null;
  alerta: number;
};

export default async function AuditoriaPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireCtx("gestor");
  const sp = await searchParams;
  const soAlertas = sp.alertas === "1";
  const usuario = sp.usuario || "";
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (soAlertas) where.push("a.alerta = 1");
  if (usuario) where.push("a.usuario_nome = ?"), params.push(usuario);
  const rows = db()
    .prepare(
      `SELECT a.*, p.nome AS pessoa_nome, d.nome AS dispositivo_nome FROM auditoria a
       LEFT JOIN pessoas p ON p.id = a.pessoa_id LEFT JOIN dispositivos d ON d.id = a.dispositivo_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY a.id DESC LIMIT 300`,
    )
    .all(...params) as Row[];
  const usuarios = db().prepare("SELECT DISTINCT usuario_nome FROM auditoria WHERE usuario_nome IS NOT NULL ORDER BY 1").all() as { usuario_nome: string }[];
  const resumo = db()
    .prepare(
      `SELECT usuario_nome, COUNT(*) AS n FROM auditoria WHERE acao IN ('busca','busca_facial','ver_pessoa','ver_dados_completos') AND em > ?
       GROUP BY usuario_nome ORDER BY n DESC LIMIT 5`,
    )
    .all(Date.now() - 24 * 60 * 60 * 1000) as { usuario_nome: string; n: number }[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Auditoria</h1>
        <p className="text-sm text-slate-500">Quem consultou o quê, quando e de qual aparelho. Os registros ficam guardados por 1 ano.</p>
      </div>
      {resumo.length > 0 && (
        <div className="card p-4">
          <h2 className="mb-2 text-sm font-semibold">Consultas nas últimas 24 h</h2>
          <div className="flex flex-wrap gap-2">
            {resumo.map((r) => (
              <span key={r.usuario_nome} className="chip bg-slate-100 px-3 py-1 text-sm text-slate-700">
                {r.usuario_nome}: <strong>{r.n}</strong>
              </span>
            ))}
          </div>
        </div>
      )}
      <form className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label">Usuário</label>
          <select name="usuario" defaultValue={usuario} className="input py-2">
            <option value="">Todos</option>
            {usuarios.map((u) => (
              <option key={u.usuario_nome}>{u.usuario_nome}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input type="checkbox" name="alertas" value="1" defaultChecked={soAlertas} className="h-4 w-4" /> Só alertas
        </label>
        <button className="btn-ghost py-2">Filtrar</button>
      </form>
      <div className="card overflow-x-auto p-2">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-400">
            <tr>
              <th className="p-2">Quando</th>
              <th className="p-2">Usuário</th>
              <th className="p-2">Ação</th>
              <th className="p-2">Cadastro</th>
              <th className="p-2">Detalhe</th>
              <th className="p-2">Aparelho / IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className={r.alerta ? "bg-amber-50" : ""}>
                <td className="whitespace-nowrap p-2">{formatDateTime(r.em)}</td>
                <td className="p-2">{r.usuario_nome ?? "Sistema"}</td>
                <td className="p-2">
                  {r.alerta ? <AlertTriangle size={13} className="mr-1 inline text-amber-600" /> : null}
                  {ACOES[r.acao] ?? r.acao}
                </td>
                <td className="p-2">
                  {r.pessoa_id ? (
                    r.pessoa_nome ? (
                      <Link className="hover:underline" href={`/pessoas/${r.pessoa_id}`}>
                        {r.pessoa_nome}
                      </Link>
                    ) : (
                      <span className="text-slate-400">nº {r.pessoa_id} (excluído)</span>
                    )
                  ) : (
                    "—"
                  )}
                </td>
                <td className="max-w-xs p-2 text-slate-600">{r.detalhe ?? ""}</td>
                <td className="whitespace-nowrap p-2 text-xs text-slate-500">
                  {r.dispositivo_nome ?? r.dispositivo_id?.slice(0, 8) ?? "—"} · {r.ip ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
