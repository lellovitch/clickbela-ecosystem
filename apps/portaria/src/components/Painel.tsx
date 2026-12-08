"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock, Copy, DoorOpen, Loader2, LogOut, ScanFace, Search, UserPlus, X } from "lucide-react";
import { api } from "@/lib/client";
import type { PessoaView } from "@/lib/pessoas";
import type { Visita } from "@/lib/visitas";
import { timeAgo } from "@/lib/format";
import PessoaCard from "./PessoaCard";

export default function Painel({ inicial, negado }: { inicial: Visita[]; negado?: boolean }) {
  return (
    <div className="space-y-6">
      {negado && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Seu perfil não tem acesso àquela tela.</p>}
      <Busca />
      <Visitas inicial={inicial} />
    </div>
  );
}

function Busca() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<PessoaView[] | null>(null);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.replace(/\s/g, "").length < 3) {
      setRes(null);
      setErro("");
      return;
    }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await api<{ resultados: PessoaView[] }>("/api/busca", { body: { q: query } });
        if (my === seq.current) {
          setRes(r.resultados);
          setErro("");
        }
      } catch (e) {
        if (my === seq.current) setErro((e as Error).message);
      } finally {
        if (my === seq.current) setBusy(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">Quem está chegando?</h1>
        <div className="flex gap-2">
          <Link href="/facial" className="btn-primary">
            <ScanFace size={18} /> Busca facial
          </Link>
          <Link href={`/pessoas/nova${q.trim() && !/\d/.test(q) ? `?nome=${encodeURIComponent(q.trim())}` : ""}`} className="btn-ghost">
            <UserPlus size={18} /> Novo cadastro
          </Link>
        </div>
      </div>
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
        <input
          autoFocus
          className="input py-3.5 pl-11 text-base"
          placeholder="Nome, CPF, telefone ou placa"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          inputMode="search"
          autoComplete="off"
        />
        {busy && <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" size={18} />}
      </div>
      <p className="mt-1.5 text-xs text-slate-400">CPF e telefone: digite o número completo. Nome: pelo menos 3 letras.</p>
      {erro && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      {res && (
        <div className="mt-4 space-y-2">
          {res.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
              Nenhum cadastro encontrado.{" "}
              <Link className="font-semibold text-brand-600" href={`/pessoas/nova${!/\d/.test(q) ? `?nome=${encodeURIComponent(q.trim())}` : ""}`}>
                Cadastrar agora
              </Link>
            </div>
          ) : (
            res.map((p) => <PessoaCard key={p.id} p={p} />)
          )}
        </div>
      )}
    </section>
  );
}

function Visitas({ inicial }: { inicial: Visita[] }) {
  const [vs, setVs] = useState(inicial);
  const [busy, setBusy] = useState<number | null>(null);
  const [erro, setErro] = useState("");

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ visitas: Visita[] }>("/api/visitas");
      setVs(r.visitas);
    } catch {}
  }, []);

  useEffect(() => {
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
  }, [refresh]);

  async function act(acao: string, visitaId: number) {
    setBusy(visitaId);
    setErro("");
    try {
      await api("/api/visitas", { body: { acao, visitaId } });
      await refresh();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const pend = vs.filter((v) => v.status !== "dentro");
  const dentro = vs.filter((v) => v.status === "dentro");

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 font-bold">
          <Clock size={18} className="text-amber-500" /> Aguardando liberação
          <span className="chip bg-slate-100 text-slate-600">{pend.length}</span>
        </h2>
        {erro && <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        {pend.length === 0 && <p className="text-sm text-slate-400">Nenhum pedido em aberto.</p>}
        <ul className="space-y-2">
          {pend.map((v) => (
            <li key={v.id} className={`rounded-xl border p-3 ${v.status === "negada" ? "border-red-200 bg-red-50" : v.status === "autorizada" ? "border-emerald-200 bg-emerald-50" : "border-slate-200"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/pessoas/${v.pessoa_id}`} className="font-semibold hover:underline">
                    {v.pessoa_nome}
                  </Link>
                  <div className="text-xs text-slate-500">
                    → {v.unidade}
                    {v.anfitriao ? ` · ${v.anfitriao}` : ""} · {timeAgo(v.criado_em)}
                  </div>
                  <div className="mt-1 text-xs font-semibold">
                    {v.status === "aguardando" && <span className="text-amber-600">Aguardando confirmação de quem convidou</span>}
                    {v.status === "autorizada" && <span className="text-emerald-700">Confirmada por {v.autorizado_por}</span>}
                    {v.status === "negada" && <span className="text-red-700">NÃO confirmada por {v.autorizado_por}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  {v.status === "autorizada" && (
                    <button className="btn-primary px-3 py-1.5" disabled={busy === v.id} onClick={() => act("liberar", v.id)}>
                      <Check size={15} /> Liberar
                    </button>
                  )}
                  {v.status !== "negada" && (
                    <button className="btn-ghost px-3 py-1.5" disabled={busy === v.id} onClick={() => act("cancelar", v.id)}>
                      <X size={15} /> Cancelar
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 font-bold">
          <DoorOpen size={18} className="text-emerald-600" /> Dentro agora
          <span className="chip bg-slate-100 text-slate-600">{dentro.length}</span>
        </h2>
        {dentro.length === 0 && <p className="text-sm text-slate-400">Ninguém registrado dentro.</p>}
        <ul className="space-y-2">
          {dentro.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
              <div className="min-w-0">
                <Link href={`/pessoas/${v.pessoa_id}`} className="font-semibold hover:underline">
                  {v.pessoa_nome}
                </Link>
                {!!v.restrito && <span className="chip ml-2 bg-red-600 text-white">RESTRITO</span>}
                <div className="text-xs text-slate-500">
                  {v.unidade} · entrou {timeAgo(v.entrada_em)}
                </div>
              </div>
              <button className="btn-ghost shrink-0 px-3 py-1.5" disabled={busy === v.id} onClick={() => act("saida", v.id)}>
                <LogOut size={15} /> Saída
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function CopyLink({ link }: { link: string }) {
  const [ok, setOk] = useState(false);
  const msg = `Olá! A segurança da sinagoga pede que você confirme a chegada de um convidado seu. Responda por este link: ${link}`;
  return (
    <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50 p-3">
      <p className="text-sm font-medium text-brand-900">Envie este link para quem convidou (vale por 2 horas):</p>
      <div className="flex gap-2">
        <input readOnly className="input text-xs" value={link} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn-ghost shrink-0"
          onClick={async () => {
            await navigator.clipboard?.writeText(link).catch(() => {});
            setOk(true);
          }}
        >
          {ok ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <a className="btn-primary w-full bg-emerald-600 hover:bg-emerald-700" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(msg)}`}>
        Enviar pelo WhatsApp
      </a>
    </div>
  );
}
