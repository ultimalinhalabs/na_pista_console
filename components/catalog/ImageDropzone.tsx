"use client";

import { useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { Button } from "../ui/Button";
import { ErrorNotice } from "../ui/Feedback";
import { Field } from "../ui/Form";
import { TenantImage } from "./TenantImage";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface PreparedImageUpload {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  data: string;
  previewUrl: string;
  fileName: string;
  byteSize: number;
}

export function prepareImageFile(file: File): Promise<PreparedImageUpload> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_TYPES.has(file.type)) {
      reject(new Error("Apenas ficheiros JPEG, PNG ou WebP são aceites (SVG não é permitido)."));
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      reject(new Error("A imagem tem de ter no máximo 5 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o ficheiro seleccionado."));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const comma = dataUrl.indexOf(",");
      if (comma < 0) {
        reject(new Error("Formato de ficheiro inválido."));
        return;
      }
      resolve({
        contentType: file.type as "image/jpeg" | "image/png" | "image/webp",
        data: dataUrl.slice(comma + 1),
        previewUrl: dataUrl,
        fileName: file.name,
        byteSize: file.size,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function ImageUploadCard({
  organizationId,
  current,
  defaultAlt,
  canEdit,
  emptyHint = "Arrasta uma foto ou clica para escolher (JPEG, PNG ou WebP até 5 MB). Optimizada automaticamente para WebP.",
  onUpload,
  onRemove,
}: {
  organizationId: string;
  current: { id: string; alt: string; fit?: "cover" | "contain"; width?: number; height?: number; byteSize?: number; publicUrl?: string | null; sha256?: string } | null;
  defaultAlt: string;
  canEdit: boolean;
  emptyHint?: string;
  onUpload: (payload: { contentType: "image/jpeg" | "image/png" | "image/webp"; data: string; alt: string }) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<PreparedImageUpload | null>(null);
  const [alt, setAlt] = useState(current?.alt ?? defaultAlt);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const prepared = await prepareImageFile(file);
      setPending(prepared);
      if (!alt.trim()) setAlt(defaultAlt);
    } catch (err) {
      setError(err);
    }
  }

  async function handleUpload() {
    if (!pending) return;
    const cleanAlt = (alt.trim() || defaultAlt).slice(0, 200);
    if (cleanAlt.length < 2) {
      setError(new Error("Indica uma descrição alternativa (mínimo 2 caracteres)."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onUpload({ contentType: pending.contentType, data: pending.data, alt: cleanAlt });
      setPending(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setRemoving(true);
    setError(null);
    try {
      await onRemove();
      setPending(null);
    } catch (err) {
      setError(err);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="card stack-sm">
      <div className="image-preview-frame">
        {pending ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pending.previewUrl} alt={alt || defaultAlt} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : (
          <TenantImage
            organizationId={organizationId}
            mediaId={current?.id}
            publicUrl={current?.publicUrl}
            alt={current?.alt ?? defaultAlt}
            fit={current?.fit ?? "cover"}
            version={current?.sha256?.slice(0, 16)}
          />
        )}
      </div>

      {current && !pending && (
        <div className="row subtle" style={{ fontSize: 12, justifyContent: "space-between" }}>
          <span>
            WebP {current.width && current.height ? `${current.width}×${current.height}px` : ""}
            {current.byteSize ? ` · ${Math.round(current.byteSize / 1024)} KB` : ""}
          </span>
          <span>Ajuste: {current.fit === "contain" ? "inteira (packshot)" : "preencher"}</span>
        </div>
      )}

      {canEdit && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Escolher ficheiro de imagem"
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
          <div
            className="image-dropzone"
            data-drag={dragging ? "true" : undefined}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void pickFile(e.dataTransfer.files?.[0]);
            }}
          >
            <Upload size={18} aria-hidden />
            <span style={{ fontSize: 13, fontWeight: 500 }}>{pending ? pending.fileName : current ? "Substituir imagem" : "Carregar imagem"}</span>
            <span className="subtle" style={{ fontSize: 12 }}>
              {emptyHint}
            </span>
          </div>

          {pending && (
            <div className="stack-sm">
              <Field label="Texto alternativo (acessibilidade / SEO)">
                <input className="input" value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} placeholder={defaultAlt} />
              </Field>
              <div className="row">
                <Button variant="primary" size="sm" loading={busy} onClick={handleUpload}>
                  Guardar imagem
                </Button>
                <Button size="sm" disabled={busy} onClick={() => setPending(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {current && !pending && (
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Button size="sm" variant="danger" loading={removing} icon={<Trash2 size={14} aria-hidden />} onClick={handleRemove}>
                Remover imagem
              </Button>
            </div>
          )}
        </>
      )}

      {error ? <ErrorNotice error={error} /> : null}
    </div>
  );
}
