"use client";
import Link from "next/link";
import { AlertOctagon, Car, DoorOpen, UserRound } from "lucide-react";
import type { PessoaView } from "@/lib/pessoas";
import { timeAgo } from "@/lib/format";

export function Foto({ id, temFoto, size = 56, src }: { id: number; temFoto: boolean; size?: number; src?: string }) {
  if (!temFoto)
    return (
      <div className="flex shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400" style={{ width: size, height: size }}>
        <UserRound size={size * 0.5} />
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src ?? `/api/pessoas/${id}/foto`}
      alt=""
      draggable={false}
      className="shrink-0 rounded-xl bg-slate-100 object-cover"
      style={{ width: size, height: size }}
    />
  );
}

export function StatusChips({ p }: { p: Pick<PessoaView, "restrito" | "dentro" | "tipoLabel"> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {p.restrito && (
        <span className="chip bg-red-600 text-white">
          <AlertOctagon size={12} /> RESTRITO
        </span>
      )}
      {p.dentro && (
        <span className="chip bg-emerald-100 text-emerald-700">
          <DoorOpen size={12} /> Dentro agora
        </span>
      )}
      <span className="chip bg-slate-100 text-slate-600">{p.tipoLabel}</span>
    </div>
  );
}

export default function PessoaCard({ p, extra }: { p: PessoaView; extra?: React.ReactNode }) {
  return (
    <Link
      href={`/pessoas/${p.id}`}
      className={`card flex items-center gap-3 p-3 transition hover:border-brand-500 hover:shadow ${p.restrito ? "border-red-300 bg-red-50/60" : ""}`}
    >
      <Foto id={p.id} temFoto={p.temFoto} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{p.nome}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
          {p.unidade && <span>{p.unidade}</span>}
          {p.empresa && <span>{p.empresa}</span>}
          {p.cpf && <span>CPF {p.cpf}</span>}
          {p.placa && (
            <span className="inline-flex items-center gap-1">
              <Car size={12} /> {p.placa}
            </span>
          )}
          <span>último acesso {timeAgo(p.ultimoAcesso)}</span>
        </div>
        <div className="mt-1.5">
          <StatusChips p={p} />
        </div>
        {p.restrito && p.restritoMotivo && <div className="mt-1 text-xs font-medium text-red-700">Motivo: {p.restritoMotivo}</div>}
      </div>
      {extra}
    </Link>
  );
}
