"use client";
import Link from "next/link";
import { useState } from "react";
import { AlertOctagon, Loader2, ShieldAlert, UserPlus } from "lucide-react";
import { api } from "@/lib/client";
import type { FaceMatch } from "@/lib/pessoas";
import FaceCamera, { type FaceResult } from "./FaceCamera";
import PessoaCard from "./PessoaCard";

export const PENDING_FACE_KEY = "portaria_face_pendente";

export default function FacialBusca({ liveness }: { liveness: boolean }) {
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [matches, setMatches] = useState<FaceMatch[] | null>(null);
  const [capt, setCapt] = useState<FaceResult | null>(null);

  async function onResult(r: FaceResult) {
    setCapt(r);
    setBusy(true);
    setErro("");
    setMatches(null);
    try {
      const res = await api<{ matches: FaceMatch[] }>("/api/facial", { body: { descritor: r.descritor, vida: r.vida } });
      setMatches(res.matches);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function cadastrar() {
    if (capt) sessionStorage.setItem(PENDING_FACE_KEY, JSON.stringify(capt));
  }

  const restrito = matches?.some((m) => m.pessoa.restrito && m.confianca === "alta");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Busca facial</h1>
        <p className="text-sm text-slate-500">
          Confere se a pessoa já tem cadastro <strong>neste local</strong>.{" "}
          {liveness ? "A prova de vida pede para virar o rosto, assim ninguém engana a câmera mostrando uma foto." : ""}
        </p>
      </div>
      <div className="card p-4">
        <FaceCamera liveness={liveness} onResult={onResult} allowUpload={!liveness} startLabel="Iniciar leitura facial" />
      </div>
      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="animate-spin" size={16} /> Comparando com os cadastros...
        </p>
      )}
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      {restrito && (
        <div className="flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white">
          <AlertOctagon size={28} />
          <div>
            <div className="font-bold">PESSOA COM RESTRIÇÃO</div>
            <div className="text-sm">Não libere a entrada. Chame o supervisor.</div>
          </div>
        </div>
      )}
      {matches && (
        <div className="space-y-2">
          {matches.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 p-6 text-center">
              <p className="font-semibold">Nenhum cadastro corresponde a este rosto.</p>
              <Link href="/pessoas/nova?facial=1" onClick={cadastrar} className="btn-primary">
                <UserPlus size={18} /> Cadastrar esta pessoa
              </Link>
            </div>
          ) : (
            <>
              <h2 className="font-semibold">Possíveis cadastros</h2>
              {matches.map((m) => (
                <PessoaCard
                  key={m.pessoa.id}
                  p={m.pessoa}
                  extra={
                    <span
                      className={`chip shrink-0 ${m.confianca === "alta" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                      title={`distância ${m.distancia}`}
                    >
                      {m.confianca === "alta" ? "Mesma pessoa" : "Parecido — confira"}
                    </span>
                  }
                />
              ))}
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldAlert size={14} /> O reconhecimento ajuda, mas confira sempre o documento antes de liberar.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
