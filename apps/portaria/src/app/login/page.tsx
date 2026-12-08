import { redirect } from "next/navigation";
import { AuthCard, LoginForm } from "@/components/AuthForms";
import { getCtx, hasUsers } from "@/lib/auth";
import { getConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  if (!hasUsers()) redirect("/configurar");
  if (await getCtx()) redirect("/");
  const sp = await searchParams;
  const aviso = sp.inativo ? "Sessão encerrada por inatividade." : sp.expirou ? "Sua sessão expirou. Entre novamente." : undefined;
  return (
    <AuthCard title="Portaria Segura" subtitle={getConfig("nome_local")}>
      <LoginForm aviso={aviso} />
      <p className="mt-6 text-center text-xs text-slate-400">Acesso restrito e monitorado. Todas as consultas ficam registradas.</p>
    </AuthCard>
  );
}
