import { AppNav } from "@/app/components/app-nav";
import { requireAdmin } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <div className="admin-frame">
      <div className="admin-atmosphere" aria-hidden />
      <AppNav adminName={admin.displayName} />
      <div className="admin-content">{children}</div>
    </div>
  );
}
