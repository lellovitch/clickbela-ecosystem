import { Config } from "@/components/Admin";
import { requireCtx } from "@/lib/auth";
import { DEFAULT_CONFIG, getConfig, type ConfigKey } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
  await requireCtx("gestor");
  const keys = Object.keys(DEFAULT_CONFIG).filter((k) => k !== "ultima_limpeza") as ConfigKey[];
  const cfg = Object.fromEntries(keys.map((k) => [k, getConfig(k)]));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Configurações</h1>
      <Config inicial={cfg} />
    </div>
  );
}
