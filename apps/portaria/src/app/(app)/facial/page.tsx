import FacialBusca from "@/components/FacialBusca";
import { requireCtx } from "@/lib/auth";
import { getConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function FacialPage() {
  await requireCtx();
  return <FacialBusca liveness={getConfig("prova_de_vida") === "1"} />;
}
