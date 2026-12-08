"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { api } from "@/lib/client";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 rounded-2xl bg-brand-50 p-3 text-brand-600">
            <ShieldCheck size={34} />
          </div>
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className="input pr-11" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600"
        aria-label={show ? "Ocultar senha" : "Mostrar senha"}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function LoginForm({ aviso }: { aviso?: string }) {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setBusy(true);
    try {
      await api("/api/auth/login", { body: { login, senha } });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {aviso && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</p>}
      <div>
        <label className="label" htmlFor="login">Usuário</label>
        <input id="login" className="input" autoComplete="username" autoCapitalize="none" value={login} onChange={(e) => setLogin(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="senha">Senha</label>
        <PasswordInput id="senha" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
      </div>
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      <button className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />} Entrar
      </button>
    </form>
  );
}

export function SetupForm() {
  const router = useRouter();
  const [f, setF] = useState({ local: "", nome: "", login: "", senha: "", confirma: "" });
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (f.senha !== f.confirma) return setErro("As senhas não conferem.");
    setBusy(true);
    try {
      await api("/api/auth/setup", { body: f });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setErro((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <div>
        <label className="label">Nome da sinagoga</label>
        <input className="input" placeholder="Ex.: Sinagoga da Comunidade" value={f.local} onChange={set("local")} required />
      </div>
      <div>
        <label className="label">Seu nome (gestor/diretoria)</label>
        <input className="input" value={f.nome} onChange={set("nome")} required />
      </div>
      <div>
        <label className="label">Usuário de acesso</label>
        <input className="input" autoCapitalize="none" value={f.login} onChange={set("login")} required />
      </div>
      <div>
        <label className="label">Senha (mín. 8, letras e números)</label>
        <PasswordInput autoComplete="new-password" value={f.senha} onChange={set("senha")} required />
      </div>
      <div>
        <label className="label">Confirme a senha</label>
        <PasswordInput autoComplete="new-password" value={f.confirma} onChange={set("confirma")} required />
      </div>
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      <button className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />} Criar conta do gestor
      </button>
    </form>
  );
}
