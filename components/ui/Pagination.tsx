"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (next: number) => void;
}) {
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <nav className="pagination" aria-label="Paginação">
      <p className="pagination-range">
        A mostrar <strong>{start}–{end}</strong> de <strong>{total}</strong>
      </p>
      {totalPages > 1 && (
        <div className="row">
          <Button size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} icon={<ChevronLeft size={14} aria-hidden />}>
            Anterior
          </Button>
          <span className="pagination-page">
            Página {page} de {totalPages}
          </span>
          <Button size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            Seguinte <ChevronRight size={14} aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  );
}
