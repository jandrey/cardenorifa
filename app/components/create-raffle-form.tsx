"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import type { CreateRaffleInput } from "@/app/actions";

export type TemplateOption = {
  id: string;
  name: string;
  isDefault: boolean;
};

export type DefaultPixOption = {
  pix: string;
  pixName: string;
  pixBank: string;
};

function maskDrawDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  let result = parts.join("/");
  if (digits.length > 8) result += ` às ${digits.slice(8, 10)}`;
  if (digits.length > 10) result += `:${digits.slice(10, 12)}`;
  return result;
}

export function CreateRaffleForm({
  pending,
  submitLabel = "Criar rifa",
  templates = [],
  defaultPix,
  onSubmit,
}: {
  pending?: boolean;
  submitLabel?: string;
  templates?: TemplateOption[];
  defaultPix?: DefaultPixOption | string;
  onSubmit: (data: CreateRaffleInput) => void;
}) {
  const [size, setSize] = useState<25 | 100>(25);
  const defaultTemplateId = templates.find((item) => item.isDefault)?.id ?? templates[0]?.id ?? "";
  const pixDefaults: DefaultPixOption =
    typeof defaultPix === "string"
      ? { pix: defaultPix, pixName: "", pixBank: "" }
      : {
          pix: defaultPix?.pix ?? "",
          pixName: defaultPix?.pixName ?? "",
          pixBank: defaultPix?.pixBank ?? "",
        };

  return (
    <form
      className="create-raffle-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const selectedTemplate = String(form.get("messageTemplateId") ?? "");
        onSubmit({
          title: String(form.get("title")),
          prize: String(form.get("prize") ?? ""),
          price: Number(form.get("price")),
          size,
          drawDate: String(form.get("drawDate") ?? ""),
          extraction: String(form.get("extraction") ?? "1º prêmio da Loteria Federal"),
          pix: String(form.get("pix") ?? ""),
          pixName: String(form.get("pixName") ?? ""),
          pixBank: String(form.get("pixBank") ?? ""),
          note: String(form.get("note") ?? ""),
          showAnimal: form.get("showAnimal") === "on",
          messageTemplateId: selectedTemplate || null,
        });
      }}
    >
      <div className="form-grid">
        <label className="field full">
          <span>Título</span>
          <input name="title" required minLength={2} maxLength={120} placeholder="Ex.: Rifa do fim de semana" autoFocus />
        </label>
        <label className="field full">
          <span>Prêmio</span>
          <textarea
            name="prize"
            rows={5}
            maxLength={2000}
            placeholder={"Ex.:\nR$ 500 no Pix\n+ 1 vale-compras\n\nEntrega no sábado"}
          />
          <small className="field-hint">Espaços e quebras de linha entram iguais na mensagem do WhatsApp.</small>
        </label>
        <label className="field">
          <span>Valor por número</span>
          <input name="price" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={5} required />
        </label>
        <label className="field">
          <span>Data do sorteio</span>
          <input
            name="drawDate"
            inputMode="numeric"
            placeholder="DD/MM/AAAA às HH:MM"
            maxLength={18}
            onInput={(event) => {
              event.currentTarget.value = maskDrawDate(event.currentTarget.value);
            }}
          />
        </label>
        <label className="field full">
          <span>Referência do sorteio</span>
          <input name="extraction" defaultValue="1º prêmio da Loteria Federal" maxLength={160} />
        </label>
        <label className="field full">
          <span>Chave Pix</span>
          <input name="pix" defaultValue={pixDefaults.pix} placeholder="CPF, e-mail, telefone ou chave aleatória" maxLength={180} />
        </label>
        <label className="field">
          <span>Nome no Pix</span>
          <input name="pixName" defaultValue={pixDefaults.pixName} placeholder="Opcional" maxLength={120} />
        </label>
        <label className="field">
          <span>Banco</span>
          <input name="pixBank" defaultValue={pixDefaults.pixBank} placeholder="Opcional" maxLength={120} />
        </label>
        {pixDefaults.pix ? (
          <small className="field-hint full">Pré-preenchido com o Pix padrão da conta. Pode alterar só nesta rifa.</small>
        ) : (
          <small className="field-hint full">Defina o Pix padrão em Templates para não digitar de novo.</small>
        )}
        <label className="field full">
          <span>Recado</span>
          <textarea name="note" rows={2} placeholder="Opcional" maxLength={2000} />
        </label>
        <label className="field full">
          <span>Template de mensagem</span>
          <select name="messageTemplateId" defaultValue={defaultTemplateId}>
            {!templates.length && <option value="">Padrão do sistema</option>}
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
                {template.isDefault ? " (padrão)" : ""}
              </option>
            ))}
          </select>
          <small className="field-hint">Esse template será copiado para a rifa e poderá ser ajustado depois.</small>
        </label>
      </div>

      <div className="setting-block">
        <span>Tamanho da cartela</span>
        <div className="segmented">
          <button type="button" aria-pressed={size === 25} onClick={() => setSize(25)}>
            25 bichos
          </button>
          <button type="button" aria-pressed={size === 100} onClick={() => setSize(100)}>
            100 dezenas
          </button>
        </div>
      </div>

      <label className="toggle">
        <input name="showAnimal" type="checkbox" defaultChecked />
        <i />
        <span>
          <b>Mostrar bicho</b>
          <small>Inclui emoji e nome na cartela de 25.</small>
        </span>
      </label>

      <button className="primary-button" type="submit" disabled={pending}>
        <Plus /> {submitLabel}
      </button>
    </form>
  );
}
