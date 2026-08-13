"use client";

import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Menu,
  MessageSquareText,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  TicketCheck,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import type { Customer, Raffle, Ticket } from "@/db/schema";
import { CreateRaffleForm, type DefaultPixOption, type TemplateOption } from "@/app/components/create-raffle-form";
import { saveDefaultPix } from "@/app/settings-actions";
import { applyMessageTemplateToRaffle } from "@/app/template-actions";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_KIND_LABELS,
  TEMPLATE_PLACEHOLDERS,
  buildMessageVariables,
  raffleNumberSequence,
  renderMessageTemplate,
  resolveTemplate,
  toEmojiDigits,
  type MessageKind,
} from "@/lib/message-templates";
import {
  createRaffle,
  createCustomer,
  deleteCustomer,
  deleteRaffle,
  markTicketsPaid,
  releaseTickets,
  saveMessageTemplates,
  saveRaffleResult,
  saveTickets,
  updateRaffle,
  type CreateRaffleInput,
} from "./actions";
import { ActionToast, ConfirmDialog, setFlashToast, takeFlashToast, type ConfirmOptions, type RequestConfirm, type ToastState } from "./ui-feedback";

const animals = [
  ["Avestruz", "🦩"], ["Águia", "🦅"], ["Burro", "🐴"], ["Borboleta", "🦋"],
  ["Cachorro", "🐕"], ["Cabra", "🐐"], ["Carneiro", "🐏"], ["Camelo", "🐫"],
  ["Cobra", "🐍"], ["Coelho", "🐇"], ["Cavalo", "🐎"], ["Elefante", "🐘"],
  ["Galo", "🐓"], ["Gato", "🐈"], ["Jacaré", "🐊"], ["Leão", "🦁"],
  ["Macaco", "🐒"], ["Porco", "🐖"], ["Pavão", "🦚"], ["Peru", "🦃"],
  ["Touro", "🐂"], ["Tigre", "🐅"], ["Urso", "🐻"], ["Veado", "🦌"], ["Vaca", "🐄"],
] as const;

type Tab = "numbers" | "message";
type RunAction = <T>(job: () => Promise<T>, success: string, after?: (result: T) => void) => void;

function mergeTickets(current: Ticket[], saved: Ticket[]) {
  const merged = new Map(current.map((ticket) => [ticket.number, ticket]));
  saved.forEach((ticket) => merged.set(ticket.number, ticket));
  return [...merged.values()].sort((left, right) => left.number - right.number);
}

function currency(value: number | string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
}

function ticketLabel(size: number, number: number) {
  return size === 100 ? String(number).padStart(2, "0") : String(number).padStart(2, "0");
}

function animalFor(size: number, number: number) {
  const group = size === 25 ? number : number === 0 ? 25 : Math.ceil(number / 4);
  return { group, name: animals[group - 1][0], emoji: animals[group - 1][1] };
}

function parseNumbers(input: string, size: number) {
  const selected = new Set<number>();
  input.split(/[,;\s]+/).filter(Boolean).forEach((part) => {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      for (let number = Math.min(start, end); number <= Math.max(start, end); number += 1) selected.add(number);
    } else if (/^\d+$/.test(part)) selected.add(Number(part));
  });
  const min = size === 25 ? 1 : 0;
  const max = size === 25 ? 25 : 99;
  return [...selected].filter((number) => number >= min && number <= max);
}

function maskNumberEntry(value: string) {
  return value.replace(/[^\d,;\-\s]/g, "").replace(/\s{2,}/g, " ").slice(0, 80);
}

function maskPhoneEntry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function maskDrawDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  let result = parts.join("/");
  if (digits.length > 8) result += ` às ${digits.slice(8, 10)}`;
  if (digits.length > 10) result += `:${digits.slice(10, 12)}`;
  return result;
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

function formatPhone(phone: string) {
  if (phone.length === 11) return phone.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (phone.length === 10) return phone.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return phone;
}

export function RaffleDashboard({
  raffles: initialRaffles,
  raffle: initialRaffle,
  tickets: initialTickets,
  customers: initialCustomers,
  templates = [],
  defaultPix,
}: {
  raffles: Raffle[];
  raffle: Raffle;
  tickets: Ticket[];
  customers: Customer[];
  templates?: TemplateOption[];
  defaultPix?: DefaultPixOption;
}) {
  const pixDefaults: DefaultPixOption = defaultPix ?? { pix: "", pixName: "", pixBank: "" };
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [raffles, setRaffles] = useState(initialRaffles);
  const [raffle, setRaffle] = useState(initialRaffle);
  const [tickets, setTickets] = useState(initialTickets);
  const [customers, setCustomers] = useState(initialCustomers);
  const [tab, setTab] = useState<Tab>("numbers");
  const [messageKind, setMessageKind] = useState<MessageKind>("complete");
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [templateDrafts, setTemplateDrafts] = useState({
    complete: resolveTemplate("complete", initialRaffle),
    available: resolveTemplate("available", initialRaffle),
    charge: resolveTemplate("charge", initialRaffle),
    result: resolveTemplate("result", initialRaffle),
  });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [sheet, setSheet] = useState<"ticket" | "settings" | "raffles" | "create" | "customers" | null>(null);
  const [openNumber, setOpenNumber] = useState<number | null>(null);
  const [buyer, setBuyer] = useState("");
  const [ticketCustomerId, setTicketCustomerId] = useState("");
  const [quickNumbers, setQuickNumbers] = useState("");
  const [quickBuyer, setQuickBuyer] = useState("");
  const [quickCustomerId, setQuickCustomerId] = useState("");
  const [batchBuyer, setBatchBuyer] = useState("");
  const [batchCustomerId, setBatchCustomerId] = useState("");
  const [drawNumber, setDrawNumber] = useState(initialRaffle.drawResult);
  const [toast, setToast] = useState<ToastState>(null);
  const [confirmation, setConfirmation] = useState<ConfirmOptions | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const longPressStart = useRef<{ x: number; y: number } | null>(null);
  const suppressTicketClick = useRef<{ number: number; until: number } | null>(null);

  const ticketMap = useMemo(() => new Map(tickets.map((ticket) => [ticket.number, ticket])), [tickets]);
  const numbers = useMemo(() => raffleNumberSequence(raffle.size), [raffle.size]);
  const paid = tickets.filter((ticket) => ticket.status === "paid").length;
  const reserved = tickets.length - paid;
  const available = raffle.size - tickets.length;
  const cash = paid * Number(raffle.price);
  const recentRaffles = raffles.slice(0, 4);

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const url = new URL(window.location.href);
    const success = url.searchParams.get("sucesso");
    const message = takeFlashToast() || (success === "login" ? "Login realizado com sucesso." : "");
    if (!message) return;
    const showTimeout = window.setTimeout(() => setToast({ message, tone: "success" }), 0);
    const hideTimeout = window.setTimeout(() => setToast(null), 2800);
    if (success) {
      url.searchParams.delete("sucesso");
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
    return () => { window.clearTimeout(showTimeout); window.clearTimeout(hideTimeout); };
  }, []);

  const requestConfirm: RequestConfirm = (options) => setConfirmation(options);

  const run: RunAction = (job, success, after) => {
    startTransition(async () => {
      try {
        const result = await job();
        after?.(result);
        notify(success);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível salvar.", "error");
      }
    });
  };

  const createNewRaffle = (data: CreateRaffleInput) => {
    startTransition(async () => {
      try {
        const id = await createRaffle(data);
        setSheet(null);
        setFlashToast("Rifa criada. Revise os detalhes se precisar.");
        router.replace(`/?rifa=${id}`);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Não foi possível criar a rifa.", "error");
      }
    });
  };

  const openTicket = (number: number) => {
    if (selectionMode) {
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(number)) next.delete(number);
        else next.add(number);
        return next;
      });
      return;
    }
    setOpenNumber(number);
    setBuyer(ticketMap.get(number)?.buyerName ?? "");
    setTicketCustomerId(ticketMap.get(number)?.customerId ?? "");
    setSheet("ticket");
  };

  const cancelLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    longPressStart.current = null;
  };

  const startLongPress = (number: number, x: number, y: number) => {
    if (selectionMode) return;
    cancelLongPress();
    longPressStart.current = { x, y };
    longPressTimer.current = window.setTimeout(() => {
      suppressTicketClick.current = { number, until: Date.now() + 900 };
      setSelectionMode(true);
      setSelected((current) => new Set(current).add(number));
      navigator.vibrate?.(20);
      longPressTimer.current = null;
      longPressStart.current = null;
    }, 450);
  };

  const startTicketTouch = (number: number, touches: React.TouchList) => {
    const touch = touches.item(0);
    if (touch) startLongPress(number, touch.clientX, touch.clientY);
  };

  const moveTicketTouch = (touches: React.TouchList) => {
    const touch = touches.item(0);
    if (touch) moveLongPress(touch.clientX, touch.clientY);
  };

  const moveLongPress = (x: number, y: number) => {
    const start = longPressStart.current;
    if (start && Math.hypot(x - start.x, y - start.y) > 10) cancelLongPress();
  };

  const handleTicketClick = (number: number) => {
    const suppressed = suppressTicketClick.current;
    if (suppressed?.number === number && Date.now() <= suppressed.until) {
      suppressTicketClick.current = null;
      return;
    }
    suppressTicketClick.current = null;
    openTicket(number);
  };

  const submitTicket = (status: "reserved" | "paid") => {
    if (openNumber === null || !buyer.trim()) return notify("Digite o nome do comprador.", "error");
    run(
      () => saveTickets({ raffleId: raffle.id, numbers: [openNumber], buyerName: buyer, customerId: ticketCustomerId || null, status }),
      status === "paid" ? "Pagamento registrado." : "Número reservado.",
      (saved) => { setTickets((current) => mergeTickets(current, saved)); setSheet(null); },
    );
  };

  const submitQuick = () => {
    const parsed = parseNumbers(quickNumbers, raffle.size);
    if (!parsed.length) return notify("Informe números válidos.", "error");
    if (!quickBuyer.trim()) return notify("Digite o nome do comprador.", "error");
    const conflicts = parsed.filter((number) => {
      const current = ticketMap.get(number);
      return current && current.buyerName.toLocaleLowerCase("pt-BR") !== quickBuyer.trim().toLocaleLowerCase("pt-BR");
    });
    const save = () => run(
      () => saveTickets({ raffleId: raffle.id, numbers: parsed, buyerName: quickBuyer, customerId: quickCustomerId || null, status: "reserved" }),
      `${parsed.length} número(s) anotado(s).`,
      (saved) => { setTickets((current) => mergeTickets(current, saved)); setQuickNumbers(""); setQuickBuyer(""); setQuickCustomerId(""); },
    );
    if (conflicts.length) {
      requestConfirm({ title: "Trocar o comprador?", description: `${conflicts.length} número(s) já pertencem a outra pessoa. Ao continuar, eles serão transferidos para ${quickBuyer.trim()}.`, confirmLabel: "Trocar e reservar", tone: "warning", onConfirm: save });
      return;
    }
    save();
  };

  const batch = (status: "reserved" | "paid") => {
    if (!selected.size) return notify("Selecione pelo menos um número.", "error");
    if (status === "paid") {
      if (batchBuyer.trim()) {
        const normalizedBuyer = batchBuyer.trim().toLocaleLowerCase("pt-BR");
        const conflicts = [...selected].flatMap((number) => {
          const ticket = ticketMap.get(number);
          if (!ticket) return [];
          const belongsToBuyer = batchCustomerId
            ? ticket.customerId === batchCustomerId
            : ticket.buyerName.toLocaleLowerCase("pt-BR") === normalizedBuyer;
          return belongsToBuyer ? [] : [{ number, buyerName: ticket.buyerName }];
        });
        const savePaid = () => run(
          () => saveTickets({ raffleId: raffle.id, numbers: [...selected], buyerName: batchBuyer, customerId: batchCustomerId || null, status: "paid" }),
          `${selected.size} número(s) marcado(s) como pago para ${batchBuyer.trim()}.`,
          (saved) => { setTickets((current) => mergeTickets(current, saved)); leaveSelection(); },
        );
        if (conflicts.length) {
          const visibleConflicts = conflicts
            .slice(0, 8)
            .map((item) => `${ticketLabel(raffle.size, item.number)} (${item.buyerName})`)
            .join(", ");
          const remaining = conflicts.length > 8 ? ` e mais ${conflicts.length - 8}` : "";
          requestConfirm({
            title: "Números de outro comprador",
            description: `${visibleConflicts}${remaining} já pertencem a outra pessoa. Ao continuar, eles serão transferidos para ${batchBuyer.trim()} e marcados como pagos.`,
            confirmLabel: "Transferir e marcar pago",
            tone: "warning",
            onConfirm: savePaid,
          });
          return;
        }
        savePaid();
        return;
      }
      const free: number[] = [];
      const alreadyPaid: number[] = [];
      selected.forEach((number) => {
        const ticket = ticketMap.get(number);
        if (!ticket) free.push(number);
        else if (ticket.status === "paid") alreadyPaid.push(number);
      });
      if (free.length || alreadyPaid.length) {
        const details = [
          free.length ? `Sem reserva: ${free.map((number) => ticketLabel(raffle.size, number)).join(", ")}.` : "",
          alreadyPaid.length ? `Já pagos: ${alreadyPaid.map((number) => ticketLabel(raffle.size, number)).join(", ")}.` : "",
        ].filter(Boolean).join(" ");
        requestConfirm({
          mode: "alert",
          title: "Nenhum número foi alterado",
          description: `Para marcar como pago, todos os números selecionados precisam estar reservados no nome de alguém. ${details}`,
        });
        return;
      }
      run(
        () => markTicketsPaid({ raffleId: raffle.id, numbers: [...selected] }),
        `${selected.size} número(s) marcado(s) como pago.`,
        (saved) => { setTickets((current) => mergeTickets(current, saved)); leaveSelection(); },
      );
      return;
    }
    if (!batchBuyer.trim()) return notify("Digite o nome do comprador.", "error");
    const conflicts = [...selected].filter((number) => {
      const current = ticketMap.get(number);
      return current && current.buyerName.toLocaleLowerCase("pt-BR") !== batchBuyer.trim().toLocaleLowerCase("pt-BR");
    });
    const save = () => run(
      () => saveTickets({ raffleId: raffle.id, numbers: [...selected], buyerName: batchBuyer, customerId: batchCustomerId || null, status }),
      `${selected.size} número(s) atualizado(s).`,
      (saved) => { setTickets((current) => mergeTickets(current, saved)); leaveSelection(); },
    );
    if (conflicts.length) {
      requestConfirm({ title: "Trocar o comprador?", description: `${conflicts.length} número(s) selecionado(s) já pertencem a outra pessoa. Ao continuar, eles serão transferidos para ${batchBuyer.trim()}.`, confirmLabel: "Trocar e reservar", tone: "warning", onConfirm: save });
      return;
    }
    save();
  };

  const leaveSelection = () => {
    setSelectionMode(false);
    setSelected(new Set());
    setBatchBuyer("");
    setBatchCustomerId("");
  };

  const result = useMemo(() => {
    const digits = drawNumber.replace(/\D/g, "");
    if (digits.length < 2) return null;
    const dozen = Number(digits.slice(-2));
    const group = dozen === 0 ? 25 : Math.ceil(dozen / 4);
    const winningNumber = raffle.size === 25 ? group : dozen;
    return { dozen: String(dozen).padStart(2, "0"), group, winningNumber, winner: ticketMap.get(winningNumber) };
  }, [drawNumber, raffle.size, ticketMap]);

  useEffect(() => {
    setTemplateDrafts({
      complete: resolveTemplate("complete", raffle),
      available: resolveTemplate("available", raffle),
      charge: resolveTemplate("charge", raffle),
      result: resolveTemplate("result", raffle),
    });
    setEditingTemplate(false);
  }, [raffle.id, raffle.messageTemplateComplete, raffle.messageTemplateAvailable, raffle.messageTemplateCharge, raffle.messageTemplateResult]);

  const message = useMemo(() => {
    const item = (number: number) => {
      const animal = animalFor(raffle.size, number);
      return `${ticketLabel(raffle.size, number)}${raffle.showAnimal ? ` ${animal.emoji}` : ""}`;
    };
    const completeItem = (number: number) => {
      const animal = animalFor(raffle.size, number);
      return `${toEmojiDigits(number)}${raffle.showAnimal ? ` ${animal.emoji}` : ""}`;
    };

    if (messageKind === "result" && !result) {
      return "Digite a milhar do 1º prêmio abaixo para gerar o resultado.";
    }

    const free = numbers.filter((number) => !ticketMap.has(number));
    const groups = new Map<string, number[]>();
    tickets.filter((ticket) => ticket.status === "reserved").forEach((ticket) => {
      groups.set(ticket.buyerName, [...(groups.get(ticket.buyerName) ?? []), ticket.number]);
    });
    const chargeList = [...groups]
      .map(([name, owned]) => `*${name}* — ${currency(owned.length * Number(raffle.price))}\n${owned.map(item).join(", ")}`)
      .join("\n\n");
    const numberList = numbers
      .map((number) => {
        const ticket = ticketMap.get(number);
        return `${completeItem(number)} — ${ticket ? `${ticket.buyerName} ${ticket.status === "paid" ? "✅" : "⏳"}` : ""}`;
      })
      .join("\n");

    const currentDigits = drawNumber.replace(/\D/g, "");
    const winnerName =
      result && raffle.drawResult === currentDigits && raffle.resultPublishedAt
        ? raffle.winnerName
        : result?.winner?.buyerName;
    const animal = result ? animals[result.group - 1] : null;

    const variables = buildMessageVariables({
      title: raffle.title,
      prize: raffle.prize,
      priceLabel: currency(raffle.price),
      unitLabel: raffle.size === 25 ? "bicho" : "número",
      size: raffle.size,
      drawDate: raffle.drawDate,
      extraction: raffle.extraction,
      pix: raffle.pix,
      pixName: raffle.pixName,
      pixBank: raffle.pixBank,
      note: raffle.note,
      numberList,
      availableList: free.map((number) => ticketLabel(raffle.size, number)).join(", "),
      availableCount: free.length,
      chargeList,
      resultDigits: currentDigits,
      dozen: result?.dozen,
      group: result ? String(result.group) : "",
      animalLabel: animal ? `${animal[1]} ${animal[0]}` : "",
      winningNumberLabel: result ? ticketLabel(raffle.size, result.winningNumber) : "",
      winnerName: winnerName || "",
    });

    const template = editingTemplate
      ? templateDrafts[messageKind]
      : resolveTemplate(messageKind, raffle);

    return renderMessageTemplate(template, variables);
  }, [messageKind, numbers, raffle, result, drawNumber, ticketMap, tickets, editingTemplate, templateDrafts]);

  const insertPlaceholder = (token: string) => {
    setTemplateDrafts((current) => ({
      ...current,
      [messageKind]: `${current[messageKind]}${current[messageKind].endsWith("\n") || !current[messageKind] ? "" : " "}${token}`,
    }));
  };

  const resetTemplateDraft = () => {
    setTemplateDrafts((current) => ({
      ...current,
      [messageKind]: DEFAULT_MESSAGE_TEMPLATES[messageKind],
    }));
  };

  const saveTemplates = () => {
    run(
      () =>
        saveMessageTemplates({
          raffleId: raffle.id,
          messageTemplateComplete: templateDrafts.complete === DEFAULT_MESSAGE_TEMPLATES.complete ? "" : templateDrafts.complete,
          messageTemplateAvailable: templateDrafts.available === DEFAULT_MESSAGE_TEMPLATES.available ? "" : templateDrafts.available,
          messageTemplateCharge: templateDrafts.charge === DEFAULT_MESSAGE_TEMPLATES.charge ? "" : templateDrafts.charge,
          messageTemplateResult: templateDrafts.result === DEFAULT_MESSAGE_TEMPLATES.result ? "" : templateDrafts.result,
        }),
      "Ajuste salvo nesta rifa.",
      (updated) => {
        setRaffle(updated);
        setRaffles((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        setEditingTemplate(false);
      },
    );
  };

  const applyLibraryTemplate = (templateId: string) => {
    if (!templateId) return;
    run(
      () => applyMessageTemplateToRaffle({ raffleId: raffle.id, templateId }),
      "Template da biblioteca aplicado nesta rifa.",
      (updated) => {
        setRaffle(updated);
        setRaffles((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        setTemplateDrafts({
          complete: resolveTemplate("complete", updated),
          available: resolveTemplate("available", updated),
          charge: resolveTemplate("charge", updated),
          result: resolveTemplate("result", updated),
        });
      },
    );
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      notify("Mensagem copiada.");
    } catch {
      notify("Não foi possível copiar a mensagem.", "error");
    }
  };

  const publishResult = () => {
    if (!result) return notify("Digite pelo menos os dois últimos números do resultado.", "error");
    run(
      () => saveRaffleResult({ raffleId: raffle.id, drawResult: drawNumber }),
      "Resultado salvo no histórico.",
      (updated) => {
        setRaffle(updated);
        setRaffles((current) => current.map((item) => item.id === updated.id ? updated : item));
      },
    );
  };

  return (
    <main className="page-shell caderno-shell">
      <header className="caderno-hero">
        <div className="caderno-hero-copy">
          <div className="caderno-kicker">
            <span>Cartela ativa</span>
            {pending && <em>Salvando…</em>}
          </div>
          <h1>{raffle.title}</h1>
          <p className="caderno-prize">{raffle.prize || "Configure o prêmio desta rifa"}</p>
        </div>
        <div className="caderno-hero-actions">
          <button className="caderno-config-button" onClick={() => setSheet("settings")} type="button">
            <Settings2 />
            <span>Configurar rifa</span>
          </button>
        </div>
        <div className="progress" aria-label={`${paid} pagos, ${reserved} reservados`}>
          <i style={{ width: `${(paid / raffle.size) * 100}%` }} />
          <i className="reserved" style={{ width: `${(reserved / raffle.size) * 100}%` }} />
        </div>
        <div className="stats">
          <span><b>{paid}</b> pagos</span>
          <span><b>{reserved}</b> reservados</span>
          <span><b>{available}</b> livres</span>
          <span><b>{currency(cash)}</b> em caixa</span>
        </div>
      </header>

      <div className="caderno-toolbar">
        <button type="button" className="caderno-switch" onClick={() => setSheet("raffles")}>
          <Menu />
          <span>
            <small>Cartela</small>
            <b>Trocar rifa</b>
          </span>
          <em>{raffles.length}</em>
        </button>
        <nav className="tabs" aria-label="Seções da rifa">
          <button aria-current={tab === "numbers"} onClick={() => setTab("numbers")} type="button">
            <TicketCheck /> Números
          </button>
          <button aria-current={tab === "message"} onClick={() => setTab("message")} type="button">
            <MessageSquareText /> Mensagem
          </button>
        </nav>
      </div>

      {tab === "numbers" ? (
        <section>
          <div className="section-heading">
            <div><span>Cartela</span><h2>{raffle.size === 25 ? "25 bichos" : "100 dezenas"}</h2></div>
            <button className={selectionMode ? "pill active" : "pill"} onClick={() => selectionMode ? leaveSelection() : setSelectionMode(true)}>
              {selectionMode ? <><X /> Sair</> : <><Check /> Selecionar</>}
            </button>
          </div>

          {!selectionMode && (
            <div className="quick-sale">
              <div className="quick-heading"><Sparkles /><span><b>Venda rápida</b><small>Reserve vários números para um comprador.</small></span></div>
              <div className="quick-fields">
                <label><span>Números</span><input value={quickNumbers} onChange={(event) => setQuickNumbers(maskNumberEntry(event.target.value))} placeholder="Ex.: 3, 7, 12-15" inputMode="numeric" /></label>
                <CustomerChoice customers={customers} customerId={quickCustomerId} buyer={quickBuyer} onChange={(id, name) => { setQuickCustomerId(id); setQuickBuyer(name); }} onCreate={() => setSheet("customers")} compact />
                <button onClick={submitQuick}>Anotar <ChevronRight /></button>
              </div>
            </div>
          )}

          {!selectionMode && <p className="long-press-hint">No celular, segure um n&uacute;mero para selecionar v&aacute;rios.</p>}

          {selectionMode && (
            <div className="selection-note"><b>{selected.size} selecionado(s)</b><span>Toque nos cartões para montar um grupo.</span></div>
          )}

          <div className={`ticket-grid size-${raffle.size}`}>
            {numbers.map((number) => {
              const ticket = ticketMap.get(number);
              const animal = animalFor(raffle.size, number);
              return (
                <button
                  key={number}
                  onClick={() => handleTicketClick(number)}
                  onTouchStart={(event) => startTicketTouch(number, event.touches)}
                  onTouchMove={(event) => moveTicketTouch(event.touches)}
                  onTouchEnd={cancelLongPress}
                  onTouchCancel={cancelLongPress}
                  onContextMenu={(event) => event.preventDefault()}
                  aria-pressed={selectionMode ? selected.has(number) : undefined}
                  className={`ticket ${ticket?.status ?? "free"} ${selected.has(number) ? "selected" : ""}`}
                >
                  <span className="perforation" />
                  <strong>{ticketLabel(raffle.size, number)}</strong>
                  {raffle.showAnimal && <small>{animal.emoji} {animal.name}</small>}
                  <em>{ticket?.buyerName ?? "Livre"}</em>
                  {ticket?.status === "paid" && <i className="paid-stamp">Pago</i>}
                  {selected.has(number) && <span className="checkmark" aria-hidden="true">&#10003;</span>}
                </button>
              );
            })}
          </div>
          {selectionMode && selected.size > 0 && <div className="batch-spacer" aria-hidden="true" />}
        </section>
      ) : (
        <section className="message-view">
          <div className="section-heading">
            <div>
              <span>Divulgação</span>
              <h2>{editingTemplate ? "Criador de template" : "Mensagem pronta"}</h2>
            </div>
            <button
              className={editingTemplate ? "pill active" : "pill"}
              type="button"
              onClick={() => setEditingTemplate((current) => !current)}
            >
              {editingTemplate ? <><Check /> Ver mensagem</> : <><Settings2 /> Editar template</>}
            </button>
          </div>
          <div className="message-card">
            <div className="format-chips">
              {(Object.keys(MESSAGE_KIND_LABELS) as MessageKind[]).map((key) => (
                <button key={key} aria-pressed={messageKind === key} type="button" onClick={() => setMessageKind(key)}>
                  {MESSAGE_KIND_LABELS[key]}
                </button>
              ))}
            </div>

            {messageKind === "result" && (
              <div className="result-entry">
                <input
                  className="draw-input"
                  value={drawNumber}
                  onChange={(event) => setDrawNumber(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Milhar do 1º prêmio"
                  inputMode="numeric"
                />
                <button onClick={publishResult} disabled={pending || !result} type="button">
                  <Check /> Salvar resultado
                </button>
                {raffle.resultPublishedAt && (
                  <small>
                    Último resultado salvo: {raffle.drawResult}
                    {raffle.winnerName ? ` · ${raffle.winnerName}` : " · número não vendido"}
                  </small>
                )}
              </div>
            )}

            {editingTemplate ? (
              <>
                <p className="template-help">
                  Ajuste o texto desta rifa ou aplique um template da biblioteca central. Para criar templates reutilizáveis, use o menu Templates.
                </p>
                <label className="field">
                  <span>Aplicar da biblioteca</span>
                  <select
                    defaultValue=""
                    onChange={(event) => {
                      applyLibraryTemplate(event.target.value);
                      event.currentTarget.value = "";
                    }}
                  >
                    <option value="" disabled>
                      Escolher template central…
                    </option>
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name}
                        {template.isDefault ? " (padrão)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="template-placeholder-list" aria-label="Variáveis disponíveis">
                  {TEMPLATE_PLACEHOLDERS.filter((item) => !item.kinds || item.kinds.includes(messageKind)).map((item) => (
                    <button key={item.token} type="button" onClick={() => insertPlaceholder(item.token)} title={item.label}>
                      {item.token}
                    </button>
                  ))}
                </div>
                <div className="template-editor-grid">
                  <label className="template-editor">
                    <span>Texto desta rifa · {MESSAGE_KIND_LABELS[messageKind]}</span>
                    <textarea
                      value={templateDrafts[messageKind]}
                      onChange={(event) =>
                        setTemplateDrafts((current) => ({ ...current, [messageKind]: event.target.value }))
                      }
                      aria-label={`Template ${MESSAGE_KIND_LABELS[messageKind]}`}
                    />
                  </label>
                  <label className="template-preview">
                    <span>Prévia</span>
                    <textarea value={message} readOnly aria-label="Prévia da mensagem" />
                  </label>
                </div>
                <div className="template-actions">
                  <button type="button" className="secondary-button" onClick={resetTemplateDraft} disabled={pending}>
                    <RotateCcw /> Restaurar padrão
                  </button>
                  <button type="button" className="primary-button" onClick={saveTemplates} disabled={pending}>
                    <Check /> Salvar nesta rifa
                  </button>
                </div>
              </>
            ) : (
              <>
                <textarea value={message} readOnly aria-label="Mensagem gerada" />
                <button className="primary-button" onClick={copyMessage} type="button">
                  <Copy /> Copiar mensagem
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {selectionMode && selected.size > 0 && (
        <div className="batch-bar">
          <div className="batch-inner">
            <div><b>{selected.size} selecionado(s)</b><button onClick={leaveSelection}>Cancelar</button></div>
            <CustomerChoice customers={customers} customerId={batchCustomerId} buyer={batchBuyer} onChange={(id, name) => { setBatchCustomerId(id); setBatchBuyer(name); }} onCreate={() => setSheet("customers")} compact />
            <div className="batch-actions">
              <button onClick={() => batch("reserved")}>Reservar</button>
              <button className="gold" onClick={() => batch("paid")}><CircleDollarSign /> Marcar pago</button>
              <button aria-label="Liberar números selecionados" disabled={!selected.size} onClick={() => run(() => releaseTickets(raffle.id, [...selected]), "Números liberados.", (released) => { const removed = new Set(released); setTickets((current) => current.filter((ticket) => !removed.has(ticket.number))); leaveSelection(); })}><Trash2 /></button>
            </div>
          </div>
        </div>
      )}

      {sheet && <div className="scrim" onClick={() => setSheet(null)} />}

      <aside className={`sheet ${sheet === "ticket" ? "open" : ""}`} aria-hidden={sheet !== "ticket"}>
        <div className="sheet-inner">
          <div className="grab" />
          <div className="sheet-title">
            <div><span>Número</span><h2>{openNumber !== null && ticketLabel(raffle.size, openNumber)}</h2><p>{openNumber !== null && `${animalFor(raffle.size, openNumber).emoji} ${animalFor(raffle.size, openNumber).name}`}</p></div>
            <button className="icon-button" onClick={() => setSheet(null)} aria-label="Fechar detalhes do número"><X /></button>
          </div>
          <CustomerChoice customers={customers} customerId={ticketCustomerId} buyer={buyer} onChange={(id, name) => { setTicketCustomerId(id); setBuyer(name); }} onCreate={() => setSheet("customers")} />
          <div className="sheet-actions">
            <button onClick={() => submitTicket("reserved")}>Reservar</button>
            <button className="gold" onClick={() => submitTicket("paid")}><CircleDollarSign /> Marcar pago</button>
          </div>
          {openNumber !== null && ticketMap.has(openNumber) && <button className="danger-button" onClick={() => run(() => releaseTickets(raffle.id, [openNumber]), "Número liberado.", (released) => { const removed = new Set(released); setTickets((current) => current.filter((ticket) => !removed.has(ticket.number))); setSheet(null); })}><Trash2 /> Liberar número</button>}
        </div>
      </aside>

      <SettingsSheet
        key={raffle.id}
        open={sheet === "settings"}
        raffle={raffle}
        defaultPix={pixDefaults}
        pending={pending}
        onClose={() => setSheet(null)}
        requestConfirm={requestConfirm}
        onSave={(data, options) =>
          run(
            async () => {
              const updated = await updateRaffle(data);
              if (options?.saveAsDefaultPix) {
                await saveDefaultPix({
                  pix: data.pix,
                  pixName: data.pixName,
                  pixBank: data.pixBank,
                });
              }
              return updated;
            },
            options?.saveAsDefaultPix ? "Configurações salvas e Pix definido como padrão." : "Configurações salvas.",
            (updated) => {
              setRaffle(updated);
              setRaffles((current) => current.map((item) => (item.id === updated.id ? updated : item)));
              if (updated.size !== raffle.size) setTickets([]);
              setSheet(null);
            },
          )
        }
        onDelete={() =>
          run(
            () => deleteRaffle(raffle.id),
            "Rifa apagada.",
            () => {
              setSheet(null);
              setFlashToast("Rifa apagada.");
              router.replace("/");
            },
          )
        }
      />

      <aside className={`sheet ${sheet === "raffles" ? "open" : ""}`} aria-hidden={sheet !== "raffles"}>
        <div className="sheet-inner"><div className="grab" />
          <div className="sheet-title"><div><span>Seu caderno</span><h2>Rifas recentes</h2><p>Acesso rápido às últimas cartelas usadas.</p></div><button className="icon-button" onClick={() => setSheet(null)} aria-label="Fechar lista de rifas"><X /></button></div>
          <div className="raffle-list-summary"><span>Mostrando {recentRaffles.length} de {raffles.length}</span><button onClick={() => router.push("/rifas")}>Ver lista completa <ChevronRight /></button></div>
          <div className="raffle-list">
            {recentRaffles.map((item) => (
              <div key={item.id} data-raffle-id={item.id} className={item.id === raffle.id ? "current" : ""}>
                <button className="raffle-open" onClick={() => { router.replace(`/?rifa=${item.id}`); setSheet(null); }}>
                  <span><b>{item.title}</b><small>{item.size} números · {currency(item.price)} cada</small></span><ChevronRight />
                </button>
                <button className="raffle-delete" aria-label={`Excluir ${item.title}`} onClick={() => {
                  const last = raffles.length === 1;
                  const message = last ? "Apagar esta rifa? Uma nova rifa vazia será criada automaticamente." : `Apagar a rifa “${item.title}” e todos os números dela?`;
                  requestConfirm({ title: `Apagar “${item.title}”?`, description: message, confirmLabel: "Apagar rifa", tone: "danger", onConfirm: () => run(() => deleteRaffle(item.id), "Rifa apagada.", (result) => {
                    setRaffles((current) => {
                      const next = current.filter((currentRaffle) => currentRaffle.id !== result.deletedId);
                      return result.replacement ? [result.replacement, ...next] : next;
                    });
                    if (item.id === raffle.id) { setFlashToast("Rifa apagada."); router.replace("/"); }
                  }) });
                }}><Trash2 /></button>
              </div>
            ))}
          </div>
          <button className="secondary-button" onClick={() => router.push("/rifas")}><Menu /> Ver todas as rifas</button>
          <button className="primary-button" type="button" onClick={() => setSheet("create")}><Plus /> Criar nova rifa</button>
        </div>
      </aside>

      <aside className={`sheet ${sheet === "create" ? "open" : ""}`} aria-hidden={sheet !== "create"}>
        <div className="sheet-inner">
          <div className="grab" />
          <div className="sheet-title">
            <div>
              <span>Nova cartela</span>
              <h2>Criar rifa</h2>
              <p>Defina título, valor, tamanho e prêmio antes de salvar.</p>
            </div>
            <button className="icon-button" onClick={() => setSheet(null)} aria-label="Fechar criação" type="button"><X /></button>
          </div>
          <CreateRaffleForm pending={pending} templates={templates} defaultPix={pixDefaults} onSubmit={createNewRaffle} />
        </div>
      </aside>

      <CustomerSheet open={sheet === "customers"} customers={customers} pending={pending} onClose={() => setSheet(null)} onViewAll={() => router.push("/participantes")} run={run} requestConfirm={requestConfirm} onCreated={(customer) => setCustomers((current) => [...current.filter((item) => item.id !== customer.id), customer].sort((left, right) => left.name.localeCompare(right.name, "pt-BR")))} onDeleted={(id) => { setCustomers((current) => current.filter((customer) => customer.id !== id)); setTickets((current) => current.map((ticket) => ticket.customerId === id ? { ...ticket, customerId: null } : ticket)); }} />

      <ConfirmDialog confirmation={confirmation} pending={pending} onClose={() => setConfirmation(null)} />
      <ActionToast toast={toast} />
    </main>
  );
}

function CustomerChoice({ customers, customerId, buyer, onChange, onCreate, compact = false }: {
  customers: Customer[];
  customerId: string;
  buyer: string;
  onChange: (id: string, name: string) => void;
  onCreate: () => void;
  compact?: boolean;
}) {
  const selected = customers.find((customer) => customer.id === customerId);
  if (compact) return (
    <div className="buyer-picker-compact">
      <span>Comprador</span>
      <div className="buyer-picker-row">
        <CustomerCombobox customers={customers} customerId={customerId} onChange={onChange} />
        <button type="button" className="new-customer-button" onClick={onCreate}><Plus /> Novo</button>
      </div>
      {!selected && <input aria-label="Nome de comprador avulso" value={buyer} onChange={(event) => onChange("", event.target.value)} placeholder="Ou digite um nome avulso" />}
    </div>
  );
  return (
    <div className="customer-choice">
      <div className="field"><span>Participante cadastrado</span><CustomerCombobox customers={customers} customerId={customerId} onChange={onChange} /></div>
      <button type="button" className="register-customer-button" onClick={onCreate}><Plus /> Cadastrar novo comprador</button>
      {!selected && <label className="field"><span>Nome avulso (opcional)</span><div><UserRound /><input value={buyer} onChange={(event) => onChange("", event.target.value)} placeholder="Ou use um nome sem cadastro" /></div></label>}
      {selected && <div className="selected-customer"><Phone /><span><b>{selected.name}</b><small>{formatPhone(selected.phone)}</small></span></div>}
    </div>
  );
}

function CustomerCombobox({ customers, customerId, onChange }: {
  customers: Customer[];
  customerId: string;
  onChange: (id: string, name: string) => void;
}) {
  const selected = customers.find((customer) => customer.id === customerId);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const listId = useId();
  const results = useMemo(() => {
    const term = normalizeSearch(deferredQuery);
    const digits = deferredQuery.replace(/\D/g, "");
    const matches = term || digits
      ? customers.filter((customer) => normalizeSearch(customer.name).includes(term) || (digits.length > 0 && customer.phone.includes(digits)))
      : customers;
    return matches.slice(0, 12);
  }, [customers, deferredQuery]);

  const choose = (customer: Customer) => {
    onChange(customer.id, customer.name);
    setQuery("");
    setOpen(false);
    setActiveIndex(0);
  };

  return (
    <div className="customer-combobox" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <div className="customer-combobox-input">
        <Search />
        <input
          role="combobox"
          aria-label="Buscar comprador cadastrado"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[activeIndex] ? `${listId}-${results[activeIndex].id}` : undefined}
          autoComplete="off"
          value={open ? query : selected ? `${selected.name} · ${formatPhone(selected.phone)}` : ""}
          placeholder={customers.length ? "Buscar por nome ou telefone" : "Nenhum participante cadastrado"}
          onFocus={() => { setOpen(true); setQuery(""); setActiveIndex(0); }}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setActiveIndex(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActiveIndex((current) => Math.min(current + 1, Math.max(results.length - 1, 0))); }
            if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((current) => Math.max(current - 1, 0)); }
            if (event.key === "Enter" && open && results[activeIndex]) { event.preventDefault(); choose(results[activeIndex]); }
            if (event.key === "Escape") setOpen(false);
          }}
        />
        <button type="button" aria-label={selected ? "Limpar comprador selecionado" : "Abrir lista de compradores"} onClick={() => {
          if (selected) { onChange("", ""); setQuery(""); }
          else setOpen((current) => !current);
        }}>{selected ? <X /> : <ChevronDown />}</button>
      </div>
      {open && (
        <div className="customer-combobox-menu" id={listId} role="listbox" aria-label="Compradores encontrados">
          {results.map((customer, index) => (
            <button
              type="button"
              role="option"
              id={`${listId}-${customer.id}`}
              aria-selected={customer.id === customerId}
              className={index === activeIndex ? "active" : ""}
              key={customer.id}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(customer)}
            ><span><b>{customer.name}</b><small>{formatPhone(customer.phone)}</small></span>{customer.id === customerId && <Check />}</button>
          ))}
          {!results.length && <p>Nenhum comprador encontrado.</p>}
          {results.length > 0 && customers.length > results.length && <footer>Mostrando até 12 resultados. Continue digitando para filtrar.</footer>}
        </div>
      )}
    </div>
  );
}

function CustomerSheet({ open, customers, pending, onClose, onViewAll, run, requestConfirm, onCreated, onDeleted }: {
  open: boolean;
  customers: Customer[];
  pending: boolean;
  onClose: () => void;
  onViewAll: () => void;
  run: RunAction;
  requestConfirm: RequestConfirm;
  onCreated: (customer: Customer) => void;
  onDeleted: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);
  const filtered = useMemo(() => {
    const term = normalizeSearch(deferredSearch);
    const digits = deferredSearch.replace(/\D/g, "");
    return customers.filter((customer) => normalizeSearch(customer.name).includes(term) || (digits.length > 0 && customer.phone.includes(digits)));
  }, [customers, deferredSearch]);
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch]);

  return (
    <aside className={`sheet ${open ? "open" : ""}`} aria-hidden={!open}>
      <div className="sheet-inner"><div className="grab" />
        <div className="sheet-title"><div><span>Relacionamento</span><h2>Participantes</h2><p>Cadastre uma vez e reutilize nas próximas rifas.</p></div><button className="icon-button" onClick={onClose} aria-label="Fechar participantes"><X /></button></div>
        <button className="customer-report-link" onClick={onViewAll}><UsersRound /><span><b>Ver relatório completo</b><small>Gastos, pendências, histórico e rifas ganhas</small></span><ChevronRight /></button>
        <form className="customer-form" onSubmit={(event) => {
          event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
          run(() => createCustomer({ name: String(data.get("name")), phone: String(data.get("phone")), notes: String(data.get("notes") ?? "") }), "Participante cadastrado.", (customer) => { onCreated(customer); form.reset(); });
        }}>
          <label className="field"><span>Nome</span><input name="name" required minLength={2} placeholder="Nome completo" /></label>
          <label className="field"><span>Telefone / WhatsApp</span><input name="phone" required inputMode="tel" autoComplete="tel" onInput={(event) => { event.currentTarget.value = maskPhoneEntry(event.currentTarget.value); }} placeholder="(11) 99999-9999" maxLength={15} /></label>
          <label className="field full"><span>Observação</span><input name="notes" placeholder="Ex.: paga sempre no dia 10" /></label>
          <button className="primary-button" disabled={pending}><Plus /> Cadastrar participante</button>
        </form>
        <div className="customer-search"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome ou telefone" /></div>
        <div className="customer-list">
          {pageItems.map((customer) => <div key={customer.id}><span><b>{customer.name}</b><small>{formatPhone(customer.phone)}{customer.notes ? ` · ${customer.notes}` : ""}</small></span><button aria-label={`Excluir ${customer.name}`} onClick={() => requestConfirm({ title: `Excluir ${customer.name}?`, description: "O participante será removido do cadastro. Os números já anotados continuarão com o nome dele.", confirmLabel: "Excluir participante", tone: "danger", onConfirm: () => run(() => deleteCustomer(customer.id), "Participante excluído.", onDeleted) })}><Trash2 /></button></div>)}
          {!filtered.length && <p>Nenhum participante encontrado.</p>}
        </div>
        {filtered.length > pageSize && (
          <div className="sheet-pagination">
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage <= 1}>Anterior</button>
            <span>{currentPage}/{totalPages}</span>
            <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={currentPage >= totalPages}>Próxima</button>
          </div>
        )}
      </div>
    </aside>
  );
}

function SettingsSheet({
  open,
  raffle,
  defaultPix,
  pending,
  onClose,
  requestConfirm,
  onSave,
  onDelete,
}: {
  open: boolean;
  raffle: Raffle;
  defaultPix?: DefaultPixOption;
  pending: boolean;
  onClose: () => void;
  requestConfirm: RequestConfirm;
  onSave: (data: Parameters<typeof updateRaffle>[0], options?: { saveAsDefaultPix?: boolean }) => void;
  onDelete: () => void;
}) {
  const pixDefaults = defaultPix ?? { pix: "", pixName: "", pixBank: "" };
  const [size, setSize] = useState(raffle.size);
  const [pix, setPix] = useState(raffle.pix || pixDefaults.pix);
  const [pixName, setPixName] = useState(raffle.pixName || pixDefaults.pixName);
  const [pixBank, setPixBank] = useState(raffle.pixBank || pixDefaults.pixBank);
  const [saveAsDefaultPix, setSaveAsDefaultPix] = useState(false);
  const usingDefaults =
    pix === pixDefaults.pix && pixName === pixDefaults.pixName && pixBank === pixDefaults.pixBank;

  return (
    <aside className={`sheet ${open ? "open" : ""}`} aria-hidden={!open}>
      <form
        className="sheet-inner settings-form"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const data = {
            id: raffle.id,
            title: String(form.get("title")),
            prize: String(form.get("prize")),
            price: Number(form.get("price")),
            size: size as 25 | 100,
            drawDate: String(form.get("drawDate")),
            extraction: String(form.get("extraction")),
            pix: String(form.get("pix")),
            pixName: String(form.get("pixName")),
            pixBank: String(form.get("pixBank")),
            note: String(form.get("note")),
            showAnimal: form.get("showAnimal") === "on",
          };
          const options = { saveAsDefaultPix };
          if (size !== raffle.size) {
            requestConfirm({
              title: `Mudar para ${size} números?`,
              description: "Todos os números já reservados ou pagos desta rifa serão apagados. Esta ação não pode ser desfeita.",
              confirmLabel: "Mudar e apagar números",
              tone: "danger",
              onConfirm: () => onSave(data, options),
            });
            return;
          }
          onSave(data, options);
        }}
      >
        <div className="grab" />
        <div className="sheet-title">
          <div>
            <span>Configuração</span>
            <h2>Detalhes da rifa</h2>
            <p>Essas informações aparecem nas mensagens.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar configurações">
            <X />
          </button>
        </div>
        <div className="form-grid">
          <label className="field full">
            <span>Título</span>
            <input name="title" defaultValue={raffle.title} required />
          </label>
          <label className="field full">
            <span>Prêmio</span>
            <textarea
              name="prize"
              defaultValue={raffle.prize}
              rows={5}
              maxLength={2000}
              placeholder={"Ex.:\nR$ 500 no Pix\n+ 1 vale-compras\n\nEntrega no sábado"}
            />
            <small className="field-hint">Espaços e quebras de linha entram iguais na mensagem do WhatsApp.</small>
          </label>
          <label className="field">
            <span>Valor por número</span>
            <input name="price" defaultValue={Number(raffle.price)} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" />
          </label>
          <label className="field">
            <span>Data do sorteio</span>
            <input
              name="drawDate"
              defaultValue={raffle.drawDate}
              onInput={(event) => {
                event.currentTarget.value = maskDrawDate(event.currentTarget.value);
              }}
              inputMode="numeric"
              placeholder="DD/MM/AAAA às HH:MM"
              maxLength={18}
            />
          </label>
          <label className="field full">
            <span>Referência do sorteio</span>
            <input name="extraction" defaultValue={raffle.extraction} />
          </label>
          <label className="field full">
            <span>Chave Pix</span>
            <input name="pix" value={pix} onChange={(event) => setPix(event.target.value)} maxLength={180} />
          </label>
          <label className="field">
            <span>Nome no Pix</span>
            <input name="pixName" value={pixName} onChange={(event) => setPixName(event.target.value)} maxLength={120} placeholder="Opcional" />
          </label>
          <label className="field">
            <span>Banco</span>
            <input name="pixBank" value={pixBank} onChange={(event) => setPixBank(event.target.value)} maxLength={120} placeholder="Opcional" />
          </label>
          {pixDefaults.pix ? (
            <button
              type="button"
              className="field-inline-action full"
              onClick={() => {
                setPix(pixDefaults.pix);
                setPixName(pixDefaults.pixName);
                setPixBank(pixDefaults.pixBank);
              }}
              disabled={usingDefaults}
            >
              Usar Pix padrão da conta
            </button>
          ) : null}
          <label className="field full">
            <span>Recado</span>
            <textarea name="note" defaultValue={raffle.note} rows={3} maxLength={2000} placeholder="Uma observação para os participantes" />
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
          <input name="showAnimal" type="checkbox" defaultChecked={raffle.showAnimal} />
          <i />
          <span>
            <b>Mostrar bicho</b>
            <small>Inclui o emoji e o nome na cartela.</small>
          </span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={saveAsDefaultPix}
            onChange={(event) => setSaveAsDefaultPix(event.target.checked)}
          />
          <i />
          <span>
            <b>Salvar como Pix padrão</b>
            <small>Novas rifas já nascem com chave, nome e banco.</small>
          </span>
        </label>
        <button className="primary-button" type="submit" disabled={pending}>
          Salvar alterações
        </button>
        <button
          className="danger-button"
          type="button"
          onClick={() =>
            requestConfirm({
              title: `Apagar “${raffle.title}”?`,
              description: "A rifa e todos os números reservados ou pagos serão apagados. Esta ação não pode ser desfeita.",
              confirmLabel: "Apagar rifa",
              tone: "danger",
              onConfirm: onDelete,
            })
          }
        >
          <Trash2 /> Apagar esta rifa
        </button>
      </form>
    </aside>
  );
}
