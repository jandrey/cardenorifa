"use client";

import { ChevronDown, CircleDollarSign, Plus, Search, TicketCheck, Trophy, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import { createCustomer } from "@/app/actions";
import { ListPagination, PAGE_SIZE, paginateItems } from "@/app/components/list-pagination";
import { ActionToast, type ToastState } from "@/app/ui-feedback";

export type ParticipantSummary = {
  id: string;
  name: string;
  phone: string;
  notes: string;
  spent: number;
  pending: number;
  paidNumbers: number;
  reservedNumbers: number;
  history: Array<{
    id: string;
    title: string;
    paid: number;
    reserved: number;
    spent: number;
    pending: number;
    updatedAt: Date;
  }>;
  wins: Array<{
    raffleId: string;
    title: string;
    drawResult: string;
    winningNumber: number | null;
    publishedAt: Date | null;
  }>;
};

type StatusFilter = "all" | "pending" | "winners" | "active" | "inactive";
type SortFilter = "spent" | "name" | "wins" | "pending";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return phone;
}

function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function ParticipantsList({ initialParticipants }: { initialParticipants: ParticipantSummary[] }) {
  const [participants, setParticipants] = useState(initialParticipants);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortFilter>("spent");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [pending, startTransition] = useTransition();
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setParticipants(initialParticipants);
  }, [initialParticipants]);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, status, sort]);

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const filtered = useMemo(() => {
    const term = deferredSearch.toLocaleLowerCase("pt-BR").trim();
    const digits = deferredSearch.replace(/\D/g, "");
    const list = participants.filter((item) => {
      const matchesSearch =
        !term ||
        item.name.toLocaleLowerCase("pt-BR").includes(term) ||
        (digits.length > 0 && item.phone.includes(digits));
      const matchesStatus =
        status === "all" ||
        (status === "pending" && item.pending > 0) ||
        (status === "winners" && item.wins.length > 0) ||
        (status === "active" && item.history.length > 0) ||
        (status === "inactive" && item.history.length === 0);
      return matchesSearch && matchesStatus;
    });

    return [...list].sort((left, right) => {
      if (sort === "name") return left.name.localeCompare(right.name, "pt-BR");
      if (sort === "wins") return right.wins.length - left.wins.length;
      if (sort === "pending") return right.pending - left.pending;
      return right.spent - left.spent;
    });
  }, [participants, deferredSearch, status, sort]);

  const pagination = useMemo(() => paginateItems(filtered, page, PAGE_SIZE), [filtered, page]);

  const totals = useMemo(
    () => ({
      spent: participants.reduce((total, item) => total + item.spent, 0),
      pending: participants.reduce((total, item) => total + item.pending, 0),
      winners: participants.filter((item) => item.wins.length > 0).length,
    }),
    [participants],
  );

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setSort("spent");
  };

  const hasActiveFilters = Boolean(search.trim()) || status !== "all" || sort !== "spent";

  return (
    <main className="page-shell">
      <header className="page-hero">
        <div className="page-hero-copy">
          <span>Relacionamento</span>
          <h1>Participantes</h1>
          <p>Histórico financeiro e participação em todas as rifas.</p>
        </div>
        <button className="page-hero-action" onClick={() => setShowCreate((current) => !current)}>
          <Plus /> Novo participante
        </button>
      </header>

      {showCreate && (
        <form
          className="participant-create"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            startTransition(async () => {
              try {
                const customer = await createCustomer({
                  name: String(form.get("name")),
                  phone: String(form.get("phone")),
                  notes: String(form.get("notes") ?? ""),
                });
                setParticipants((current) => [
                  ...current.filter((item) => item.id !== customer.id),
                  {
                    ...customer,
                    spent: 0,
                    pending: 0,
                    paidNumbers: 0,
                    reservedNumbers: 0,
                    history: [],
                    wins: [],
                  },
                ]);
                formElement.reset();
                setShowCreate(false);
                notify("Participante cadastrado.");
              } catch (error) {
                notify(error instanceof Error ? error.message : "Não foi possível cadastrar.", "error");
              }
            });
          }}
        >
          <label>
            <span>Nome</span>
            <input name="name" required minLength={2} placeholder="Nome completo" />
          </label>
          <label>
            <span>Telefone / WhatsApp</span>
            <input
              name="phone"
              required
              inputMode="tel"
              maxLength={15}
              placeholder="(11) 99999-9999"
              onInput={(event) => {
                event.currentTarget.value = maskPhone(event.currentTarget.value);
              }}
            />
          </label>
          <label>
            <span>Observação</span>
            <input name="notes" placeholder="Observação opcional" />
          </label>
          <button disabled={pending}>
            <Plus /> Cadastrar
          </button>
        </form>
      )}

      <section className="participant-totals">
        <div>
          <UsersRound />
          <span>
            <small>Cadastrados</small>
            <b>{participants.length}</b>
          </span>
        </div>
        <div>
          <CircleDollarSign />
          <span>
            <small>Total recebido</small>
            <b>{money.format(totals.spent)}</b>
          </span>
        </div>
        <div>
          <TicketCheck />
          <span>
            <small>A receber</small>
            <b>{money.format(totals.pending)}</b>
          </span>
        </div>
        <div>
          <Trophy />
          <span>
            <small>Ganhadores</small>
            <b>{totals.winners}</b>
          </span>
        </div>
      </section>

      <section className="list-filters" aria-label="Filtros dos participantes">
        <label className="list-search">
          <Search />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome ou telefone"
          />
        </label>
        <div className="list-filter-grid">
          <label>
            <span>Situação</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
              <option value="all">Todos</option>
              <option value="pending">Com pendência</option>
              <option value="winners">Ganhadores</option>
              <option value="active">Com participação</option>
              <option value="inactive">Sem participação</option>
            </select>
          </label>
          <label>
            <span>Ordenar</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortFilter)}>
              <option value="spent">Maior valor gasto</option>
              <option value="wins">Mais vitórias</option>
              <option value="pending">Maior pendência</option>
              <option value="name">Ordem alfabética</option>
            </select>
          </label>
        </div>
        <div className="list-filter-meta">
          <span>
            <b>{filtered.length}</b>{" "}
            {filtered.length === 1 ? "participante encontrado" : "participantes encontrados"}
          </span>
          {hasActiveFilters && (
            <button type="button" onClick={clearFilters}>
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      <section className="participants-list" aria-live="polite">
        {pagination.items.map((participant) => (
          <article className="participant-card" key={participant.id}>
            <div className="participant-card-main">
              <div className="participant-avatar">
                <UserRound />
              </div>
              <div className="participant-identity">
                <h2>{participant.name}</h2>
                <a href={`tel:${participant.phone}`}>{formatPhone(participant.phone)}</a>
                {participant.notes && <small>{participant.notes}</small>}
              </div>
              <div className="participant-money">
                <small>Total pago</small>
                <b>{money.format(participant.spent)}</b>
                <span>
                  {participant.pending > 0 ? `${money.format(participant.pending)} pendente` : "Sem pendências"}
                </span>
              </div>
            </div>
            <div className="participant-metrics">
              <span>
                <b>{participant.history.length}</b> rifas
              </span>
              <span>
                <b>{participant.paidNumbers}</b> números pagos
              </span>
              <span>
                <b>{participant.reservedNumbers}</b> reservados
              </span>
              <span className={participant.wins.length ? "winner" : ""}>
                <b>{participant.wins.length}</b> vitórias
              </span>
            </div>
            <details>
              <summary>
                Ver histórico completo <ChevronDown />
              </summary>
              <div className="participant-history">
                {participant.wins.length > 0 && (
                  <div className="participant-wins">
                    <h3>
                      <Trophy /> Rifas ganhas
                    </h3>
                    {participant.wins.map((win) => (
                      <Link key={win.raffleId} href={`/?rifa=${win.raffleId}`}>
                        <span>
                          <b>{win.title}</b>
                          <small>
                            Resultado {win.drawResult} · número {String(win.winningNumber ?? "-").padStart(2, "0")}
                          </small>
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
                <h3>Participações</h3>
                {participant.history.map((item) => (
                  <Link key={item.id} href={`/?rifa=${item.id}`}>
                    <span>
                      <b>{item.title}</b>
                      <small>
                        {item.paid} pagos · {item.reserved} reservados
                      </small>
                    </span>
                    <strong>{money.format(item.spent)}</strong>
                  </Link>
                ))}
                {!participant.history.length && <p>Ainda não participou de nenhuma rifa.</p>}
              </div>
            </details>
          </article>
        ))}
        {!filtered.length && (
          <div className="participants-empty">
            <UsersRound />
            <h2>Nenhum participante encontrado</h2>
            <p>Ajuste a busca ou os filtros.</p>
          </div>
        )}
      </section>

      <ListPagination
        page={pagination.currentPage}
        totalPages={pagination.totalPages}
        totalItems={pagination.totalItems}
        start={pagination.start}
        end={pagination.end}
        onChange={setPage}
        label="participantes"
      />

      <ActionToast toast={toast} />
    </main>
  );
}
