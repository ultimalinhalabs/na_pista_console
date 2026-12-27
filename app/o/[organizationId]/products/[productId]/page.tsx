"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Archive, Boxes, CheckCircle2, CircleAlert, Globe, Lock, Pencil, RotateCcw } from "lucide-react";
import { useSession } from "../../../../../lib/session/SessionContext";
import { roleCan } from "../../../../../lib/permissions";
import { listAuditEvents } from "../../../../../lib/api/audit";
import { listCategoriesPage } from "../../../../../lib/api/categories";
import { getInventoryBalance } from "../../../../../lib/api/inventory";
import { archiveProduct, getProduct, getProductImage, removeProductImage, updateProduct, uploadProductImage } from "../../../../../lib/api/products";
import { ApiError } from "../../../../../lib/api/errors";
import type { AuditEvent, Product } from "../../../../../lib/api/types";
import { useAsync } from "../../../../../lib/useAsync";
import { statusInfo } from "../../../../../lib/status";
import { displayQuantity, formatMoney, unitLabel } from "../../../../../lib/format";
import { localDateTime } from "../../../../../lib/datetime";
import { useOrganizationTimezone } from "../../../../../lib/appointments/components";
import { DetailGuard } from "../../../../../components/patterns/DetailGuard";
import { ResourceHeader, Section } from "../../../../../components/patterns/Page";
import { Badge, DetailList, Timeline, type TimelineItem } from "../../../../../components/ui/Data";
import { ErrorNotice, Skeleton } from "../../../../../components/ui/Feedback";
import { Button, ButtonLink } from "../../../../../components/ui/Button";
import { ConfirmDialog } from "../../../../../components/ui/Overlay";
import { useToast } from "../../../../../components/ui/Toast";
import { ImageUploadCard } from "../../../../../components/catalog/ImageDropzone";
import { ProductFormDialog } from "../../../../../components/catalog/ProductForm";
import { ProductVariantsSection } from "../../../../../components/catalog/ProductVariantsSection";

export default function ProductDetailPage() {
  const params = useParams<{ organizationId: string; productId: string }>();
  const org = params.organizationId;
  const product = useAsync(() => getProduct(org, params.productId), [org, params.productId]);
  return (
    <DetailGuard state={product} resourceLabel="Produto" backHref={`/o/${org}/products`} backLabel="Produtos" moduleName="Produtos">
      {(p) => <ProductDetail organizationId={org} product={p} onChange={product.setData} onReload={product.reload} />}
    </DetailGuard>
  );
}

const FIELD_LABELS: Record<string, string> = {
  name: "nome",
  description: "descrição",
  categoryId: "categoria",
  price: "preço",
  unit: "unidade",
  status: "estado",
  visibility: "visibilidade",
  slug: "slug",
};

function describeEvent(event: AuditEvent): { label: string; tone: TimelineItem["tone"] } {
  if (event.action === "product.created") return { label: "Produto criado", tone: "gold" };
  if (event.action === "product.deleted") return { label: "Arquivado", tone: "warning" };
  if (event.action === "product.image_set") return { label: "Imagem actualizada", tone: "success" };
  if (event.action === "product.image_removed") return { label: "Imagem removida", tone: "warning" };
  if (event.action === "product.updated") {
    const fields = Array.isArray(event.metadata?.changedFields)
      ? (event.metadata.changedFields as unknown[]).filter((f): f is string => typeof f === "string")
      : [];
    const named = fields.map((f) => FIELD_LABELS[f] ?? f);
    return { label: named.length ? `Alterado: ${named.join(", ")}` : "Alterado", tone: "neutral" };
  }
  return { label: event.action, tone: "neutral" };
}

function CheckItem({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li>
      {ok ? (
        <CheckCircle2 size={15} style={{ color: "var(--np-success)", flex: "none" }} aria-hidden />
      ) : (
        <CircleAlert size={15} style={{ color: "var(--np-warning)", flex: "none" }} aria-hidden />
      )}
      <span className={ok ? undefined : "muted"}>{label}</span>
    </li>
  );
}

function ProductDetail({
  organizationId,
  product,
  onChange,
  onReload,
}: {
  organizationId: string;
  product: Product;
  onChange: (p: Product) => void;
  onReload: () => Promise<void>;
}) {
  const { identity } = useSession();
  const roleKey = identity?.memberships.find((m) => m.organizationId === organizationId)?.roleKey;
  const canEdit = roleCan(roleKey, "products.update");
  const canArchive = roleCan(roleKey, "products.delete");
  const canSeeStock = roleCan(roleKey, "inventory.read");
  const canSeeHistory = roleCan(roleKey, "audit.read");
  const tz = useOrganizationTimezone(organizationId);
  const toast = useToast();

  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [reactivating, setReactivating] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const categories = useAsync(async () => (await listCategoriesPage(organizationId, { pageSize: 100, sort: "name", order: "asc" })).data, [organizationId]);
  const image = useAsync(() => getProductImage(organizationId, product.id), [organizationId, product.id]);
  const balance = useAsync(
    () =>
      getInventoryBalance(organizationId, product.id).catch((err) => {
        if (err instanceof ApiError && err.code === "INVENTORY_NOT_FOUND") return null;
        throw err;
      }),
    [organizationId, product.id],
    { enabled: canSeeStock },
  );
  const history = useAsync(
    () => listAuditEvents(organizationId, { resourceType: "product", resourceId: product.id, pageSize: 15 }),
    [organizationId, product.id, product.updatedAt],
    { enabled: canSeeHistory },
  );

  const category = product.categoryId ? (categories.data?.find((c) => c.id === product.categoryId) ?? null) : null;
  const st = statusInfo("catalog", product.status);
  const vis = product.visibility ?? "PRIVATE";
  const when = (iso: string) => (tz.timezone ? localDateTime(iso, tz.timezone) : new Date(iso).toLocaleString("pt-PT"));
  const base = `/o/${organizationId}`;

  async function reactivate() {
    setReactivating(true);
    setError(null);
    try {
      onChange(await updateProduct(organizationId, product.id, { status: "ACTIVE" }));
      toast.success("Produto reactivado.");
    } catch (err) {
      setError(err);
    } finally {
      setReactivating(false);
    }
  }

  const categoryReady = !category || (category.status === "ACTIVE" && (category.visibility ?? "PRIVATE") === "PUBLIC");
  const priceReady = product.price !== null || (product.variantCount ?? 0) > 0;
  const readyForStorefront = product.status === "ACTIVE" && vis === "PUBLIC" && Boolean(product.slug) && categoryReady && priceReady;

  const timelineItems: TimelineItem[] = history.data && history.data.length > 0
    ? history.data.map((ev) => ({ key: ev.id, ...describeEvent(ev), at: when(ev.createdAt) }))
    : [
        { key: "created", label: "Produto criado", at: when(product.createdAt), tone: "gold" },
        ...(product.updatedAt !== product.createdAt ? [{ key: "updated", label: "Última alteração", at: when(product.updatedAt) }] : []),
      ];

  return (
    <div>
      <ResourceHeader
        name={product.name}
        status={
          <span className="row">
            <Badge tone={st.tone}>{st.label}</Badge>
            <Badge tone={vis === "PUBLIC" ? "success" : "neutral"}>
              {vis === "PUBLIC" ? (
                <span className="row" style={{ gap: 4 }}>
                  <Globe size={11} aria-hidden /> Público na loja
                </span>
              ) : (
                <span className="row" style={{ gap: 4 }}>
                  <Lock size={11} aria-hidden /> Privado
                </span>
              )}
            </Badge>
          </span>
        }
        subtitle={
          product.price !== null
            ? `${formatMoney(product.price)} / ${unitLabel(product.unit)}${category ? ` · ${category.name}` : ""}`
            : category
              ? category.name
              : "Sem preço base"
        }
        breadcrumbs={[{ label: "Produtos", href: `${base}/products` }, { label: product.name }]}
        actions={
          <>
            {canSeeStock && (
              <ButtonLink href={`${base}/inventory/${product.id}`} icon={<Boxes size={15} aria-hidden />}>
                Stock
              </ButtonLink>
            )}
            {canArchive && product.status === "ACTIVE" && (
              <Button variant="danger" icon={<Archive size={15} aria-hidden />} onClick={() => setArchiving(true)}>
                Arquivar
              </Button>
            )}
            {canEdit && product.status === "ARCHIVED" && (
              <Button icon={<RotateCcw size={15} aria-hidden />} loading={reactivating} onClick={reactivate}>
                Reactivar
              </Button>
            )}
            {canEdit && product.status === "ACTIVE" && (
              <Button variant="primary" icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(true)}>
                Editar produto
              </Button>
            )}
          </>
        }
      />

      {error ? <ErrorNotice error={error} /> : null}

      <div className="product-detail-layout">
        <div className="stack">
          <Section title="Fotografia do produto">
            <ImageUploadCard
              organizationId={organizationId}
              current={image.data}
              defaultAlt={product.name}
              canEdit={canEdit}
              onUpload={async (payload) => {
                const res = await uploadProductImage(organizationId, product.id, payload);
                image.setData(res.image);
                await onReload();
                toast.success(res.changed ? "Fotografia guardada e optimizada em WebP." : "Imagem mantida (idêntica à actual).");
              }}
              onRemove={async () => {
                await removeProductImage(organizationId, product.id);
                image.setData(null);
                await onReload();
                toast.success("Fotografia removida.");
              }}
            />
          </Section>

          <Section title="Publicação na Loja Online" actions={<Link href={`${base}/storefront`}>Configurar loja</Link>}>
            <div className="card stack-sm">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>Estado na vitrine</strong>
                <Badge tone={readyForStorefront ? "success" : "warning"}>{readyForStorefront ? "Visível e encomendável" : "Não listado na loja"}</Badge>
              </div>
              <ul className="checklist">
                <CheckItem ok={product.status === "ACTIVE"} label="Produto em estado Activo" />
                <CheckItem ok={vis === "PUBLIC"} label="Visibilidade definida como Público" />
                <CheckItem ok={Boolean(product.slug)} label={product.slug ? `Slug configurado (/${product.slug})` : "Slug em falta (ex.: double-cheese)"} />
                <CheckItem ok={priceReady} label={priceReady ? "Preço base ou opção com preço definido" : "Sem preço (adiciona preço base ou uma variante)"} />
                <CheckItem ok={categoryReady} label={categoryReady ? "Categoria compatível (ou sem categoria)" : "A categoria associada está Privada ou Arquivada"} />
              </ul>
            </div>
          </Section>
        </div>

        <div className="stack">
          <Section title="Detalhes comerciais">
            <div className="card">
              <DetailList
                items={[
                  { label: "Nome", value: <strong>{product.name}</strong> },
                  { label: "Categoria", value: category ? category.name : "Sem categoria" },
                  { label: "Unidade", value: unitLabel(product.unit) },
                  { label: "Preço base", value: product.price !== null ? formatMoney(product.price) : <Badge tone="warning">Sem preço base</Badge> },
                  { label: "Slug (URL)", value: product.slug ? <code className="mono">{product.slug}</code> : <span className="subtle">não definido</span> },
                  { label: "Descrição", value: product.description ? <span style={{ whiteSpace: "pre-line" }}>{product.description}</span> : <span className="subtle">—</span> },
                ]}
              />
            </div>
          </Section>

          <ProductVariantsSection organizationId={organizationId} productId={product.id} canEdit={canEdit} onChanged={() => void onReload()} />

          {canSeeStock && (
            <Section title="Inventário" actions={<Link href={`${base}/inventory/${product.id}`}>Ver movimentos</Link>}>
              <div className="card">
                {balance.loading ? (
                  <Skeleton height={20} />
                ) : balance.error ? (
                  <ErrorNotice error={balance.error} />
                ) : balance.data ? (
                  <DetailList items={[{ label: "Saldo actual", value: `${displayQuantity(balance.data.quantity)} ${unitLabel(balance.data.productUnit)}` }]} />
                ) : (
                  <span className="muted">Ainda não existe stock registado para este produto.</span>
                )}
              </div>
            </Section>
          )}

          <Section title="Histórico">
            <Timeline label="Histórico do produto" items={timelineItems} />
          </Section>
        </div>
      </div>

      {editing && (
        <ProductFormDialog
          organizationId={organizationId}
          categories={categories.data ?? []}
          product={product}
          onClose={() => setEditing(false)}
          onSaved={async (saved) => {
            setEditing(false);
            onChange(saved);
            await image.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        title="Arquivar produto?"
        description={`"${product.name}" deixa de aparecer na loja online e não pode ser adicionado a novos pedidos. Pode ser reactivado a qualquer momento.`}
        confirmLabel="Arquivar"
        onConfirm={async () => {
          onChange(await archiveProduct(organizationId, product.id));
          toast.success("Produto arquivado.");
        }}
      />
    </div>
  );
}
