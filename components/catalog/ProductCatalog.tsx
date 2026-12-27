"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Archive, Globe, LayoutGrid, List, Lock, Pencil, Plus, RotateCcw } from "lucide-react";
import { useSession } from "../../lib/session/SessionContext";
import { roleCan } from "../../lib/permissions";
import { listCategoriesPage } from "../../lib/api/categories";
import { archiveProduct, listProductsPage, updateProduct, type ProductSortField } from "../../lib/api/products";
import type { Product, Visibility } from "../../lib/api/types";
import { useAsync } from "../../lib/useAsync";
import { statusInfo } from "../../lib/status";
import { unitLabel } from "../../lib/format";
import { isEntitlementError, isForbidden } from "../../lib/errors";
import { FilterBar, PageHeader } from "../patterns/Page";
import { Badge, DataTable } from "../ui/Data";
import { Button } from "../ui/Button";
import { SearchInput } from "../ui/Form";
import { ConfirmDialog } from "../ui/Overlay";
import { EmptyState, ErrorNotice, ModuleUnavailable, PermissionDenied, Skeleton } from "../ui/Feedback";
import { Pagination } from "../ui/Pagination";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useToast } from "../ui/Toast";
import { ProductCard, ProductPrice } from "./ProductCard";
import { ProductFormDialog } from "./ProductForm";
import { TenantImage } from "./TenantImage";

export const CATALOG_PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 300;

type View = "grid" | "list";
type StatusOption = "ACTIVE" | "ARCHIVED" | "all";
type VisibilityOption = Visibility | "all";

const SORT_OPTIONS = {
  recent: { label: "Mais recentes", sort: "createdAt", order: "desc" },
  oldest: { label: "Mais antigos", sort: "createdAt", order: "asc" },
  name: { label: "Nome (A–Z)", sort: "name", order: "asc" },
  "name-desc": { label: "Nome (Z–A)", sort: "name", order: "desc" },
} as const satisfies Record<string, { label: string; sort: ProductSortField; order: "asc" | "desc" }>;
type SortKey = keyof typeof SORT_OPTIONS;

function readParam<T extends string>(params: URLSearchParams | null, key: string, allowed: readonly T[], fallback: T): T {
  const value = params?.get(key);
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function ProductCatalog() {
  const { organizationId: org } = useParams<{ organizationId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { identity } = useSession();
  const toast = useToast();

  const roleKey = identity?.memberships.find((m) => m.organizationId === org)?.roleKey;
  const canCreate = roleCan(roleKey, "products.create");
  const canUpdate = roleCan(roleKey, "products.update");
  const canArchive = roleCan(roleKey, "products.delete");

  const [view, setView] = useState<View>(() => readParam(searchParams, "view", ["grid", "list"], "grid"));
  const [status, setStatus] = useState<StatusOption>(() => readParam(searchParams, "status", ["ACTIVE", "ARCHIVED", "all"], "ACTIVE"));
  const [visibility, setVisibility] = useState<VisibilityOption>(() => readParam(searchParams, "visibility", ["PUBLIC", "PRIVATE", "all"], "all"));
  const [sortKey, setSortKey] = useState<SortKey>(() => readParam(searchParams, "sort", Object.keys(SORT_OPTIONS) as SortKey[], "recent"));
  const [categoryId, setCategoryId] = useState(() => searchParams?.get("category") ?? "");
  const [search, setSearch] = useState(() => searchParams?.get("q") ?? "");
  const [query, setQuery] = useState(() => (searchParams?.get("q") ?? "").trim());
  const [page, setPage] = useState(() => Math.max(1, Math.floor(Number(searchParams?.get("page"))) || 1));
  const [creating, setCreating] = useState(() => searchParams?.get("new") === "1");
  const [editing, setEditing] = useState<Product | null>(null);
  const [archiving, setArchiving] = useState<Product | null>(null);

  useEffect(() => {
    const term = search.trim();
    if (term === query) return;
    const timer = setTimeout(() => {
      setQuery(term);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (view !== "grid") params.set("view", view);
    if (status !== "ACTIVE") params.set("status", status);
    if (visibility !== "all") params.set("visibility", visibility);
    if (sortKey !== "recent") params.set("sort", sortKey);
    if (categoryId) params.set("category", categoryId);
    if (query) params.set("q", query);
    if (page > 1) params.set("page", String(page));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [view, status, visibility, sortKey, categoryId, query, page, pathname, router]);

  const sortCfg = SORT_OPTIONS[sortKey];
  const products = useAsync(
    () =>
      listProductsPage(org, {
        status: status === "all" ? undefined : status,
        visibility: visibility === "all" ? undefined : visibility,
        categoryId: categoryId || undefined,
        q: query || undefined,
        page,
        pageSize: CATALOG_PAGE_SIZE,
        sort: sortCfg.sort,
        order: sortCfg.order,
      }),
    [org, status, visibility, categoryId, query, page, sortCfg.sort, sortCfg.order],
  );
  const categories = useAsync(async () => (await listCategoriesPage(org, { pageSize: 100, sort: "name", order: "asc" })).data, [org]);

  const categoryName = (id: string | null) => (id ? (categories.data?.find((c) => c.id === id)?.name ?? null) : null);

  async function handleReactivate(product: Product) {
    try {
      await updateProduct(org, product.id, { status: "ACTIVE" });
      toast.success(`"${product.name}" reactivado.`);
      await products.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível reactivar.");
    }
  }

  if (products.error) {
    return (
      <div>
        <PageHeader title="Produtos" />
        {isEntitlementError(products.error) ? (
          <ModuleUnavailable moduleName="Produtos" />
        ) : isForbidden(products.error) ? (
          <PermissionDenied />
        ) : (
          <ErrorNotice error={products.error} />
        )}
      </div>
    );
  }

  const rows = products.data?.data ?? null;
  const pagination = products.data?.pagination ?? null;

  return (
    <div>
      <PageHeader
        title="Produtos"
        description="Gere o teu catálogo comercial com fotografias, variantes/tamanhos, unidades de venda e publicação directa na Loja Online."
        actions={
          <>
            <SegmentedControl
              label="Vista do catálogo"
              value={view}
              onChange={setView}
              options={[
                {
                  value: "grid",
                  label: (
                    <>
                      <LayoutGrid size={14} aria-hidden /> Grelha
                    </>
                  ),
                },
                {
                  value: "list",
                  label: (
                    <>
                      <List size={14} aria-hidden /> Lista
                    </>
                  ),
                },
              ]}
            />
            {canCreate && (
              <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => setCreating(true)}>
                Novo produto
              </Button>
            )}
          </>
        }
      />

      <FilterBar>
        <SearchInput label="Pesquisar produtos…" value={search} onChange={(e) => setSearch(e.target.value)} onSubmit={() => { setQuery(search.trim()); setPage(1); }} />
        <select
          className="select"
          aria-label="Estado"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as StatusOption);
            setPage(1);
          }}
        >
          <option value="ACTIVE">Activos</option>
          <option value="ARCHIVED">Arquivados</option>
          <option value="all">Todos os estados</option>
        </select>
        <select
          className="select"
          aria-label="Visibilidade"
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value as VisibilityOption);
            setPage(1);
          }}
        >
          <option value="all">Toda a visibilidade</option>
          <option value="PUBLIC">Públicos (loja)</option>
          <option value="PRIVATE">Privados</option>
        </select>
        <select
          className="select"
          aria-label="Categoria"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas as categorias</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="select"
          aria-label="Ordenar por"
          value={sortKey}
          onChange={(e) => {
            setSortKey(e.target.value as SortKey);
            setPage(1);
          }}
        >
          {Object.entries(SORT_OPTIONS).map(([k, opt]) => (
            <option key={k} value={k}>
              {opt.label}
            </option>
          ))}
        </select>
      </FilterBar>

      {rows === null ? (
        <div className="product-grid" role="status" aria-live="polite">
          <span className="sr-only">A carregar…</span>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card stack-sm">
              <Skeleton height={150} />
              <Skeleton width="70%" />
              <Skeleton width="40%" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nenhum produto encontrado"
          description={query || categoryId || visibility !== "all" ? "Tenta ajustar os filtros ou limpar a pesquisa." : "Adiciona o teu primeiro produto com fotografia, preço e categoria."}
          action={
            canCreate && !query && !categoryId ? (
              <Button variant="primary" onClick={() => setCreating(true)}>
                + Adicionar primeiro produto
              </Button>
            ) : undefined
          }
        />
      ) : view === "grid" ? (
        <ul className="product-grid">
          {rows.map((p) => (
            <ProductCard
              key={p.id}
              organizationId={org}
              product={p}
              categoryName={categoryName(p.categoryId)}
              canEdit={canUpdate}
              canArchive={canArchive}
              onEdit={setEditing}
              onArchive={setArchiving}
              onReactivate={handleReactivate}
            />
          ))}
        </ul>
      ) : (
        <DataTable
          rows={rows}
          rowKey={(p) => p.id}
          columns={[
            {
              key: "name",
              header: "Produto",
              wrap: true,
              cell: (p) => (
                <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                  <div style={{ width: 42, height: 34, borderRadius: 6, overflow: "hidden", flex: "none", background: "var(--np-surface-graphite)" }}>
                    <TenantImage
                      organizationId={org}
                      mediaId={p.primaryImage?.id}
                      publicUrl={p.primaryImage?.publicUrl}
                      alt={p.primaryImage?.alt ?? p.name}
                      fit={p.primaryImage?.fit ?? "cover"}
                      version={p.primaryImage?.version}
                    />
                  </div>
                  <div className="stack-sm" style={{ gap: 1 }}>
                    <Link href={`/o/${org}/products/${p.id}`} style={{ fontWeight: 600 }}>
                      {p.name}
                    </Link>
                    {p.slug && <code className="mono subtle" style={{ fontSize: 11 }}>/{p.slug}</code>}
                  </div>
                </div>
              ),
            },
            { key: "category", header: "Categoria", cell: (p) => categoryName(p.categoryId) ?? "—" },
            { key: "unit", header: "Unidade", cell: (p) => unitLabel(p.unit) },
            { key: "price", header: "Preço", numeric: true, cell: (p) => <ProductPrice product={p} /> },
            {
              key: "visibility",
              header: "Loja",
              cell: (p) =>
                (p.visibility ?? "PRIVATE") === "PUBLIC" ? (
                  <Badge tone="success">
                    <Globe size={11} aria-hidden /> Público
                  </Badge>
                ) : (
                  <Badge>
                    <Lock size={11} aria-hidden /> Privado
                  </Badge>
                ),
            },
            { key: "status", header: "Estado", cell: (p) => <Badge tone={statusInfo("catalog", p.status).tone}>{statusInfo("catalog", p.status).label}</Badge> },
            {
              key: "actions",
              header: "Acções",
              srHeader: true,
              cell: (p) => (
                <span className="row">
                  {canUpdate && p.status === "ACTIVE" && (
                    <Button size="sm" icon={<Pencil size={13} aria-hidden />} onClick={() => setEditing(p)}>
                      Editar
                    </Button>
                  )}
                  {canUpdate && p.status === "ARCHIVED" && (
                    <Button size="sm" icon={<RotateCcw size={13} aria-hidden />} onClick={() => handleReactivate(p)}>
                      Reactivar
                    </Button>
                  )}
                  {canArchive && p.status === "ACTIVE" && (
                    <Button size="sm" variant="danger" icon={<Archive size={13} aria-hidden />} onClick={() => setArchiving(p)}>
                      Arquivar
                    </Button>
                  )}
                </span>
              ),
            },
          ]}
        />
      )}

      {pagination && (
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} pageSize={pagination.pageSize} onPageChange={setPage} />
      )}

      {(creating || editing) && (
        <ProductFormDialog
          organizationId={org}
          categories={categories.data ?? []}
          product={editing ?? undefined}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            void products.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        title="Arquivar produto?"
        description={
          archiving
            ? `"${archiving.name}" deixa de aparecer na loja online e não pode ser adicionado a novos pedidos. Pedidos existentes mantêm-se intactos.`
            : ""
        }
        confirmLabel="Arquivar"
        onConfirm={async () => {
          if (!archiving) return;
          await archiveProduct(org, archiving.id);
          toast.success("Produto arquivado.");
          await products.reload();
        }}
      />
    </div>
  );
}
