import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ sucesso?: string }> }) {
  if (await getCurrentAdmin()) redirect("/");
  const params = await searchParams;
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-mark">CR</div>
        <span>Área administrativa</span>
        <h1>Caderno de Rifas</h1>
        <p>Acesse o caderno, as rifas e os participantes em um só lugar.</p>
        <LoginForm initialToast={params.sucesso === "logout" ? "Sessão encerrada com segurança." : ""} />
        <small>O cadastro de novos administradores está desativado.</small>
      </section>
    </main>
  );
}
