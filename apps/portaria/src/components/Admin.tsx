"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, Smartphone, Trash2, UserPlus } from "lucide-react";
import { api } from "@/lib/client";
import { PAPEIS, timeAgo, type Papel } from "@/lib/format";

type U = { id: number; nome: string; login: string; papel: Papel; ativo: number; criado_em: number };
type D = { id: string; nome: string | null; aprovado: number; user_agent: string | null; criado_em: number; ultimo_uso: number | null };

function deviceLabel(ua: string | null) {
  if (!ua) return "Aparelho";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return `${br}${os ? " · " + os : ""}`;
}

export function Usuarios({ usuarios, meuId }: { usuarios: U[]; meuId: number }) {
  const router = useRouter();
  const [f, setF] = useState({ nome: "", login: "", senha: "", papel: "porteiro" as Papel });
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setErro("");
    try {
      await api("/api/admin/usuarios", { method: "PATCH", body });
      router.refresh();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <section className="card space-y-4 p-4">
      <h2 className="font-bold">Usuários</h2>
      <div className="divide-y divide-slate-100">
        {usuarios.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-2 py-2.5 ${u.ativo ? "" : "opacity-50"}`}>
            <div className="min-w-40 flex-1">
              <div className="font-medium">
                {u.nome} {u.id === meuId && <span className="text-xs text-slate-400">(você)</span>}
              </div>
              <div className="text-xs text-slate-500">{u.login}</div>
            </div>
            <select
              className="input w-auto py-1.5 text-sm"
              value={u.papel}
              disabled={u.id === meuId}
              onChange={(e) => patch({ id: u.id, papel: e.target.value })}
            >
              {Object.entries(PAPEIS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button
              className="btn-ghost px-3 py-1.5"
              onClick={() => {
                const s = prompt(`Nova senha para ${u.login} (mín. 8, letras e números):`);
                if (s) patch({ id: u.id, senha: s });
              }}
            >
              <KeyRound size={15} /> Senha
            </button>
            {u.id !== meuId && (
              <button className="btn-ghost px-3 py-1.5" onClick={() => patch({ id: u.id, ativo: !u.ativo })}>
                {u.ativo ? "Desativar" : "Reativar"}
              </button>
            )}
          </div>
        ))}
      </div>
      <form
        className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErro("");
          try {
            await api("/api/admin/usuarios", { body: f });
            setF({ nome: "", login: "", senha: "", papel: "porteiro" });
            router.refresh();
          } catch (err) {
            setErro((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="input" placeholder="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
        <input className="input" placeholder="Usuário" autoCapitalize="none" value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} required />
        <input className="input" placeholder="Senha inicial" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} required />
        <select className="input" value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value as Papel })}>
          {Object.entries(PAPEIS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button className="btn-primary" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} Adicionar
        </button>
      </form>
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
    </section>
  );
}

export function Dispositivos({ dispositivos, atual, exigir }: { dispositivos: D[]; atual: string | null; exigir: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  async function patch(body: Record<string, unknown>) {
    setErro("");
    try {
      await api("/api/admin/dispositivos", { method: "PATCH", body });
      router.refresh();
    } catch (e) {
      setErro((e as Error).message);
    }
  }
  return (
    <section className="card space-y-3 p-4">
      <div>
        <h2 className="font-bold">Aparelhos</h2>
        <p className="text-sm text-slate-500">
          {exigir
            ? "Somente aparelhos aprovados podem entrar (exceto o gestor)."
            : "A aprovação de aparelhos está desligada. Ligue em Configurações para só os aparelhos da portaria acessarem."}
        </p>
      </div>
      <div className="divide-y divide-slate-100">
        {dispositivos.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center gap-2 py-2.5">
            <Smartphone size={18} className={d.aprovado ? "text-emerald-600" : "text-slate-400"} />
            <div className="min-w-40 flex-1">
              <input
                className="w-full bg-transparent font-medium outline-none focus:underline"
                defaultValue={d.nome ?? ""}
                placeholder={deviceLabel(d.user_agent)}
                onBlur={(e) => e.target.value !== (d.nome ?? "") && patch({ id: d.id, nome: e.target.value })}
              />
              <div className="text-xs text-slate-500">
                {deviceLabel(d.user_agent)} · usado {timeAgo(d.ultimo_uso)} {d.id === atual && "· este aparelho"}
              </div>
            </div>
            <span className={`chip ${d.aprovado ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
              {d.aprovado ? "Aprovado" : "Pendente"}
            </span>
            <button className="btn-ghost px-3 py-1.5" onClick={() => patch({ id: d.id, aprovado: !d.aprovado, nome: d.nome ?? undefined })}>
              {d.aprovado ? "Bloquear" : (
                <>
                  <Check size={15} /> Aprovar
                </>
              )}
            </button>
            {d.id !== atual && (
              <button className="btn-ghost px-2.5 py-1.5" aria-label="Remover" onClick={() => patch({ id: d.id, remover: true })}>
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
    </section>
  );
}

type Cfg = Record<string, string>;

export function Config({ inicial }: { inicial: Cfg }) {
  const router = useRouter();
  const [c, setC] = useState(inicial);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setC({ ...c, [k]: e.target.type === "checkbox" ? ((e.target as HTMLInputElement).checked ? "1" : "0") : e.target.value });

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErro("");
    try {
      await api("/api/admin/config", { body: c });
      setMsg("Configurações salvas.");
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  async function limpar() {
    setMsg("");
    setErro("");
    try {
      const r = await api<{ removidos: number }>("/api/admin/config", { body: { limparAgora: true } });
      setMsg(`Limpeza feita: ${r.removidos} cadastro(s) antigo(s) excluído(s).`);
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
    }
  }

  const Toggle = ({ k, t, d }: { k: string; t: string; d: string }) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-600" checked={c[k] === "1"} onChange={set(k)} />
      <span>
        <span className="block font-medium">{t}</span>
        <span className="text-sm text-slate-500">{d}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={salvar} className="space-y-4">
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">Geral</h2>
        <div>
          <label className="label">Nome do local</label>
          <input className="input" value={c.nome_local} onChange={set("nome_local")} />
        </div>
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">Segurança</h2>
        <Toggle k="prova_de_vida" t="Exigir prova de vida na busca facial" d="A pessoa vira o rosto para os lados: impede usar foto ou tela para enganar a câmera." />
        <Toggle k="exigir_dispositivo" t="Só aparelhos aprovados" d="Porteiros e supervisores só entram de aparelhos que você aprovar." />
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Consultas por minuto (por usuário)</label>
            <input className="input" type="number" min={5} max={200} value={c.limite_buscas_min} onChange={set("limite_buscas_min")} />
          </div>
          <div>
            <label className="label">Encerrar sessão parada após (min)</label>
            <input className="input" type="number" min={5} max={720} value={c.inatividade_min} onChange={set("inatividade_min")} />
          </div>
          <div>
            <label className="label">Rigor do reconhecimento</label>
            <select className="input" value={c.limiar_facial} onChange={set("limiar_facial")}>
              <option value="0.42">Muito rigoroso</option>
              <option value="0.5">Padrão</option>
              <option value="0.56">Tolerante</option>
            </select>
          </div>
        </div>
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">LGPD</h2>
        <div className="max-w-xs">
          <label className="label">Excluir visitantes, convidados e prestadores sem acesso há (dias)</label>
          <input className="input" type="number" min={30} max={1825} value={c.retencao_dias} onChange={set("retencao_dias")} />
        </div>
        <p className="text-sm text-slate-500">
          Membros da comunidade, funcionários e pessoas com restrição não são excluídos automaticamente. A limpeza roda sozinha a cada 6 horas.
        </p>
        <button type="button" className="btn-ghost" onClick={limpar}>
          Rodar limpeza agora
        </button>
      </section>
      {msg && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      <button className="btn-primary px-6 py-3">Salvar configurações</button>
    </form>
  );
}
