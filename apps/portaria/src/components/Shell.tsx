"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ClipboardList,
  History,
  Home,
  LogOut,
  Menu,
  ScanFace,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { Papel } from "@/lib/format";
import { PAPEIS } from "@/lib/format";

const NAV: { href: string; label: string; icon: typeof Home; min: Papel }[] = [
  { href: "/", label: "Portaria", icon: Home, min: "porteiro" },
  { href: "/facial", label: "Busca facial", icon: ScanFace, min: "porteiro" },
  { href: "/pessoas/nova", label: "Novo cadastro", icon: UserPlus, min: "porteiro" },
  { href: "/historico", label: "Histórico", icon: History, min: "supervisor" },
  { href: "/auditoria", label: "Auditoria", icon: ClipboardList, min: "gestor" },
  { href: "/usuarios", label: "Usuários e aparelhos", icon: Users, min: "gestor" },
  { href: "/config", label: "Configurações", icon: Settings, min: "gestor" },
];
const RANK: Record<Papel, number> = { porteiro: 1, supervisor: 2, gestor: 3 };

type Props = {
  user: { nome: string; papel: Papel };
  local: string;
  inatividadeMin: number;
  children: React.ReactNode;
};

export default function Shell({ user, local, inatividadeMin, children }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);

  // Proteções no navegador: sem copiar, sem menu de contexto, sem imprimir/salvar pelo atalho.
  useEffect(() => {
    const block = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      e.preventDefault();
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase())) e.preventDefault();
    };
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      document.removeEventListener("keydown", keys);
    };
  }, []);

  // Bloqueio por inatividade: a tela não fica aberta com dados se o porteiro sair.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        window.location.href = "/login?inativo=1";
      }, inatividadeMin * 60 * 1000);
    };
    const evs = ["pointerdown", "keydown", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      evs.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [inatividadeMin]);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  const items = NAV.filter((n) => RANK[user.papel] >= RANK[n.min]);
  const nav = (
    <nav className="flex flex-1 flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${
              active ? "bg-white/15 text-white" : "text-brand-100 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon size={19} /> {label}
          </Link>
        );
      })}
    </nav>
  );

  const side = (
    <div className="flex h-full flex-col gap-6 bg-brand-900 p-4">
      <div className="flex items-center gap-2.5 px-1 pt-1 text-white">
        <ShieldCheck size={28} className="text-emerald-300" />
        <div className="leading-tight">
          <div className="text-lg font-bold">Portaria Segura</div>
          <div className="text-xs text-brand-100/80">{local}</div>
        </div>
      </div>
      {nav}
      <div className="rounded-xl bg-white/10 p-3 text-sm text-white">
        <div className="font-semibold">{user.nome}</div>
        <div className="text-xs text-brand-100/80">{PAPEIS[user.papel]}</div>
        <button onClick={sair} className="mt-2 flex items-center gap-2 text-xs text-brand-100 hover:text-white">
          <LogOut size={14} /> Sair
        </button>
      </div>
    </div>
  );

  return (
    <div className="area-sistema protegido flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">{side}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72">{side}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-1.5 hover:bg-slate-100" aria-label="Menu">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
          <ShieldCheck size={22} className="text-brand-600" />
          <span className="font-bold">Portaria Segura</span>
          <span className="ml-auto truncate text-xs text-slate-500">{user.nome}</span>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
      <Watermark nome={user.nome} />
    </div>
  );
}

/** Marca d'água com operador e horário: se alguém fotografar a tela, dá para saber quem e quando. */
function Watermark({ nome }: { nome: string }) {
  const [stamp, setStamp] = useState("");
  useEffect(() => {
    const upd = () =>
      setStamp(
        new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
      );
    upd();
    const t = setInterval(upd, 30_000);
    return () => clearInterval(t);
  }, []);
  const text = `${nome} · ${stamp} · uso restrito`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='0' y='120' transform='rotate(-24 180 100)' font-family='sans-serif' font-size='15' fill='rgba(15,23,42,0.07)'>${text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")}</text></svg>`;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-50"
      style={{ backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` }}
    />
  );
}
