"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertOctagon, DoorOpen, Eye, Loader2, ScanFace, Send, ShieldOff, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import FaceCamera, { type FaceResult } from "./FaceCamera";
import { CopyLink } from "./Painel";

function useAction() {
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setErro("");
    try {
      await fn();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, erro, run, setErro };
}

const Erro = ({ msg }: { msg: string }) => (msg ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p> : null);

export function RegistrarVisita({ pessoaId, unidadePadrao, restrito, podeLiberarRestrito }: { pessoaId: number; unidadePadrao: string; restrito: boolean; podeLiberarRestrito: boolean }) {
  const router = useRouter();
  const [modo, setModo] = useState<"direto" | "link">("direto");
  const [unidade, setUnidade] = useState(unidadePadrao);
  const [anfitriao, setAnfitriao] = useState("");
  const [autorizadoPor, setAutorizadoPor] = useState("");
  const [link, setLink] = useState("");
  const { busy, erro, run } = useAction();

  if (restrito && !podeLiberarRestrito)
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white">
        <AlertOctagon size={26} />
        <div>
          <div className="font-bold">Entrada bloqueada</div>
          <div className="text-sm">Pessoa com restrição. Somente o supervisor pode liberar.</div>
        </div>
      </div>
    );

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          if (modo === "direto") {
            await api("/api/visitas", { body: { acao: "entrada", pessoaId, unidade, anfitriao, autorizadoPor } });
            router.push("/");
            router.refresh();
          } else {
            const r = await api<{ link: string }>("/api/visitas", { body: { acao: "pedir", pessoaId, unidade, anfitriao } });
            setLink(r.link);
          }
        });
      }}
    >
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {(
          [
            ["direto", "Liberada pela segurança/secretaria"],
            ["link", "Confirmar com quem convidou (link)"],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setModo(k);
              setLink("");
            }}
            className={`rounded-lg px-2 py-2 ${modo === k ? "bg-white shadow" : "text-slate-500"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Motivo / evento *</label>
          <input className="input" value={unidade} onChange={(e) => setUnidade(e.target.value)} placeholder="Ex.: Kabalat Shabat, Bar Mitzvá, reunião com o rabino" required />
        </div>
        <div>
          <label className="label">Quem recebe / convidou</label>
          <input className="input" value={anfitriao} onChange={(e) => setAnfitriao(e.target.value)} placeholder="Ex.: Rabino, secretaria, Sr. David Levy" />
        </div>
        {modo === "direto" && (
          <div className="sm:col-span-2">
            <label className="label">Quem autorizou *</label>
            <input
              className="input"
              value={autorizadoPor}
              onChange={(e) => setAutorizadoPor(e.target.value)}
              placeholder="Ex.: Secretaria por telefone; reconhecido pelo coordenador"
              required
            />
          </div>
        )}
      </div>
      <Erro msg={erro} />
      {link ? (
        <CopyLink link={link} />
      ) : (
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : modo === "direto" ? <DoorOpen size={18} /> : <Send size={18} />}
          {modo === "direto" ? "Registrar entrada" : "Gerar link de confirmação"}
        </button>
      )}
    </form>
  );
}

export function RevelarDados({ pessoaId }: { pessoaId: number }) {
  const [dados, setDados] = useState<{ cpf: string; rg: string; telefone: string } | null>(null);
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const { busy, erro, run } = useAction();
  if (dados)
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
        <div className="mb-1 text-xs font-semibold text-amber-800">Dados completos (acesso registrado na auditoria)</div>
        <div>CPF: {dados.cpf || "—"}</div>
        <div>RG: {dados.rg || "—"}</div>
        <div>Telefone: {dados.telefone || "—"}</div>
        <button className="mt-2 text-xs font-semibold text-amber-800 underline" onClick={() => setDados(null)}>
          Ocultar
        </button>
      </div>
    );
  if (!aberto)
    return (
      <button className="btn-ghost px-3 py-1.5" onClick={() => setAberto(true)}>
        <Eye size={15} /> Ver dados completos
      </button>
    );
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => setDados(await api(`/api/pessoas/${pessoaId}/revelar`, { body: { motivo } })));
      }}
    >
      <input className="input" placeholder="Motivo (ex.: confirmar identidade com a secretaria)" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={5} />
      <Erro msg={erro} />
      <button className="btn-primary px-3 py-1.5" disabled={busy}>
        Mostrar
      </button>
    </form>
  );
}

export function AdicionarFace({ pessoaId, temConsentimento }: { pessoaId: number; temConsentimento: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [face, setFace] = useState<FaceResult | null>(null);
  const [consent, setConsent] = useState(temConsentimento);
  const { busy, erro, run } = useAction();
  if (!aberto)
    return (
      <button className="btn-ghost px-3 py-1.5" onClick={() => setAberto(true)}>
        <ScanFace size={15} /> Cadastrar rosto
      </button>
    );
  return (
    <div className="space-y-3">
      <FaceCamera liveness={false} onResult={setFace} allowUpload />
      {face && !temConsentimento && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />A pessoa foi informada e autorizou o
          uso da biometria facial para controle de acesso.
        </label>
      )}
      <Erro msg={erro} />
      {face && (
        <button
          className="btn-primary"
          disabled={busy || !consent}
          onClick={() =>
            run(async () => {
              await api(`/api/pessoas/${pessoaId}/face`, { body: { descritor: face.descritor, consentimento: consent } });
              setAberto(false);
              router.refresh();
            })
          }
        >
          Salvar rosto
        </button>
      )}
    </div>
  );
}

export function Restricao({ pessoaId, restrito }: { pessoaId: number; restrito: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const { busy, erro, run } = useAction();
  const enviar = (r: boolean) =>
    run(async () => {
      await api(`/api/pessoas/${pessoaId}/restricao`, { body: { restrito: r, motivo } });
      setAberto(false);
      router.refresh();
    });
  if (restrito)
    return (
      <button className="btn-ghost px-3 py-1.5" disabled={busy} onClick={() => enviar(false)}>
        <ShieldOff size={15} /> Remover restrição
      </button>
    );
  if (!aberto)
    return (
      <button className="btn-ghost px-3 py-1.5 text-red-700" onClick={() => setAberto(true)}>
        <AlertOctagon size={15} /> Marcar como restrito
      </button>
    );
  return (
    <form
      className="w-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(true);
      }}
    >
      <input className="input" placeholder="Motivo da restrição" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={5} />
      <Erro msg={erro} />
      <button className="btn-danger px-3 py-1.5" disabled={busy}>
        Confirmar restrição
      </button>
    </form>
  );
}

export function Excluir({ pessoaId }: { pessoaId: number }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const { busy, erro, run } = useAction();
  if (!aberto)
    return (
      <button className="btn-ghost px-3 py-1.5 text-red-700" onClick={() => setAberto(true)}>
        <Trash2 size={15} /> Excluir cadastro
      </button>
    );
  return (
    <form
      className="w-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await api(`/api/pessoas/${pessoaId}`, { method: "DELETE", body: { motivo } });
          router.push("/");
          router.refresh();
        });
      }}
    >
      <p className="text-sm text-red-700">A exclusão apaga foto, biometria e dados. Não pode ser desfeita.</p>
      <input className="input" placeholder="Motivo (ex.: pedido do titular - LGPD)" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={5} />
      <Erro msg={erro} />
      <button className="btn-danger px-3 py-1.5" disabled={busy}>
        Excluir definitivamente
      </button>
    </form>
  );
}
