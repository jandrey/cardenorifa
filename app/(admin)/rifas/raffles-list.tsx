"use client";

import { ChevronRight, Plus, Search, TicketCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createRaffle, deleteRaffle, type CreateRaffleInput } from "@/app/actions";
import { CreateRaffleForm, type DefaultPixOption, type TemplateOption } from "@/app/components/create-raffle-form";
import { ListPagination, PAGE_SIZE, paginateItems } from "@/app/components/list-pagination";
import { ActionToast, ConfirmDialog, setFlashToast, type ConfirmOptions, type ToastState } from "@/app/ui-feedback";

type RaffleListItem = {
  id: string;
  title: string;
  prize: string;
  price: string;
  size: number;
  drawDate: string;
  drawResult: string;
  resultPublishedAt: Date | null;
  updatedAt: Date;
  soldCount: number;
  paidCount: number;
};

type StatusFilter = "all" | "open" | "selling" | "sold_out" | "with_result";
type SizeFilter = "all" | "25" | "100";
type SortFilter = "updated" | "title" | "progress" | "cash";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

function currency(value: string | number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export function RafflesList({
  initialItems,
  templates = [],
  defaultPix,
}: {
  initialItems: RaffleListItem[];
  templates?: TemplateOption[];
  defaultPix?: DefaultPixOption;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [size, setSize] = useState<SizeFilter>("all");
  const [sort, setSort] = useState<SortFilter>("updated");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [confirmation, setConfirmation] = useState<ConfirmOptions | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setPage(1);
  }, [search, status, size, sort]);

  const filtered = useMemo(() => {
    const term = normalize(search);
    const list = items.filter((item) => {
      const availableCount = item.size - item.soldCount;
      const hasResult = Boolean(item.resultPublishedAt || item.drawResult);
      const matchesSearch =
        !term ||
        normalize(`${item.title} ${item.prize} ${item.drawDate}`).includes(term);
      const matchesSize = size === "all" || String(item.size) === size;
      const matchesStatus =
        status === "all" ||
        (status === "open" && availableCount === item.size) ||
        (status === "selling" && availableCount > 0 && item.soldCount > 0) ||
        (status === "sold_out" && availableCount === 0) ||
        (status === "with_result" && hasResult);
      return matchesSearch && matchesSize && matchesStatus;
    });

    return [...list].sort((left, right) => {
      if (sort === "title") return left.title.localeCompare(right.title, "pt-BR");
      if (sort === "progress") return right.soldCount / right.size - left.soldCount / left.size;
      if (sort === "cash") return right.paidCount * Number(right.price) - left.paidCount * Number(left.price);
      return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
    });
  }, [items, search, status, size, sort]);

  const pagination = useMemo(() => paginateItems(filtered, page, PAGE_SIZE), [filtered, page]);

  const notify = (message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const create = (data: CreateRaffleInput) =>
    startTransition(async () => {
      try {
        const id = await createRaffle(data);
        setFlashToast("Rifa criada. Agora você já pode vender os números.");
        router.push(`/?rifa=${id}`);
      } catch {
        notify("Não foi possível criar a rifa. Tente novamente.", "error");
      }
    });

  const remove = (item: RaffleListItem) => {
    setConfirmation({
      title: `Apagar “${item.title}”?`,
      description: "A rifa e todos os números reservados ou pagos serão apagados. Esta ação não pode ser desfeita.",
      confirmLabel: "Apagar rifa",
      tone: "danger",
      onConfirm: () =>
        startTransition(async () => {
          try {
            const result = await deleteRaffle(item.id);
            setItems((current) => {
              const next = current.filter((raffle) => raffle.id !== result.deletedId);
              if (!result.replacement) return next;
              return [
                {
                  ...result.replacement,
                  soldCount: 0,
                  paidCount: 0,
                },
                ...next,
              ];
            });
            notify("Rifa apagada.");
          } catch {
            notify("Não foi possível excluir a rifa. Tente novamente.", "error");
          }
        }),
    });
  };

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setSize("all");
    setSort("updated");
  };

  const hasActiveFilters = Boolean(search.trim()) || status !== "all" || size !== "all" || sort !== "updated";

  return (
    <main className="page-shell">
      <header className="page-hero">
        <div className="page-hero-copy">
          <span>Caderno</span>
          <h1>Todas as rifas</h1>
          <p>Abra uma cartela, acompanhe o progresso e organize sorteios.</p>
        </div>
        <button
          className="page-hero-action"
          onClick={() => setShowCreate((current) => !current)}
          disabled={pending}
          type="button"
        >
          {showCreate ? <><X /> Fechar</> : <><Plus /> Nova rifa</>}
        </button>
      </header>

      {showCreate && (
        <section className="create-raffle-panel" aria-label="Criar nova rifa">
          <div className="create-raffle-panel-copy">
            <span>Nova cartela</span>
            <h2>Defina os critérios da rifa</h2>
            <p>Informe título, valor, tamanho e prêmio antes de criar.</p>
          </div>
          <CreateRaffleForm pending={pending} templates={templates} defaultPix={defaultPix} onSubmit={create} />
        </section>
      )}

      <section className="list-filters" aria-label="Filtros das rifas">
        <label className="list-search">
          <Search />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por título, prêmio ou data"
          />
        </label>
        <div className="list-filter-grid">
          <label>
            <span>Situação</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
              <option value="all">Todas</option>
              <option value="open">Sem vendas</option>
              <option value="selling">Em venda</option>
              <option value="sold_out">Esgotadas</option>
              <option value="with_result">Com resultado</option>
            </select>
          </label>
          <label>
            <span>Tamanho</span>
            <select value={size} onChange={(event) => setSize(event.target.value as SizeFilter)}>
              <option value="all">25 e 100</option>
              <option value="25">25 bichos</option>
              <option value="100">100 dezenas</option>
            </select>
          </label>
          <label>
            <span>Ordenar</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortFilter)}>
              <option value="updated">Mais recentes</option>
              <option value="title">Nome A–Z</option>
              <option value="progress">Maior progresso</option>
              <option value="cash">Maior caixa</option>
            </select>
          </label>
        </div>
        <div className="list-filter-meta">
          <span>
            <b>{filtered.length}</b> {filtered.length === 1 ? "rifa encontrada" : "rifas encontradas"}
          </span>
          {hasActiveFilters && (
            <button type="button" onClick={clearFilters}>
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      <section className="raffles-full-list" aria-live="polite">
        {pagination.items.map((item) => {
          const reservedCount = item.soldCount - item.paidCount;
          const availableCount = item.size - item.soldCount;
          const percentage = Math.round((item.soldCount / item.size) * 100);
          const hasResult = Boolean(item.resultPublishedAt || item.drawResult);
          return (
            <article key={item.id} className="raffle-card">
              <Link href={`/?rifa=${item.id}`} className="raffle-card-main">
                <div className="raffle-card-heading">
                  <span>
                    <TicketCheck />
                    <b>{item.size} números</b>
                  </span>
                  <small>
                    {hasResult ? `Resultado ${item.drawResult || "publicado"}` : `Atualizada em ${dateFormatter.format(new Date(item.updatedAt))}`}
                  </small>
                </div>
                <h2>{item.title}</h2>
                <p>{item.prize || "Prêmio ainda não informado"}</p>
                <div className="raffle-card-progress">
                  <i style={{ width: `${percentage}%` }} />
                </div>
                <div className="raffle-card-stats">
                  <span>
                    <b>{item.paidCount}</b> pagos
                  </span>
                  <span>
                    <b>{reservedCount}</b> reservados
                  </span>
                  <span>
                    <b>{availableCount}</b> livres
                  </span>
                  <span>
                    <b>{currency(item.price)}</b> cada
                  </span>
                </div>
              </Link>
              <div className="raffle-card-actions">
                <button aria-label={`Excluir ${item.title}`} onClick={() => remove(item)} disabled={pending}>
                  <Trash2 />
                </button>
                <Link href={`/?rifa=${item.id}`}>
                  Abrir rifa <ChevronRight />
                </Link>
              </div>
            </article>
          );
        })}
        {!filtered.length && (
          <div className="raffles-empty">
            <Search />
            <h2>Nenhuma rifa encontrada</h2>
            <p>Ajuste a busca ou os filtros, ou crie uma nova cartela.</p>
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
        label="rifas"
      />

      <ConfirmDialog confirmation={confirmation} pending={pending} onClose={() => setConfirmation(null)} />
      <ActionToast toast={toast} />
    </main>
  );
}
