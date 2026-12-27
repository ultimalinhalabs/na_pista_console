"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { createProduct, updateProduct, uploadProductImage, type UpdateProductInput } from "../../lib/api/products";
import type { Category, Product, ProductUnit, Visibility } from "../../lib/api/types";
import { slugify } from "../../lib/slug";
import { Button } from "../ui/Button";
import { ErrorNotice } from "../ui/Feedback";
import { Field } from "../ui/Form";
import { Modal } from "../ui/Overlay";
import { useToast } from "../ui/Toast";
import { prepareImageFile, type PreparedImageUpload } from "./ImageDropzone";

export const NAME_MAX = 200;
export const DESCRIPTION_MAX = 2000;
const PRICE_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const UNIT_OPTIONS: { value: ProductUnit; label: string }[] = [
  { value: "UNIT", label: "Unidade" },
  { value: "KG", label: "Quilograma (kg)" },
  { value: "G", label: "Grama (g)" },
  { value: "L", label: "Litro (l)" },
  { value: "ML", label: "Mililitro (ml)" },
];

interface Values {
  name: string;
  description: string;
  categoryId: string;
  unit: ProductUnit;
  price: string;
  visibility: Visibility;
  slug: string;
}

type Errors = Partial<Record<keyof Values, string>>;

export function normalizePrice(input: string): string | null | undefined {
  const compact = input.replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (compact === "") return null;
  return PRICE_PATTERN.test(compact) ? compact : undefined;
}

function initialValues(product?: Product): Values {
  return {
    name: product?.name ?? "",
    description: product?.description ?? "",
    categoryId: product?.categoryId ?? "",
    unit: product?.unit ?? "UNIT",
    price: product?.price ? product.price.replace(".", ",") : "",
    visibility: product?.visibility ?? "PRIVATE",
    slug: product?.slug ?? "",
  };
}

function validate(values: Values): Errors {
  const errors: Errors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Indique o nome do produto.";
  else if (name.length > NAME_MAX) errors.name = `O nome pode ter no máximo ${NAME_MAX} caracteres.`;
  if (values.description.trim().length > DESCRIPTION_MAX) errors.description = `A descrição pode ter no máximo ${DESCRIPTION_MAX} caracteres.`;
  if (normalizePrice(values.price) === undefined) errors.price = "Indique um valor positivo, com até 2 casas decimais (ex.: 1500 ou 1500,50).";
  const cleanSlug = values.slug.trim().toLowerCase();
  if (cleanSlug && (cleanSlug.length < 2 || !SLUG_PATTERN.test(cleanSlug))) {
    errors.slug = "Use apenas letras minúsculas, números e hífen simples (ex.: hamburguer-duplo).";
  }
  if (values.visibility === "PUBLIC" && !cleanSlug) {
    errors.slug = "Um produto público na loja precisa de um slug para o seu endereço.";
  }
  return errors;
}

function changes(product: Product, values: Values): UpdateProductInput {
  const patch: UpdateProductInput = {};
  const name = values.name.trim();
  const description = values.description.trim() || null;
  const price = normalizePrice(values.price) ?? null;
  const slug = values.slug.trim().toLowerCase() || null;
  if (name !== product.name) patch.name = name;
  if (description !== (product.description ?? null)) patch.description = description;
  if ((values.categoryId || null) !== product.categoryId) patch.categoryId = values.categoryId || null;
  if (values.unit !== product.unit) patch.unit = values.unit;
  if (price === null ? product.price !== null : product.price === null || Number(price) !== Number(product.price)) patch.price = price;
  if (values.visibility !== (product.visibility ?? "PRIVATE")) patch.visibility = values.visibility;
  if (slug !== (product.slug ?? null)) patch.slug = slug;
  return patch;
}

export function ProductFormDialog({
  organizationId,
  categories,
  product,
  onClose,
  onSaved,
}: {
  organizationId: string;
  categories: Category[];
  product?: Product;
  onClose: () => void;
  onSaved: (product: Product) => void;
}) {
  const [values, setValues] = useState<Values>(() => initialValues(product));
  const [errors, setErrors] = useState<Errors>({});
  const [pendingImage, setPendingImage] = useState<PreparedImageUpload | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<unknown>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const editing = Boolean(product);
  const patch = product ? changes(product, values) : null;
  const unchanged = patch !== null && Object.keys(patch).length === 0 && !pendingImage;

  const set = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function handleVisibilityChange(next: Visibility) {
    setValues((v) => ({
      ...v,
      visibility: next,
      slug: next === "PUBLIC" && !v.slug.trim() ? slugify(v.name) : v.slug,
    }));
    if (errors.slug) setErrors((e) => ({ ...e, slug: undefined }));
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    try {
      setPendingImage(await prepareImageFile(file));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Imagem inválida.");
    }
  }

  const options = categories.filter((c) => c.status === "ACTIVE" || c.id === product?.categoryId);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    setServerError(null);
    try {
      let saved: Product;
      if (product) {
        saved = Object.keys(patch!).length > 0 ? await updateProduct(organizationId, product.id, patch!) : product;
      } else {
        const price = normalizePrice(values.price);
        const cleanSlug = values.slug.trim().toLowerCase();
        saved = await createProduct(organizationId, {
          name: values.name.trim(),
          unit: values.unit,
          visibility: values.visibility,
          ...(values.description.trim() ? { description: values.description.trim() } : {}),
          ...(values.categoryId ? { categoryId: values.categoryId } : {}),
          ...(price !== null && price !== undefined ? { price } : {}),
          ...(cleanSlug ? { slug: cleanSlug } : {}),
        });
      }

      if (pendingImage) {
        const uploaded = await uploadProductImage(organizationId, saved.id, {
          contentType: pendingImage.contentType,
          data: pendingImage.data,
          alt: saved.name.slice(0, 200),
        });
        saved = {
          ...saved,
          primaryImage: {
            id: uploaded.image.id,
            mime: uploaded.image.mime,
            width: uploaded.image.width,
            height: uploaded.image.height,
            alt: uploaded.image.alt,
            fit: uploaded.image.fit,
            version: uploaded.image.sha256.slice(0, 16),
            publicUrl: uploaded.image.publicUrl,
          },
        };
      }

      toast.success(editing ? "Alterações guardadas." : "Produto adicionado ao catálogo.");
      onSaved(saved);
    } catch (error) {
      setServerError(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => !submitting && onClose()}
      title={editing ? "Editar produto" : "Novo produto"}
      description={editing ? undefined : "Preenche os dados comerciais, preço, visibilidade na loja e fotografia."}
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate aria-busy={submitting || undefined}>
        <Field label="Nome *" error={errors.name} hint={`${values.name.trim().length}/${NAME_MAX}`}>
          <input id="product-name" className="input" value={values.name} onChange={(e) => set("name")(e.target.value)} maxLength={NAME_MAX + 50} autoComplete="off" data-autofocus required />
        </Field>

        <Field label="Descrição" error={errors.description} hint="Ingredientes, peso, tamanho ou informações importantes para o cliente.">
          <textarea id="product-description" className="textarea" rows={3} value={values.description} onChange={(e) => set("description")(e.target.value)} />
        </Field>

        <div className="grid-2">
          <Field label="Categoria" error={errors.categoryId}>
            <select id="product-category" className="select" value={values.categoryId} onChange={(e) => set("categoryId")(e.target.value)}>
              <option value="">Sem categoria</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.status === "ARCHIVED" ? " (arquivada)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unidade de venda" error={errors.unit}>
            <select id="product-unit" className="select" value={values.unit} onChange={(e) => set("unit")(e.target.value as ProductUnit)}>
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid-2">
          <Field label="Preço base (Kz)" error={errors.price} hint="Vazio = preço definido por opções/variantes ou sob consulta.">
            <input id="product-price" className="input" inputMode="decimal" value={values.price} onChange={(e) => set("price")(e.target.value)} placeholder="ex.: 3500,00" autoComplete="off" />
          </Field>
          <Field label="Visibilidade na Loja Online">
            <select id="product-visibility" className="select" value={values.visibility} onChange={(e) => handleVisibilityChange(e.target.value as Visibility)}>
              <option value="PRIVATE">Privado (apenas interno)</option>
              <option value="PUBLIC">Público (visível na loja online)</option>
            </select>
          </Field>
        </div>

        <Field
          label="Endereço amigável (slug)"
          error={errors.slug}
          hint={
            <span className="row" style={{ gap: 8 }}>
              <span>Usado no link da loja: /produtos/{values.slug || "meu-produto"}</span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => set("slug")(slugify(values.name))}>
                Gerar do nome
              </button>
            </span>
          }
        >
          <input id="product-slug" className="input mono" value={values.slug} onChange={(e) => set("slug")(e.target.value.toLowerCase())} placeholder="ex.: double-cheese" />
        </Field>

        <div className="field">
          <label>Fotografia do produto (opcional)</label>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void handleFileSelect(e.target.files?.[0])} />
          <div className="row" style={{ gap: "var(--np-space-3)", alignItems: "center" }}>
            {pendingImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pendingImage.previewUrl} alt="Pré-visualização" style={{ width: 64, height: 48, objectFit: "cover", borderRadius: 6, border: "1px solid var(--np-border)" }} />
            )}
            <Button size="sm" icon={<Upload size={14} aria-hidden />} onClick={() => fileRef.current?.click()}>
              {pendingImage ? "Trocar imagem" : editing ? "Substituir foto" : "Escolher foto"}
            </Button>
            {pendingImage && (
              <>
                <span className="subtle" style={{ fontSize: 12 }}>
                  {pendingImage.fileName}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setPendingImage(null)}>
                  Limpar
                </Button>
              </>
            )}
          </div>
          {imageError && (
            <span className="field-error" role="alert">
              {imageError}
            </span>
          )}
        </div>

        {serverError ? <ErrorNotice error={serverError} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={submitting} disabled={unchanged}>
            {editing ? (submitting ? "A guardar…" : "Guardar alterações") : submitting ? "A adicionar…" : "Adicionar produto"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
