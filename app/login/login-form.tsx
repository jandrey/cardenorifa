"use client";

import { LockKeyhole, LogIn, UserRound } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { loginAction } from "@/app/auth-actions";
import { ActionToast, type ToastState } from "@/app/ui-feedback";

export function LoginForm({ initialToast }: { initialToast: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [toast, setToast] = useState<ToastState>(initialToast ? { message: initialToast } : null);
  useEffect(() => {
    if (!initialToast) return;
    const timeout = window.setTimeout(() => setToast(null), 2800);
    window.history.replaceState(null, "", "/login");
    return () => window.clearTimeout(timeout);
  }, [initialToast]);
  return (
    <>
      <form action={action} className="login-form">
        <label><span>Usuário</span><div><UserRound /><input name="username" autoComplete="username" required autoFocus /></div></label>
        <label><span>Senha</span><div><LockKeyhole /><input name="password" type="password" autoComplete="current-password" required /></div></label>
        {state?.message && <p className="login-error" role="alert">{state.message}</p>}
        <button disabled={pending}><LogIn /> {pending ? "Entrando…" : "Entrar"}</button>
      </form>
      <ActionToast toast={toast} />
    </>
  );
}
