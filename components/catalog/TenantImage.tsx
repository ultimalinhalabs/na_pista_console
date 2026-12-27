"use client";

import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { fetchTenantMediaBlobUrl } from "../../lib/api/products";

/**
 * Renders a tenant-owned image (product photo or storefront LOGO/HERO).
 * - If `publicUrl` is available (Supabase Storage CDN bucket), uses it directly.
 * - Otherwise fetches the authenticated tenant media endpoint (`/v1/organizations/:id/media/:mediaId/bytes`)
 *   so even PRIVATE/draft products and local Postgres-stored images render crisp previews.
 */
export function TenantImage({
  organizationId,
  mediaId,
  publicUrl,
  alt,
  fit = "cover",
  version,
}: {
  organizationId: string;
  mediaId: string | null | undefined;
  publicUrl?: string | null;
  alt: string;
  fit?: "cover" | "contain";
  version?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!mediaId || publicUrl) {
      setBlobUrl(null);
      return;
    }
    const controller = new AbortController();
    let created: string | null = null;
    fetchTenantMediaBlobUrl(organizationId, mediaId, controller.signal)
      .then((url) => {
        if (!controller.signal.aborted) {
          created = url;
          setBlobUrl(url);
          if (!url) setFailed(true);
        } else if (url) {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (created) URL.revokeObjectURL(created);
    };
  }, [organizationId, mediaId, publicUrl, version]);

  const src = publicUrl ? `${publicUrl}${version ? `?v=${encodeURIComponent(version)}` : ""}` : blobUrl;

  if (!mediaId || failed) {
    return (
      <div className="subtle" style={{ display: "grid", placeItems: "center", gap: 6, padding: 12, textAlign: "center" }}>
        <ImageOff size={26} aria-hidden />
        <span style={{ fontSize: 12 }}>Sem imagem</span>
      </div>
    );
  }

  if (!src) {
    return <div className="skeleton" style={{ width: "100%", height: "100%", borderRadius: 0 }} aria-hidden />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      style={{
        width: "100%",
        height: "100%",
        objectFit: fit,
        background: fit === "contain" ? "#ffffff" : undefined,
      }}
    />
  );
}
