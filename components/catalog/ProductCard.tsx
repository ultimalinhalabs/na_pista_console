"use client";

import Link from "next/link";
import { Archive, Globe, Layers, Lock, Pencil, RotateCcw } from "lucide-react";
import type { Product } from "../../lib/api/types";
import { formatMoney, unitLabel } from "../../lib/format";
import { statusInfo } from "../../lib/status";
import { Badge } from "../ui/Data";
import { Button } from "../ui/Button";
import { TenantImage } from "./TenantImage";

export function ProductPrice({ product }: { product: Product }) {
  if (product.price !== null) {
    return (
      <span className="product-card-price">
        {formatMoney(product.price)}{" "}
        <span className="subtle" style={{ fontSize: 12, fontWeight: 400 }}>
          / {unitLabel(product.unit)}
        </span>
      </span>
    );
  }
  if ((product.variantCount ?? 0) > 0) {
    return <Badge tone="gold">Preço por opção ({product.variantCount})</Badge>;
  }
  return <Badge tone="warning">Sem preço</Badge>;
}

export function ProductCard({
  organizationId,
  product,
  categoryName,
  canEdit,
  canArchive,
  onEdit,
  onArchive,
  onReactivate,
}: {
  organizationId: string;
  product: Product;
  categoryName: string | null;
  canEdit: boolean;
  canArchive: boolean;
  onEdit: (product: Product) => void;
  onArchive: (product: Product) => void;
  onReactivate: (product: Product) => void;
}) {
  const detailHref = `/o/${organizationId}/products/${product.id}`;
  const vis = product.visibility ?? "PRIVATE";
  const st = statusInfo("catalog", product.status);
  const variantCount = product.variantCount ?? 0;

  return (
    <li className={`product-card${product.status === "ARCHIVED" ? " product-card-archived" : ""}`}>
      <Link href={detailHref} className="product-card-media" aria-label={`Ver ${product.name}`}>
        <TenantImage
          organizationId={organizationId}
          mediaId={product.primaryImage?.id}
          publicUrl={product.primaryImage?.publicUrl}
          alt={product.primaryImage?.alt ?? product.name}
          fit={product.primaryImage?.fit ?? "cover"}
          version={product.primaryImage?.version}
        />
        <div className="product-card-badges">
          {vis === "PUBLIC" ? (
            <Badge tone="success">
              <span className="row" style={{ gap: 4 }}>
                <Globe size={11} aria-hidden /> Público
              </span>
            </Badge>
          ) : (
            <Badge>
              <span className="row" style={{ gap: 4 }}>
                <Lock size={11} aria-hidden /> Privado
              </span>
            </Badge>
          )}
          {product.status === "ARCHIVED" && <Badge tone={st.tone}>{st.label}</Badge>}
        </div>
      </Link>

      <div className="product-card-body">
        <div className="stack-sm" style={{ gap: 4 }}>
          <Link href={detailHref} className="product-card-title">
            {product.name}
          </Link>
          <span className="subtle" style={{ fontSize: 12 }}>
            {categoryName ?? "Sem categoria"}
            {product.slug ? <> · <code className="mono" style={{ fontSize: 11 }}>/{product.slug}</code></> : null}
          </span>
        </div>

        {product.description && (
          <p className="muted" style={{ margin: 0, fontSize: 13, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {product.description}
          </p>
        )}

        <div className="row" style={{ marginTop: "auto", justifyContent: "space-between", alignItems: "center" }}>
          <ProductPrice product={product} />
          {variantCount > 0 && (
            <span className="badge" title="Opções / tamanhos activos">
              <span className="row" style={{ gap: 4 }}>
                <Layers size={11} aria-hidden /> {variantCount}
              </span>
            </span>
          )}
        </div>
      </div>

      {(canEdit || canArchive) && (
        <div className="product-card-footer">
          {canEdit && product.status === "ACTIVE" && (
            <Button size="sm" icon={<Pencil size={13} aria-hidden />} onClick={() => onEdit(product)}>
              Editar
            </Button>
          )}
          {canEdit && product.status === "ARCHIVED" && (
            <Button size="sm" icon={<RotateCcw size={13} aria-hidden />} onClick={() => onReactivate(product)}>
              Reactivar
            </Button>
          )}
          <span className="spacer" />
          <Link href={detailHref} className="muted" style={{ fontSize: 13 }}>
            Gerir →
          </Link>
          {canArchive && product.status === "ACTIVE" && (
            <Button size="sm" variant="ghost" aria-label={`Arquivar ${product.name}`} onClick={() => onArchive(product)}>
              <Archive size={14} aria-hidden />
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
