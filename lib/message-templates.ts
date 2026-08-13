export type MessageKind = "complete" | "available" | "charge" | "result";

export const MESSAGE_KIND_LABELS: Record<MessageKind, string> = {
  complete: "Lista completa",
  available: "Só os livres",
  charge: "Cobrança",
  result: "Resultado",
};

export const DEFAULT_MESSAGE_TEMPLATES: Record<MessageKind, string> = {
  complete: `🎟️ *{{titulo}}*

{{premio_bloco}}

{{lista_numeros}}

💰 Valor: *{{valor}}* por {{unidade}}
{{data_sorteio_bloco}}
{{extracao_bloco}}
{{pix_bloco}}
{{recado}}`,
  available: `🎟️ *{{titulo}}*

✨ *{{qtd_livres}} disponíveis*
{{numeros_livres}}

{{premio_bloco}}

💰 Valor: *{{valor}}* por {{unidade}}
{{data_sorteio_bloco}}
{{extracao_bloco}}
{{pix_bloco}}
{{recado}}`,
  charge: `🎟️ *{{titulo}}*

⏳ *Pagamentos pendentes*
{{lista_cobranca}}
{{pix_bloco}}`,
  result: `🎟️ *{{titulo}}*

🏆 Resultado: *{{resultado}}*
Dezena {{dezena}} · Grupo {{grupo}} {{bicho}}

🎟️ Número sorteado: *{{numero_sorteado}}*
{{ganhador_bloco}}`,
};

export const TEMPLATE_PLACEHOLDERS: Array<{ token: string; label: string; kinds?: MessageKind[] }> = [
  { token: "{{titulo}}", label: "Título da rifa" },
  { token: "{{premio}}", label: "Texto do prêmio (como digitado)" },
  { token: "{{premio_bloco}}", label: "Bloco do prêmio com emoji" },
  { token: "{{valor}}", label: "Valor formatado" },
  { token: "{{unidade}}", label: "bicho ou número" },
  { token: "{{tamanho}}", label: "25 ou 100" },
  { token: "{{data_sorteio}}", label: "Data do sorteio" },
  { token: "{{data_sorteio_bloco}}", label: "Linha da data (só se preenchida)" },
  { token: "{{extracao}}", label: "Referência do sorteio" },
  { token: "{{extracao_bloco}}", label: "Linha da referência" },
  { token: "{{pix}}", label: "Chave Pix" },
  { token: "{{pix_nome}}", label: "Nome do recebedor Pix" },
  { token: "{{pix_banco}}", label: "Banco do Pix" },
  { token: "{{pix_bloco}}", label: "Bloco completo do Pix" },
  { token: "{{recado}}", label: "Recado" },
  { token: "{{lista_numeros}}", label: "Lista completa da cartela", kinds: ["complete"] },
  { token: "{{numeros_livres}}", label: "Números ainda livres", kinds: ["available"] },
  { token: "{{qtd_livres}}", label: "Quantidade de livres", kinds: ["available"] },
  { token: "{{lista_cobranca}}", label: "Pendências por comprador", kinds: ["charge"] },
  { token: "{{resultado}}", label: "Milhar digitada", kinds: ["result"] },
  { token: "{{dezena}}", label: "Dezena do resultado", kinds: ["result"] },
  { token: "{{grupo}}", label: "Grupo do bicho", kinds: ["result"] },
  { token: "{{bicho}}", label: "Emoji + nome do bicho", kinds: ["result"] },
  { token: "{{numero_sorteado}}", label: "Número sorteado na cartela", kinds: ["result"] },
  { token: "{{ganhador}}", label: "Nome do ganhador", kinds: ["result"] },
  { token: "{{ganhador_bloco}}", label: "Linha do ganhador", kinds: ["result"] },
];

export type MessageTemplateFields = {
  messageTemplateComplete: string;
  messageTemplateAvailable: string;
  messageTemplateCharge: string;
  messageTemplateResult: string;
};

export function templateFieldForKind(kind: MessageKind): keyof MessageTemplateFields {
  if (kind === "complete") return "messageTemplateComplete";
  if (kind === "available") return "messageTemplateAvailable";
  if (kind === "charge") return "messageTemplateCharge";
  return "messageTemplateResult";
}

export function resolveTemplate(kind: MessageKind, fields: Partial<MessageTemplateFields>) {
  const custom = fields[templateFieldForKind(kind)]?.trim();
  return custom || DEFAULT_MESSAGE_TEMPLATES[kind];
}

function cleanupMessage(value: string) {
  return value
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
}

const KEYCAP_DIGITS: Record<string, string> = {
  "0": "0️⃣",
  "1": "1️⃣",
  "2": "2️⃣",
  "3": "3️⃣",
  "4": "4️⃣",
  "5": "5️⃣",
  "6": "6️⃣",
  "7": "7️⃣",
  "8": "8️⃣",
  "9": "9️⃣",
};

/** Formata 1 → 0️⃣1️⃣, 25 → 2️⃣5️⃣, 0 → 0️⃣0️⃣ */
export function toEmojiDigits(number: number, digits = 2) {
  return String(number)
    .padStart(digits, "0")
    .split("")
    .map((digit) => KEYCAP_DIGITS[digit] ?? digit)
    .join("");
}

/** Ordem da cartela: 25 → 1..25; 100 → 1..99, 0 (termina em 00). */
export function raffleNumberSequence(size: 25 | 100 | number) {
  if (size === 25) return Array.from({ length: 25 }, (_, index) => index + 1);
  return [...Array.from({ length: 99 }, (_, index) => index + 1), 0];
}

export function renderMessageTemplate(template: string, variables: Record<string, string>) {
  const rendered = Object.entries(variables).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value ?? ""),
    template,
  );
  return cleanupMessage(rendered);
}

export function formatPixBlock(input: { pix: string; pixName?: string; pixBank?: string }) {
  const pix = input.pix.trim();
  if (!pix) return "";
  const lines = [`💠 PIX: *${pix}*`];
  const name = input.pixName?.trim();
  const bank = input.pixBank?.trim();
  if (name) lines.push(`👤 Nome: *${name}*`);
  if (bank) lines.push(`🏦 Banco: *${bank}*`);
  return lines.join("\n");
}

export function buildMessageVariables(input: {
  title: string;
  prize: string;
  priceLabel: string;
  unitLabel: string;
  size: number;
  drawDate: string;
  extraction: string;
  pix: string;
  pixName?: string;
  pixBank?: string;
  note: string;
  numberList: string;
  availableList: string;
  availableCount: number;
  chargeList: string;
  resultDigits?: string;
  dozen?: string;
  group?: string;
  animalLabel?: string;
  winningNumberLabel?: string;
  winnerName?: string;
}) {
  const prize = input.prize.trimEnd();
  const pixName = input.pixName?.trim() ?? "";
  const pixBank = input.pixBank?.trim() ?? "";
  return {
    titulo: input.title.toUpperCase(),
    premio: prize,
    premio_bloco: prize ? `🎁 Prêmio:\n${prize}` : "",
    valor: input.priceLabel,
    unidade: input.unitLabel,
    tamanho: String(input.size),
    data_sorteio: input.drawDate,
    data_sorteio_bloco: input.drawDate ? `📅 Sorteio: ${input.drawDate}` : "",
    extracao: input.extraction,
    extracao_bloco: input.extraction ? `🏆 ${input.extraction}` : "",
    pix: input.pix,
    pix_nome: pixName,
    pix_banco: pixBank,
    pix_bloco: formatPixBlock({ pix: input.pix, pixName, pixBank }),
    recado: input.note,
    lista_numeros: input.numberList,
    numeros_livres: input.availableList || "Cartela completa! 🔥",
    qtd_livres: String(input.availableCount),
    lista_cobranca: input.chargeList || "Tudo pago por aqui ✅",
    resultado: input.resultDigits ?? "",
    dezena: input.dozen ?? "",
    grupo: input.group ?? "",
    bicho: input.animalLabel ?? "",
    numero_sorteado: input.winningNumberLabel ?? "",
    ganhador: input.winnerName ?? "",
    ganhador_bloco: input.winnerName
      ? `🎉 Ganhador(a): *${input.winnerName}*`
      : input.resultDigits
        ? "Número não vendido — ninguém levou."
        : "",
  };
}
