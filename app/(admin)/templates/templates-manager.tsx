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

const emptyDraft = (): Draft => ({
  name: "",
  complete: DEFAULT_MESSAGE_TEMPLATES.complete,
  available: DEFAULT_MESSAGE_TEMPLATES.available,
  charge: DEFAULT_MESSAGE_TEMPLATES.charge,
  result: DEFAULT_MESSAGE_TEMPLATES.result,
  isDefault: false,
});

export function TemplatesManager({
  initialTemplates,
  initialDefaultPix = "",
}: {
  initialTemplates: MessageTemplate[];
  initialDefaultPix?: string;
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [defaultPix, setDefaultPix] = useState(initialDefaultPix);
  const [pixDraft, setPixDraft] = useState(initialDefaultPix);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [kind, setKind] = useState<MessageKind>("complete");
  const [toast, setToast] = useState<ToastState>(null);
  const [confirmation, setConfirmation] = useState<ConfirmOptions | null>(null);
  const [pending, startTransition] = useTransition();

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const savePix = (applyToAllRaffles = false) => {
    startTransition(async () => {
      try {
        const result = await saveDefaultPix({ pix: pixDraft, applyToAllRaffles });
        setDefaultPix(result.settings?.defaultPix ?? pixDraft.trim());
        setPixDraft(result.settings?.defaultPix ?? pixDraft.trim());
        if (applyToAllRaffles) {
          notify(
            result.appliedCount
              ? `Pix salvo e aplicado em ${result.appliedCount} rifa${result.appliedCount === 1 ? "" : "s"}.`
              : "Pix padrão salvo. Nenhuma rifa para atualizar.",
          );
        } else {
          notify("Chave Pix padrão salva. Novas rifas já nascem com ela.");
        }
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível salvar o Pix.", "error");
      }
    });
  };

  const applyPixToAll = () => {
    setConfirmation({
      title: "Aplicar Pix em todas as rifas?",
      description: defaultPix
        ? `A chave “${defaultPix}” será copiada para todas as rifas já criadas, substituindo a chave atual de cada uma.`
        : "Salve uma chave Pix padrão antes de aplicar.",
      confirmLabel: "Aplicar em todas",
      tone: "danger",
      onConfirm: () =>
        startTransition(async () => {
          try {
            if (pixDraft.trim() !== defaultPix.trim()) {
              await saveDefaultPix({ pix: pixDraft });
              setDefaultPix(pixDraft.trim());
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

  const kindKey = kind === "complete" ? "complete" : kind === "available" ? "available" : kind === "charge" ? "charge" : "result";
  const placeholders = useMemo(
    () => TEMPLATE_PLACEHOLDERS.filter((item) => !item.kinds || item.kinds.includes(kind)),
    [kind],
  );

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
    <main className="page-shell">
      <header className="page-hero">
        <div className="page-hero-copy">
          <span>Padrões</span>
          <h1>Templates</h1>
          <p>Mensagens e chave Pix padrão para não repetir em cada rifa.</p>
        </div>
        <button className="page-hero-action" type="button" onClick={openCreate} disabled={pending}>
          <Plus /> Novo template
        </button>
      </header>

      <section className="default-pix-card">
        <div className="default-pix-card-head">
          <Wallet aria-hidden />
          <div>
            <span>Conta</span>
            <h2>Chave Pix padrão</h2>
            <p>Usada automaticamente ao criar rifas. Também pode aplicar nas que já existem.</p>
          </div>
        </div>
        <label className="field">
          <span>Chave Pix</span>
          <input
            value={pixDraft}
            onChange={(event) => setPixDraft(event.target.value)}
            placeholder="CPF, e-mail, telefone ou chave aleatória"
            maxLength={180}
          />
        </label>
        <div className="default-pix-actions">
          <button type="button" className="primary-button" onClick={() => savePix(false)} disabled={pending}>
            <Check /> Salvar padrão
          </button>
          <button type="button" className="secondary-button" onClick={applyPixToAll} disabled={pending || !pixDraft.trim()}>
            Aplicar em todas as rifas
          </button>
        </div>
      </section>

      <section className="templates-layout">
        <div className="templates-list" aria-live="polite">
          {templates.map((template) => (
            <article key={template.id} className={template.isDefault ? "template-card default" : "template-card"}>
              <button type="button" className="template-card-main" onClick={() => openEdit(template)}>
                <span>
                  <b>{template.name}</b>
                  <small>{template.isDefault ? "Padrão das novas rifas" : "Disponível para reutilizar"}</small>
                </span>
                {template.isDefault && <em>Padrão</em>}
              </button>
              <div className="template-card-actions">
                {!template.isDefault && (
                  <button type="button" onClick={() => makeDefault(template)} disabled={pending}>
                    <Star /> Tornar padrão
                  </button>
                )}
                <button type="button" className="danger" onClick={() => remove(template)} disabled={pending} aria-label={`Apagar ${template.name}`}>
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

        {draft && (
          <aside className="template-editor-panel">
            <div className="template-editor-panel-head">
              <div>
                <span>{draft.id ? "Editar" : "Novo"}</span>
                <h2>{draft.id ? "Template central" : "Criar template"}</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setDraft(null)} aria-label="Fechar editor">
                <X />
              </button>
            </div>

            <label className="field">
              <span>Nome</span>
              <input
                value={draft.name}
                onChange={(event) => setDraft((current) => (current ? { ...current, name: event.target.value } : current))}
                placeholder="Ex.: Divulgação semanal"
                maxLength={120}
              />
            </label>

            <label className="toggle">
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

            <div className="format-chips">
              {(Object.keys(MESSAGE_KIND_LABELS) as MessageKind[]).map((key) => (
                <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}>
                  {MESSAGE_KIND_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="template-placeholder-list">
              {placeholders.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  title={item.label}
                  onClick={() =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            [kindKey]: `${current[kindKey]}${current[kindKey].endsWith("\n") || !current[kindKey] ? "" : " "}${item.token}`,
                          }
                        : current,
                    )
                  }
                >
                  {item.token}
                </button>
              ))}
            </div>

            <label className="template-editor">
              <span>Texto · {MESSAGE_KIND_LABELS[kind]}</span>
              <textarea
                value={draft[kindKey]}
                onChange={(event) => setDraft((current) => (current ? { ...current, [kindKey]: event.target.value } : current))}
              />
            </label>

            <div className="template-actions">
              <button type="button" className="secondary-button" onClick={() => setDraft(null)} disabled={pending}>
                Cancelar
              </button>
              <button type="button" className="primary-button" onClick={save} disabled={pending}>
                <Check /> Salvar template
              </button>
            </div>
          </aside>
        )}
      </section>

      <ConfirmDialog confirmation={confirmation} pending={pending} onClose={() => setConfirmation(null)} />
      <ActionToast toast={toast} />
    </main>
  );
}
