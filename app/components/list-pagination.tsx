"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export const PAGE_SIZE = 12;

export function paginateItems<T>(items: T[], page: number, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    currentPage,
    totalPages,
    totalItems: items.length,
    start: items.length ? start + 1 : 0,
    end: Math.min(start + pageSize, items.length),
  };
}

export function ListPagination({
  page,
  totalPages,
  totalItems,
  start,
  end,
  onChange,
  label = "itens",
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  start: number;
  end: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  if (totalItems <= PAGE_SIZE) return null;

  return (
    <nav className="list-pagination" aria-label="Paginação">
      <p>
        Mostrando <b>{start}</b>–<b>{end}</b> de <b>{totalItems}</b> {label}
      </p>
      <div className="list-pagination-controls">
        <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Página anterior">
          <ChevronLeft /> Anterior
        </button>
        <span>
          Página <b>{page}</b> de <b>{totalPages}</b>
        </span>
        <button type="button" onClick={() => onChange(page + 1)} disabled={page >= totalPages} aria-label="Próxima página">
          Próxima <ChevronRight />
        </button>
      </div>
    </nav>
  );
}
