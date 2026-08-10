"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { adminUsers } from "@/db/schema";
import { createAdminSession, destroyAdminSession, verifyPassword } from "@/lib/auth";

export type LoginState = { message: string } | undefined;

export async function loginAction(_state: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = z.object({
    username: z.string().trim().min(1).max(60),
    password: z.string().min(1).max(200),
  }).safeParse({ username: formData.get("username"), password: formData.get("password") });

  if (!parsed.success) return { message: "Preencha usuário e senha." };
  const [admin] = await getDb().select().from(adminUsers).where(eq(adminUsers.username, parsed.data.username.toLowerCase())).limit(1);
  if (!admin || !verifyPassword(parsed.data.password, admin.passwordHash)) {
    return { message: "Usuário ou senha incorretos." };
  }

  await createAdminSession(admin.id);
  redirect("/?sucesso=login");
}

export async function logoutAction() {
  await destroyAdminSession();
  redirect("/login?sucesso=logout");
}
