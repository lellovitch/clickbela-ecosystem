"use client";
import { useState } from "react";
import { CheckCircle2, Loader2, UserRound, XCircle } from "lucide-react";
import { api } from "@/lib/client";

type Props = {
  token: string;
  status: string;
  nome: string;
  tipo: string;
  empresa: string | null;
  unidade: string;
  temFoto: boolean;
};

export default function Responder({ token, status: inicial, nome, tipo, empresa, unidade, temFoto }: Props) {
  const [status, setStatus] = useState(inicial);
  const [quem, setQuem] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  async function responder(autorizar: boolean) {
    setBusy(true);
    setErro("");
    try {
      await api(`/api/autorizar/${token}`, { body: { autorizar, nome: quem } });
      setStatus(autorizar ? "autorizada" : "negada");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Esta pessoa está na portaria e informou que foi convidada por você. Motivo: {unidade}</p>
      <div className="flex items-center gap-4">
        {temFoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/autorizar/${token}/foto`} alt="" className="h-24 w-24 rounded-2xl object-cover" draggable={false} />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <UserRound size={40} />
          </div>
        )}
        <div>
          <div className="text-xl font-bold">{nome}</div>
          <div className="text-sm text-slate-500">
            {tipo}
            {empresa ? ` · ${empresa}` : ""}
          </div>
        </div>
      </div>

      {status === "aguardando" ? (
        <>
          <div>
            <label className="label">Seu nome (opcional)</label>
            <input className="input" value={quem} onChange={(e) => setQuem(e.target.value)} placeholder="Quem está confirmando" />
          </div>
          {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-danger py-3.5" disabled={busy} onClick={() => responder(false)}>
              <XCircle size={18} /> Não conheço
            </button>
            <button className="btn-primary py-3.5" disabled={busy} onClick={() => responder(true)}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Confirmo
            </button>
          </div>
        </>
      ) : status === "autorizada" || status === "dentro" || status === "saiu" ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">
          <CheckCircle2 size={20} /> Entrada confirmada. A segurança já foi avisada.
        </p>
      ) : status === "negada" ? (
        <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 font-semibold text-red-800">
          <XCircle size={20} /> Entrada não confirmada. A segurança já foi avisada.
        </p>
      ) : (
        <p className="rounded-xl bg-slate-100 p-3 text-slate-600">Este pedido expirou. Se precisar, fale com a segurança da sinagoga.</p>
      )}
    </div>
  );
}
