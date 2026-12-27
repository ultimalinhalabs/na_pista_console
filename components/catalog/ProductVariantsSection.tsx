"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { createProductVariant, listProductVariants, updateProductVariant } from "../../lib/api/products";
import type { ProductUnit, ProductVariant, Visibility } from "../../lib/api/types";
import { formatMoney, unitLabel } from "../../lib/format";
import { slugify } from "../../lib/slug";
import { statusInfo } from "../../lib/status";
import { useAsync } from "../../lib/useAsync";
import { Section } from "../patterns/Page";
import { Badge, DataTable } from "../ui/Data";
import { Button } from "../ui/Button";
import { ErrorNotice } from "../ui/Feedback";
import { Field } from "../ui/Form";
import { Modal } from "../ui/Overlay";
import { useToast } from "../ui/Toast";
import { normalizePrice, UNIT_OPTIONS } from "./ProductForm";

/**
 * ADR-069 — Product size options / variants manager (e.g. "250 ml", "500 ml", "1 L", "Caixa 6 un").
 */
export function ProductVariantsSection({
  organizationId,
  productId,
  canEdit,
  onChanged,
}: {
  organizationId: string;
  productId: string;
  canEdit: boolean;
  onChanged?: () => void;
}) {
  const variants = useAsync(() => listProductVariants(organizationId, productId), [organizationId, productId]);
  const [editing, setEditing] = useState<ProductVariant | "new" | null>(null);
  const toast = useToast();

  return (
    <Section
      title="Opções / Variantes (Tamanhos e Formatos)"
      description="Adiciona tamanhos ou formatos com preços próprios (ex.: 250 ml, 500 ml, Caixa 12 un). Cada opção aparece seleccionável na Loja Online quando estiver Activa e Pública."
      actions={
        canEdit ? (
          <Button size="sm" variant="primary" icon={<Plus size={14} aria-hidden />} onClick={() => setEditing("new")}>
            Nova opção
          </Button>
        ) : undefined
      }
    >
      {variants.error ? (
        <ErrorNotice error={variants.error} />
      ) : (
        <DataTable
          rows={variants.data}
          rowKey={(v) => v.id}
          empty={{
            title: "Sem variantes configuradas",
            description: "O produto é vendido como item único usando o preço base. Adiciona opções se tiver tamanhos ou embalagens diferentes.",
          }}
          columns={[
            {
              key: "label",
              header: "Opção",
              wrap: true,
              cell: (v) => (
                <div className="stack-sm" style={{ gap: 2 }}>
                  <strong>{v.label}</strong>
                  <code className="mono subtle" style={{ fontSize: 11 }}>
                    {v.slug}
                  </code>
                </div>
              ),
            },
            { key: "size", header: "Medida", cell: (v) => `${Number(v.sizeAmount)} ${unitLabel(v.sizeUnit)}` },
            { key: "price", header: "Preço", numeric: true, cell: (v) => (v.price !== null ? formatMoney(v.price) : <Badge tone="warning">Sem preço</Badge>) },
            {
              key: "visibility",
              header: "Loja",
              cell: (v) => <Badge tone={statusInfo("visibility", v.visibility).tone}>{statusInfo("visibility", v.visibility).label}</Badge>,
            },
            { key: "status", header: "Estado", cell: (v) => <Badge tone={statusInfo("catalog", v.status).tone}>{statusInfo("catalog", v.status).label}</Badge> },
            {
              key: "actions",
              header: "Acções",
              srHeader: true,
              cell: (v) =>
                canEdit ? (
                  <Button size="sm" onClick={() => setEditing(v)}>
                    Editar
                  </Button>
                ) : null,
            },
          ]}
        />
      )}

      {editing !== null && (
        <VariantEditorModal
          organizationId={organizationId}
          productId={productId}
          variant={editing === "new" ? null : editing}
          nextPosition={(variants.data?.length ?? 0) + 1}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null);
            await variants.reload();
            onChanged?.();
            toast.success(editing === "new" ? `Opção "${saved.label}" adicionada.` : `Opção "${saved.label}" actualizada.`);
          }}
        />
      )}
    </Section>
  );
}

function VariantEditorModal({
  organizationId,
  productId,
  variant,
  nextPosition,
  onClose,
  onSaved,
}: {
  organizationId: string;
  productId: string;
  variant: ProductVariant | null;
  nextPosition: number;
  onClose: () => void;
  onSaved: (v: ProductVariant) => Promise<void>;
}) {
  const isNew = variant === null;
  const [label, setLabel] = useState(variant?.label ?? "");
  const [slug, setSlug] = useState(variant?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [sizeAmount, setSizeAmount] = useState(variant ? String(Number(variant.sizeAmount)) : "1");
  const [sizeUnit, setSizeUnit] = useState<ProductUnit>(variant?.sizeUnit ?? "UNIT");
  const [price, setPrice] = useState(variant?.price ? variant.price.replace(".", ",") : "");
  const [visibility, setVisibility] = useState<Visibility>(variant?.visibility ?? "PUBLIC");
  const [status, setStatus] = useState<"ACTIVE" | "ARCHIVED">(variant?.status ?? "ACTIVE");
  const [position, setPosition] = useState(String(variant?.position ?? nextPosition));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsedPrice = normalizePrice(price);
    if (parsedPrice === undefined) {
      setError(new Error("Preço inválido. Usa até 2 casas decimais (ex.: 2500,00)."));
      return;
    }
    const cleanSlug = (slug.trim() || slugify(label, 60)).toLowerCase();
    setBusy(true);
    setError(null);
    try {
      if (isNew) {
        const created = await createProductVariant(organizationId, productId, {
          label: label.trim(),
          slug: cleanSlug,
          sizeAmount: sizeAmount.replace(",", "."),
          sizeUnit,
          ...(parsedPrice !== null ? { price: parsedPrice } : {}),
          visibility,
          position: Number.parseInt(position, 10) || 0,
        });
        await onSaved(created);
      } else {
        const updated = await updateProductVariant(organizationId, productId, variant.id, {
          label: label.trim(),
          slug: cleanSlug,
          sizeAmount: sizeAmount.replace(",", "."),
          sizeUnit,
          price: parsedPrice,
          visibility,
          status,
          position: Number.parseInt(position, 10) || 0,
        });
        await onSaved(updated);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={isNew ? "Nova opção / variante" : `Editar opção: ${variant.label}`}>
      <form onSubmit={submit}>
        <div className="grid-2">
          <Field label="Rótulo *" hint="Ex.: 500 ml, Grande, Caixa 12 un">
            <input
              className="input"
              required
              maxLength={80}
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (!slugEdited) setSlug(slugify(e.target.value, 60));
              }}
            />
          </Field>
          <Field label="Slug *" hint="Ex.: 500ml">
            <input
              className="input mono"
              required
              maxLength={63}
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase());
              }}
            />
          </Field>
        </div>

        <div className="grid-3">
          <Field label="Quantidade / Medida *">
            <input className="input" required inputMode="decimal" value={sizeAmount} onChange={(e) => setSizeAmount(e.target.value)} />
          </Field>
          <Field label="Unidade *">
            <select className="select" value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value as ProductUnit)}>
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Ordem">
            <input className="input" type="number" min="0" value={position} onChange={(e) => setPosition(e.target.value)} />
          </Field>
        </div>

        <div className="grid-2">
          <Field label="Preço (Kz)">
            <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="ex.: 2500,00" />
          </Field>
          <Field label="Visibilidade na loja">
            <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value as Visibility)}>
              <option value="PUBLIC">Pública</option>
              <option value="PRIVATE">Privada</option>
            </select>
          </Field>
        </div>

        {!isNew && (
          <Field label="Estado">
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "ARCHIVED")}>
              <option value="ACTIVE">Activa</option>
              <option value="ARCHIVED">Arquivada</option>
            </select>
          </Field>
        )}

        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!label.trim()}>
            {isNew ? "Adicionar opção" : "Guardar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
