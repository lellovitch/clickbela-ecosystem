"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BadgeCheck, FileImage, Loader2, Save, XCircle } from "lucide-react";
import { api } from "@/lib/client";
import { distance, fileToImage, readFace } from "@/lib/face-client";
import { isValidCpf, onlyDigits, TIPOS, type Tipo } from "@/lib/format";
import type { FaceMatch, PessoaView } from "@/lib/pessoas";
import FaceCamera, { type FaceResult } from "./FaceCamera";
import { PENDING_FACE_KEY } from "./FacialBusca";
import PessoaCard from "./PessoaCard";

const DOC_LIMIAR = 0.55;

type Fields = {
  nome: string;
  tipo: Tipo;
  unidade: string;
  empresa: string;
  cpf: string;
  rg: string;
  telefone: string;
  placa: string;
  obs: string;
};

export default function PessoaForm({
  liveness,
  editar,
  nomeInicial,
}: {
  liveness: boolean;
  editar?: PessoaView;
  nomeInicial?: string;
}) {
  const router = useRouter();
  const [f, setF] = useState<Fields>({
    nome: editar?.nome ?? nomeInicial ?? "",
    tipo: editar?.tipo ?? "visitante",
    unidade: editar?.unidade ?? "",
    empresa: editar?.empresa ?? "",
    cpf: "",
    rg: "",
    telefone: "",
    placa: editar?.placa ?? "",
    obs: editar?.obs ?? "",
  });
  const [face, setFace] = useState<FaceResult | null>(null);
  const [dups, setDups] = useState<FaceMatch[] | null>(null);
  const [doc, setDoc] = useState<{ dist: number | null; msg: string; busy?: boolean } | null>(null);
  const [consent, setConsent] = useState(false);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  // Veio da busca facial sem resultado: já traz o rosto capturado.
  useEffect(() => {
    if (editar) return;
    const raw = sessionStorage.getItem(PENDING_FACE_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_FACE_KEY);
      try {
        onFace(JSON.parse(raw) as FaceResult);
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onFace(r: FaceResult) {
    setFace(r);
    setDoc(null);
    if (editar) return;
    try {
      const res = await api<{ matches: FaceMatch[] }>("/api/facial", { body: { descritor: r.descritor, vida: r.vida, finalidade: "cadastro" } });
      setDups(res.matches);
    } catch {
      setDups(null);
    }
  }

  async function onDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !face) return;
    setDoc({ dist: null, msg: "Procurando o rosto no documento...", busy: true });
    try {
      const img = await fileToImage(file);
      const r = await readFace(img, 0.4);
      if (!r) return setDoc({ dist: null, msg: "Não achei rosto na foto do documento. Tire a foto mais de perto e sem reflexo." });
      const dist = distance(face.descritor, r.descritor);
      setDoc({
        dist,
        msg: dist <= DOC_LIMIAR ? "O rosto confere com o documento." : "O rosto NÃO parece ser o do documento. Confira pessoalmente.",
      });
    } catch (err) {
      setDoc({ dist: null, msg: (err as Error).message });
    }
  }

  const cpfInvalido = f.cpf && onlyDigits(f.cpf).length === 11 && !isValidCpf(f.cpf);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (face && !consent && !editar) return setErro("Marque o consentimento para guardar a foto e a biometria.");
    setBusy(true);
    try {
      if (editar) {
        await api(`/api/pessoas/${editar.id}`, {
          method: "PUT",
          body: { ...f, fotoBase64: face?.foto ?? null },
        });
        if (face) await api(`/api/pessoas/${editar.id}/face`, { body: { descritor: face.descritor, consentimento: consent } });
        router.push(`/pessoas/${editar.id}`);
      } else {
        const r = await api<{ id: number }>("/api/pessoas", {
          body: {
            ...f,
            fotoBase64: face?.foto ?? null,
            descritor: face?.descritor ?? null,
            docDistancia: doc?.dist ?? null,
            consentimento: consent,
          },
        });
        router.push(`/pessoas/${r.id}?novo=1`);
      }
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
      setBusy(false);
    }
  }

  const dupAlta = dups?.filter((d) => d.confianca === "alta") ?? [];

  return (
    <form onSubmit={submit} className="space-y-5">
      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">1. Foto do rosto {editar && <span className="text-sm font-normal text-slate-500">(opcional: só se quiser trocar)</span>}</h2>
        <FaceCamera liveness={liveness && !editar} onResult={onFace} allowUpload startLabel="Abrir câmera" />
        {dupAlta.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
              <AlertTriangle size={16} /> Esta pessoa parece já ter cadastro. Use o cadastro existente:
            </p>
            {dupAlta.map((d) => (
              <PessoaCard key={d.pessoa.id} p={d.pessoa} />
            ))}
          </div>
        )}
        {face && !editar && (
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-sm font-medium">Conferir com documento (opcional, recomendado para visitante novo)</p>
            <p className="mb-2 text-xs text-slate-500">Fotografe o RG ou a CNH. A foto do documento não é guardada, só o resultado da conferência.</p>
            <label className="btn-ghost cursor-pointer">
              <FileImage size={16} /> Foto do documento
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={onDoc} />
            </label>
            {doc && (
              <p
                className={`mt-2 flex items-center gap-2 text-sm font-semibold ${
                  doc.busy ? "text-slate-500" : doc.dist == null ? "text-amber-700" : doc.dist <= DOC_LIMIAR ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {doc.busy ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : doc.dist != null && doc.dist <= DOC_LIMIAR ? (
                  <BadgeCheck size={16} />
                ) : (
                  <XCircle size={16} />
                )}
                {doc.msg}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">2. Dados</h2>
        <div className="sm:col-span-2">
          <label className="label">Nome completo *</label>
          <input className="input" value={f.nome} onChange={set("nome")} required minLength={3} />
        </div>
        <div>
          <label className="label">Tipo *</label>
          <select className="input" value={f.tipo} onChange={set("tipo")}>
            {Object.entries(TIPOS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Família / vínculo</label>
          <input className="input" placeholder="Ex.: Família Levy, coral, diretoria" value={f.unidade} onChange={set("unidade")} />
        </div>
        {(f.tipo === "prestador" || f.tipo === "funcionario") && (
          <div className="sm:col-span-2">
            <label className="label">Empresa</label>
            <input className="input" value={f.empresa} onChange={set("empresa")} />
          </div>
        )}
        <div>
          <label className="label">CPF</label>
          <input
            className={`input ${cpfInvalido ? "border-red-400" : ""}`}
            inputMode="numeric"
            placeholder={editar?.cpf ? `atual: ${editar.cpf}` : "000.000.000-00"}
            value={f.cpf}
            onChange={set("cpf")}
          />
          {cpfInvalido && <p className="mt-1 text-xs text-red-600">CPF inválido.</p>}
        </div>
        <div>
          <label className="label">RG / documento</label>
          <input className="input" placeholder={editar?.rg ? `atual: ${editar.rg}` : ""} value={f.rg} onChange={set("rg")} />
        </div>
        <div>
          <label className="label">Telefone</label>
          <input
            className="input"
            inputMode="tel"
            placeholder={editar?.telefone ? `atual: ${editar.telefone}` : "(00) 00000-0000"}
            value={f.telefone}
            onChange={set("telefone")}
          />
        </div>
        <div>
          <label className="label">Placa do veículo</label>
          <input className="input uppercase" placeholder="ABC1D23" value={f.placa} onChange={set("placa")} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Observações</label>
          <textarea className="input min-h-20" value={f.obs} onChange={set("obs")} />
        </div>
      </section>

      {face && (
        <label className="card flex cursor-pointer items-start gap-3 p-4">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-600" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span className="text-sm">
            <strong>Consentimento (LGPD):</strong> informei à pessoa que a foto, a biometria facial e o registro de entradas serão usados somente para a
            segurança da sinagoga, e ela autorizou. Como o cadastro revela vínculo religioso (dado sensível na LGPD), ele não é compartilhado com
            ninguém. A pessoa pode pedir a exclusão a qualquer momento.
          </span>
        </label>
      )}

      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn-primary px-6 py-3" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {editar ? "Salvar alterações" : "Salvar cadastro"}
        </button>
        <Link href={editar ? `/pessoas/${editar.id}` : "/"} className="btn-ghost py-3">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
