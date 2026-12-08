import { redirect } from "next/navigation";
import { AuthCard, SetupForm } from "@/components/AuthForms";
import { hasUsers } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (hasUsers()) redirect("/login");
  return (
    <AuthCard title="Primeiro acesso" subtitle="Crie a conta do gestor. Depois você cadastra os porteiros.">
      <SetupForm />
    </AuthCard>
  );
}
