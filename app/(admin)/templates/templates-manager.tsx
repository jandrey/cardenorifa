"use client";

import { Check, Plus, Star, Trash2, Wallet, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import type { MessageTemplate } from "@/db/schema";
import { applyDefaultPixToAllRaffles, saveDefaultPix } from "@/app/settings-actions";
import {
  createMessageTemplate,
  deleteMessageTemplate,
  setDefaultMessageTemplate,
  updateMessageTemplate,
} from "@/app/template-actions";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_KIND_LABELS,
  TEMPLATE_PLACEHOLDERS,
  type MessageKind,
} from "@/lib/message-templates";
import { ActionToast, ConfirmDialog, type ConfirmOptions, type ToastState } from "@/app/ui-feedback";

type Draft = {
  id?: string;
  name: string;
  complete: string;
  available: string;
  charge: string;
  result: string;
  isDefault: boolean;
};

type PixDraft = { pix: string; pixName: string; pixBank: string };

const emptyDraft = (): Draft => ({
  name: "",
  complete: DEFAULT_MESSAGE_TEMPLATES.complete,
  available: DEFAULT_MESSAGE_TEMPLATES.available,
  charge: DEFAULT_MESSAGE_TEMPLATES.charge,
  result: DEFAULT_MESSAGE_TEMPLATES.result,
  isDefault: false,
});

const emptyPix: PixDraft = { pix: "", pixName: "", pixBank: "" };

const KIND_KEYS = Object.keys(MESSAGE_KIND_LABELS) as MessageKind[];

function kindField(kind: MessageKind): keyof Pick<Draft, "complete" | "available" | "charge" | "result"> {
  return kind;
}

export function TemplatesManager({
  initialTemplates,
  initialDefaultPix,
}: {
  initialTemplates: MessageTemplate[];
  initialDefaultPix?: PixDraft;
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [defaultPix, setDefaultPix] = useState<PixDraft>(initialDefaultPix ?? emptyPix);
  const [pixDraft, setPixDraft] = useState<PixDraft>(initialDefaultPix ?? emptyPix);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [kind, setKind] = useState<MessageKind>("complete");
  const [toast, setToast] = useState<ToastState>(null);
  const [confirmation, setConfirmation] = useState<ConfirmOptions | null>(null);
  const [pending, startTransition] = useTransition();

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const placeholders = useMemo(
    () => TEMPLATE_PLACEHOLDERS.filter((item) => !item.kinds || item.kinds.includes(kind)),
    [kind],
  );

  const savePix = (applyToAllRaffles = false) => {
    startTransition(async () => {
      try {
        const result = await saveDefaultPix({ ...pixDraft, applyToAllRaffles });
        const next: PixDraft = {
          pix: result.settings?.defaultPix ?? pixDraft.pix.trim(),
          pixName: result.settings?.defaultPixName ?? pixDraft.pixName.trim(),
          pixBank: result.settings?.defaultPixBank ?? pixDraft.pixBank.trim(),
        };
        setDefaultPix(next);
        setPixDraft(next);
        if (applyToAllRaffles) {
          notify(
            result.appliedCount
              ? `Pix salvo e aplicado em ${result.appliedCount} rifa${result.appliedCount === 1 ? "" : "s"}.`
              : "Pix padrão salvo. Nenhuma rifa para atualizar.",
          );
        } else {
          notify("Pix padrão salvo. Novas rifas já nascem com esses dados.");
        }
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível salvar o Pix.", "error");
      }
    });
  };

  const applyPixToAll = () => {
    setConfirmation({
      title: "Aplicar Pix em todas as rifas?",
      description: defaultPix.pix
        ? "Chave, nome e banco padrão serão copiados para todas as rifas já criadas."
        : "Salve uma chave Pix padrão antes de aplicar.",
      confirmLabel: "Aplicar em todas",
      tone: "danger",
      onConfirm: () =>
        startTransition(async () => {
          try {
            const dirty =
              pixDraft.pix.trim() !== defaultPix.pix.trim() ||
              pixDraft.pixName.trim() !== defaultPix.pixName.trim() ||
              pixDraft.pixBank.trim() !== defaultPix.pixBank.trim();
            if (dirty) {
              const saved = await saveDefaultPix(pixDraft);
              const next: PixDraft = {
                pix: saved.settings?.defaultPix ?? pixDraft.pix.trim(),
                pixName: saved.settings?.defaultPixName ?? pixDraft.pixName.trim(),
                pixBank: saved.settings?.defaultPixBank ?? pixDraft.pixBank.trim(),
              };
              setDefaultPix(next);
              setPixDraft(next);
            }
            const result = await applyDefaultPixToAllRaffles();
            notify(
              result.appliedCount
                ? `Pix aplicado em ${result.appliedCount} rifa${result.appliedCount === 1 ? "" : "s"}.`
                : "Nenhuma rifa para atualizar.",
            );
          } catch (error) {
            notify(error instanceof Error ? error.message : "Não foi possível aplicar o Pix.", "error");
          }
        }),
    });
  };

  const openCreate = () => {
    setDraft({ ...emptyDraft(), isDefault: templates.length === 0 });
    setKind("complete");
  };

  const openEdit = (template: MessageTemplate) => {
    setDraft({
      id: template.id,
      name: template.name,
      complete: template.complete,
      available: template.available,
      charge: template.charge,
      result: template.result,
      isDefault: template.isDefault,
    });
    setKind("complete");
  };

  const insertPlaceholder = (token: string) => {
    setDraft((current) => {
      if (!current) return current;
      const key = kindField(kind);
      const value = current[key];
      const spacer = !value || value.endsWith("\n") || value.endsWith(" ") ? "" : " ";
      return { ...current, [key]: `${value}${spacer}${token}` };
    });
  };

  const save = () => {
    if (!draft) return;
    if (draft.name.trim().length < 2) return notify("Informe um nome para o template.", "error");
    startTransition(async () => {
      try {
        if (draft.id) {
          const updated = await updateMessageTemplate({
            id: draft.id,
            name: draft.name,
            complete: draft.complete,
            available: draft.available,
            charge: draft.charge,
            result: draft.result,
            isDefault: draft.isDefault,
          });
          setTemplates((current) =>
            current
              .map((item) => (item.id === updated.id ? updated : draft.isDefault ? { ...item, isDefault: false } : item))
              .sort((left, right) => left.name.localeCompare(right.name, "pt-BR")),
          );
          notify("Template atualizado.");
        } else {
          const created = await createMessageTemplate({
            name: draft.name,
            complete: draft.complete,
            available: draft.available,
            charge: draft.charge,
            result: draft.result,
            isDefault: draft.isDefault,
          });
          setTemplates((current) =>
            [...current.map((item) => (created.isDefault ? { ...item, isDefault: false } : item)), created].sort((left, right) =>
              left.name.localeCompare(right.name, "pt-BR"),
            ),
          );
          notify("Template criado.");
        }
        setDraft(null);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível salvar o template.", "error");
      }
    });
  };

  const makeDefault = (template: MessageTemplate) => {
    startTransition(async () => {
      try {
        await setDefaultMessageTemplate(template.id);
        setTemplates((current) => current.map((item) => ({ ...item, isDefault: item.id === template.id })));
        notify(`“${template.name}” definido como padrão das novas rifas.`);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível definir o padrão.", "error");
      }
    });
  };

  const remove = (template: MessageTemplate) => {
    setConfirmation({
      title: `Apagar “${template.name}”?`,
      description: "Rifas que já usam esse template mantêm a cópia salva nelas. Novas rifas usam o padrão restante.",
      confirmLabel: "Apagar template",
      tone: "danger",
      onConfirm: () =>
        startTransition(async () => {
          try {
            await deleteMessageTemplate(template.id);
            const next = templates.filter((item) => item.id !== template.id);
            if (template.isDefault && next[0]) next[0] = { ...next[0], isDefault: true };
            setTemplates(next);
            if (draft?.id === template.id) setDraft(null);
            notify("Template apagado.");
          } catch (error) {
            notify(error instanceof Error ? error.message : "Não foi possível apagar.", "error");
          }
        }),
    });
  };

  return (
    <main className="page-shell templates-page">
      <header className="page-hero">
        <div className="page-hero-copy">
          <span>Padrões</span>
          <h1>Templates</h1>
          <p>Pix e mensagens reutilizáveis para todas as rifas.</p>
        </div>
        <button className="page-hero-action" type="button" onClick={openCreate} disabled={pending}>
          <Plus /> Novo template
        </button>
      </header>

      <section className="defaults-stack">
        <article className="defaults-card">
          <div className="defaults-card-head">
            <Wallet aria-hidden />
            <div>
              <span>Conta</span>
              <h2>Pix padrão</h2>
            </div>
          </div>
          <p className="defaults-card-copy">Preenche novas rifas e aparece no bloco de Pix das mensagens.</p>
          <div className="defaults-pix-grid">
            <label className="field full">
              <span>Chave</span>
              <input
                value={pixDraft.pix}
                onChange={(event) => setPixDraft((current) => ({ ...current, pix: event.target.value }))}
                placeholder="CPF, e-mail, telefone ou chave aleatória"
                maxLength={180}
              />
            </label>
            <label className="field">
              <span>Nome</span>
              <input
                value={pixDraft.pixName}
                onChange={(event) => setPixDraft((current) => ({ ...current, pixName: event.target.value }))}
                placeholder="Opcional"
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>Banco</span>
              <input
                value={pixDraft.pixBank}
                onChange={(event) => setPixDraft((current) => ({ ...current, pixBank: event.target.value }))}
                placeholder="Opcional"
                maxLength={120}
              />
            </label>
          </div>
          <div className="defaults-card-actions">
            <button type="button" className="primary-button" onClick={() => savePix(false)} disabled={pending}>
              <Check /> Salvar Pix
            </button>
            <button type="button" className="secondary-button" onClick={applyPixToAll} disabled={pending || !pixDraft.pix.trim()}>
              Aplicar em todas
            </button>
          </div>
        </article>

        <section className="templates-section">
          <div className="templates-section-head">
            <div>
              <span>Mensagens</span>
              <h2>Biblioteca</h2>
            </div>
            <small>{templates.length} template{templates.length === 1 ? "" : "s"}</small>
          </div>

          <div className="templates-list" aria-live="polite">
            {templates.map((template) => (
              <article key={template.id} className={template.isDefault ? "template-card default" : "template-card"}>
                <button type="button" className="template-card-main" onClick={() => openEdit(template)}>
                  <span>
                    <b>{template.name}</b>
                    <small>{template.isDefault ? "Usado nas novas rifas" : "Toque para editar"}</small>
                  </span>
                  {template.isDefault && <em>Padrão</em>}
                </button>
                <div className="template-card-actions">
                  {!template.isDefault && (
                    <button type="button" onClick={() => makeDefault(template)} disabled={pending}>
                      <Star /> Padrão
                    </button>
                  )}
                  <button
                    type="button"
                    className="danger"
                    onClick={() => remove(template)}
                    disabled={pending}
                    aria-label={`Apagar ${template.name}`}
                  >
                    <Trash2 />
                  </button>
                </div>
              </article>
            ))}
            {!templates.length && (
              <div className="templates-empty">
                <h2>Nenhum template ainda</h2>
                <p>Crie o primeiro para usar como padrão nas próximas rifas.</p>
              </div>
            )}
          </div>
        </section>
      </section>

      {draft && <button type="button" className="scrim" aria-label="Fechar editor" onClick={() => setDraft(null)} />}

      <aside className={`sheet ${draft ? "open" : ""}`} aria-hidden={!draft}>
        {draft && (
          <div className="sheet-inner template-sheet">
            <div className="grab" />
            <div className="sheet-title">
              <div>
                <span>{draft.id ? "Editar" : "Novo"}</span>
                <h2>{draft.id ? draft.name || "Template" : "Criar template"}</h2>
                <p>Monte o texto do WhatsApp com variáveis. Cada tipo de mensagem tem seu próprio texto.</p>
              </div>
              <button type="button" className="icon-button" onClick={() => setDraft(null)} aria-label="Fechar editor">
                <X />
              </button>
            </div>

            <div className="template-sheet-meta">
              <label className="field">
                <span>Nome do template</span>
                <input
                  value={draft.name}
                  onChange={(event) => setDraft((current) => (current ? { ...current, name: event.target.value } : current))}
                  placeholder="Ex.: Divulgação semanal"
                  maxLength={120}
                />
              </label>
              <label className="toggle template-sheet-toggle">
                <input
                  type="checkbox"
                  checked={draft.isDefault}
                  onChange={(event) => setDraft((current) => (current ? { ...current, isDefault: event.target.checked } : current))}
                />
                <i />
                <span>
                  <b>Usar como padrão</b>
                  <small>Novas rifas já nascem com este template.</small>
                </span>
              </label>
            </div>

            <div className="template-kind-tabs" role="tablist" aria-label="Tipo de mensagem">
              {KIND_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={kind === key}
                  className={kind === key ? "active" : undefined}
                  onClick={() => setKind(key)}
                >
                  {MESSAGE_KIND_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="template-vars">
              <span>Inserir variável</span>
              <div className="template-vars-list">
                {placeholders.map((item) => (
                  <button key={item.token} type="button" title={item.token} onClick={() => insertPlaceholder(item.token)}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="template-composer">
              <span>Texto · {MESSAGE_KIND_LABELS[kind]}</span>
              <textarea
                value={draft[kindField(kind)]}
                onChange={(event) =>
                  setDraft((current) => (current ? { ...current, [kindField(kind)]: event.target.value } : current))
                }
                spellCheck={false}
              />
            </label>

            <div className="template-sheet-actions">
              <button type="button" className="secondary-button" onClick={() => setDraft(null)} disabled={pending}>
                Cancelar
              </button>
              <button type="button" className="primary-button" onClick={save} disabled={pending}>
                <Check /> Salvar template
              </button>
            </div>
          </div>
        )}
      </aside>

      <ConfirmDialog confirmation={confirmation} pending={pending} onClose={() => setConfirmation(null)} />
      <ActionToast toast={toast} />
    </main>
  );
}
