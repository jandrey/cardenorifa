import { ensureAppSettings } from "@/app/settings-actions";
import { ensureDefaultMessageTemplate } from "@/app/template-actions";
import { requireAdmin } from "@/lib/auth";
import { TemplatesManager } from "./templates-manager";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  await requireAdmin();
  const [templates, settings] = await Promise.all([ensureDefaultMessageTemplate(), ensureAppSettings()]);
  return <TemplatesManager initialTemplates={templates} initialDefaultPix={settings.defaultPix} />;
}
