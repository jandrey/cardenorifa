"use client";

import { LayoutGrid, LogOut, MessageSquareText, Ticket, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/auth-actions";

const links = [
  { href: "/", label: "Caderno", icon: LayoutGrid, match: (path: string) => path === "/" },
  { href: "/rifas", label: "Rifas", icon: Ticket, match: (path: string) => path.startsWith("/rifas") },
  {
    href: "/participantes",
    label: "Participantes",
    icon: UsersRound,
    match: (path: string) => path.startsWith("/participantes"),
  },
  {
    href: "/templates",
    label: "Templates",
    icon: MessageSquareText,
    match: (path: string) => path.startsWith("/templates"),
  },
] as const;

export function AppNav({ adminName }: { adminName: string }) {
  const pathname = usePathname();

  return (
    <>
      <header className="app-nav">
        <div className="app-nav-inner">
          <Link href="/" className="app-brand" aria-label="Caderno de Rifas">
            <span className="app-brand-mark">CR</span>
            <span className="app-brand-copy">
              <strong>Caderno de Rifas</strong>
              <small>Controle de vendas e pagamentos</small>
            </span>
          </Link>

          <div className="app-nav-right">
            <nav className="app-nav-links" aria-label="Navegação principal">
              {links.map((link) => {
                const Icon = link.icon;
                const active = link.match(pathname);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={active ? "app-nav-link active" : "app-nav-link"}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon aria-hidden />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="app-nav-session">
              <span>
                <small>Conectado</small>
                <b>{adminName}</b>
              </span>
              <form action={logoutAction}>
                <button type="submit" aria-label="Sair da conta">
                  <LogOut />
                  <span>Sair</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      <nav className="app-bottom-nav" aria-label="Atalhos">
        {links.map((link) => {
          const Icon = link.icon;
          const active = link.match(pathname);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? "app-bottom-link active" : "app-bottom-link"}
              aria-current={active ? "page" : undefined}
            >
              <Icon aria-hidden />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
