import { Dispositivos, Usuarios } from "@/components/Admin";
import { requireCtx } from "@/lib/auth";
import { db, getConfig, plain } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const ctx = await requireCtx("gestor");
  const usuarios = plain<Parameters<typeof Usuarios>[0]["usuarios"][number]>(
    db().prepare("SELECT id, nome, login, papel, ativo, criado_em FROM usuarios ORDER BY ativo DESC, nome").all(),
  );
  const dispositivos = plain<Parameters<typeof Dispositivos>[0]["dispositivos"][number]>(
    db().prepare("SELECT id, nome, aprovado, user_agent, criado_em, ultimo_uso FROM dispositivos ORDER BY aprovado, ultimo_uso DESC").all(),
  );
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Usuários e aparelhos</h1>
      <Usuarios usuarios={usuarios} meuId={ctx.user.id} />
      <Dispositivos dispositivos={dispositivos} atual={ctx.deviceId} exigir={getConfig("exigir_dispositivo") === "1"} />
    </div>
  );
}
