"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ExternalLink, MapPin, Plus, Trash2, Truck } from "lucide-react";
import { useSession } from "../../../../lib/session/SessionContext";
import { roleCan } from "../../../../lib/permissions";
import { getOrganizationEntitlements } from "../../../../lib/api/subscriptions";
import {
  getStorefront,
  getStorefrontLogistics,
  listStorefrontLocations,
  listStorefrontMedia,
  removeStorefrontMedia,
  uploadStorefrontMedia,
  upsertStorefront,
  upsertStorefrontLocation,
  upsertStorefrontLogistics,
} from "../../../../lib/api/storefront";
import type { FulfillmentMethod, LogisticsPolicy, StorefrontLocation } from "../../../../lib/api/types";
import { slugify } from "../../../../lib/slug";
import { statusInfo } from "../../../../lib/status";
import { useAsync } from "../../../../lib/useAsync";
import { PageHeader, Section } from "../../../../components/patterns/Page";
import { Badge, DataTable } from "../../../../components/ui/Data";
import { Button } from "../../../../components/ui/Button";
import { Alert, ErrorNotice, PermissionDenied, Skeleton } from "../../../../components/ui/Feedback";
import { Field } from "../../../../components/ui/Form";
import { Modal } from "../../../../components/ui/Overlay";
import { useToast } from "../../../../components/ui/Toast";
import { ImageUploadCard } from "../../../../components/catalog/ImageDropzone";
import { StoreLocationMap } from "../../../../components/location/StoreLocationMap";

function previewStorefrontUrl(handle: string): string {
  if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    return `http://${handle}.localhost:3100`;
  }
  return `https://${handle}.napista.store`;
}

export default function StorefrontPage() {
  const params = useParams<{ organizationId: string }>();
  const org = params.organizationId;
  const { identity } = useSession();
  const membership = identity?.memberships.find((m) => m.organizationId === org);
  const roleKey = membership?.roleKey;
  const canRead = roleCan(roleKey, "storefront.read");
  const canEdit = roleCan(roleKey, "storefront.update");
  const toast = useToast();

  const sf = useAsync(() => getStorefront(org), [org], { enabled: canRead });
  const media = useAsync(() => listStorefrontMedia(org), [org], { enabled: canRead });
  const locations = useAsync(() => listStorefrontLocations(org), [org], { enabled: canRead });
  const logistics = useAsync(() => getStorefrontLogistics(org), [org], { enabled: canRead });
  const entitlements = useAsync(() => getOrganizationEntitlements(org), [org], { enabled: canRead });
  const storefrontPlanEnabled = entitlements.data?.entitlements.find((e) => e.key === "storefront.enabled")?.value;
  const checkoutPlanEnabled = entitlements.data?.entitlements.find((e) => e.key === "storefront.checkout.enabled")?.value;

  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "LIVE" | "PAUSED">("DRAFT");
  const [fulfillmentMethods, setFulfillmentMethods] = useState<FulfillmentMethod[]>(["PICKUP"]);
  const [pickupInstructions, setPickupInstructions] = useState("");
  const [paymentNotice, setPaymentNotice] = useState("");
  const [tagline, setTagline] = useState("");
  const [heroTitle, setHeroTitle] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#B83227");
  const [accentColor, setAccentColor] = useState("#F2A900");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [editingLocation, setEditingLocation] = useState<StorefrontLocation | "new" | null>(null);

  useEffect(() => {
    if (sf.data) {
      setName(sf.data.name);
      setHandle(sf.data.handle);
      setStatus(sf.data.status);
      setFulfillmentMethods(sf.data.fulfillmentMethods.length ? sf.data.fulfillmentMethods : ["PICKUP"]);
      setPickupInstructions(sf.data.pickupInstructions ?? "");
      setPaymentNotice(sf.data.paymentNotice ?? "");
      const ap = sf.data.appearance ?? {};
      setTagline(typeof ap.tagline === "string" ? ap.tagline : "");
      setHeroTitle(typeof ap.heroTitle === "string" ? ap.heroTitle : "");
      setHeroSubtitle(typeof ap.heroSubtitle === "string" ? ap.heroSubtitle : "");
      const colors = (ap.colors as Record<string, string> | undefined) ?? {};
      if (colors.primary) setPrimaryColor(colors.primary);
      if (colors.accent) setAccentColor(colors.accent);
    } else if (sf.data === null && membership && !name) {
      setName(membership.organizationName);
      setHandle(slugify(membership.organizationName, 40));
    }
  }, [sf.data, membership, name]);

  if (!canRead) {
    return (
      <div>
        <PageHeader title="Loja Online" />
        <PermissionDenied action="Apenas Proprietários, Administradores e Gestores podem aceder à configuração da Loja Online." />
      </div>
    );
  }

  function toggleFulfillment(method: FulfillmentMethod, checked: boolean) {
    setFulfillmentMethods((prev) => {
      const next = checked ? [...new Set([...prev, method])] : prev.filter((m) => m !== method);
      return next.length > 0 ? next : prev;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const existingAppearance = sf.data?.appearance ?? {};
      const existingColors = (existingAppearance.colors as Record<string, string> | undefined) ?? {};
      const updated = await upsertStorefront(org, {
        name: name.trim(),
        handle: handle.trim().toLowerCase(),
        status,
        fulfillmentMethods,
        pickupInstructions: pickupInstructions.trim() || null,
        paymentNotice: paymentNotice.trim() || null,
        appearance: {
          ...existingAppearance,
          brandName: name.trim(),
          ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
          ...(heroTitle.trim() ? { heroTitle: heroTitle.trim() } : {}),
          ...(heroSubtitle.trim() ? { heroSubtitle: heroSubtitle.trim() } : {}),
          colors: {
            ...existingColors,
            primary: primaryColor,
            accent: accentColor,
          },
        },
      });
      sf.setData(updated);
      await Promise.all([media.reload(), locations.reload(), logistics.reload()]);
      toast.success("Configuração da Loja Online guardada.");
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  }

  const logoMedia = media.data?.find((m) => m.role === "LOGO") ?? null;
  const heroMedia = media.data?.find((m) => m.role === "HERO") ?? null;
  const liveUrl = sf.data ? previewStorefrontUrl(sf.data.handle) : null;

  return (
    <div>
      <PageHeader
        title="Loja Online (Storefront)"
        description="Configura a presença digital pública desta empresa: endereço, identidade visual, fotografias de marca e pontos de atendimento."
        meta={sf.data ? <Badge tone={statusInfo("storefront", sf.data.status).tone}>{statusInfo("storefront", sf.data.status).label}</Badge> : undefined}
        actions={
          liveUrl && sf.data?.status !== "DRAFT" ? (
            <a href={liveUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
              <ExternalLink size={14} aria-hidden /> Abrir Loja Online
            </a>
          ) : undefined
        }
      />

      {sf.error ? <ErrorNotice error={sf.error} /> : null}
      {storefrontPlanEnabled === false ? (
        <Alert tone="warning" title="Loja Online não incluída no plano actual">
          Podes preparar a configuração em rascunho, mas a publicação pública requer o plano <strong>Pró</strong> ou <strong>Enterprise</strong>.{" "}
          <Link href={`/o/${org}/settings/plan`}>Gerir plano →</Link>
        </Alert>
      ) : checkoutPlanEnabled === false ? (
        <Alert tone="info" title="Catálogo online activo · Checkout online requer plano Enterprise">
          A tua loja pública mostra o catálogo aos visitantes, mas o checkout directo online está disponível no plano <strong>Enterprise</strong>.{" "}
          <Link href={`/o/${org}/settings/plan`}>Ver planos →</Link>
        </Alert>
      ) : null}
      {sf.loading && sf.data === undefined ? (
        <Skeleton height={180} />
      ) : (
        <div className="stack">
          <Section title="Configuração geral e aparência">
            <form onSubmit={handleSave} className="card stack">
              <div className="grid-3">
                <Field label="Nome da loja *">
                  <input className="input" required disabled={!canEdit} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: CokyLicious" />
                </Field>
                <Field label="Identificador (handle) *" hint={handle ? previewStorefrontUrl(handle) : "3–63 caracteres minúsculos"}>
                  <input className="input mono" required disabled={!canEdit} value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} placeholder="cokylicious" />
                </Field>
                <Field label="Estado da loja">
                  <select className="select" disabled={!canEdit} value={status} onChange={(e) => setStatus(e.target.value as "DRAFT" | "LIVE" | "PAUSED")}>
                    <option value="DRAFT">Rascunho (privada)</option>
                    <option value="LIVE">Online (aceita visitas e pedidos)</option>
                    <option value="PAUSED">Pausada (catálogo visível, sem checkout)</option>
                  </select>
                </Field>
              </div>

              <div className="grid-2">
                <Field label="Slogan (tagline)">
                  <input className="input" disabled={!canEdit} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Ex.: Hamburgueria artesanal" />
                </Field>
                <Field label="Título de destaque (Hero)">
                  <input className="input" disabled={!canEdit} value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} placeholder="Ex.: Sabor artesanal todos os dias" />
                </Field>
              </div>

              <Field label="Subtítulo de destaque">
                <textarea className="textarea" rows={2} disabled={!canEdit} value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} />
              </Field>

              <div className="grid-2">
                <Field label="Instruções de levantamento / entrega">
                  <input className="input" disabled={!canEdit} value={pickupInstructions} onChange={(e) => setPickupInstructions(e.target.value)} />
                </Field>
                <Field label="Aviso de pagamento">
                  <input className="input" disabled={!canEdit} value={paymentNotice} onChange={(e) => setPaymentNotice(e.target.value)} />
                </Field>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label>Modalidades de entrega</label>
                  <label className="checkbox-row">
                    <input type="checkbox" disabled={!canEdit} checked={fulfillmentMethods.includes("PICKUP")} onChange={(e) => toggleFulfillment("PICKUP", e.target.checked)} />
                    <span>Levantamento (Pickup)</span>
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" disabled={!canEdit} checked={fulfillmentMethods.includes("DELIVERY")} onChange={(e) => toggleFulfillment("DELIVERY", e.target.checked)} />
                    <span>Entrega (Delivery)</span>
                  </label>
                </div>
                <Field label="Cor principal">
                  <input className="input" type="color" disabled={!canEdit} value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} style={{ height: 40, padding: 4 }} />
                </Field>
                <Field label="Cor de destaque">
                  <input className="input" type="color" disabled={!canEdit} value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ height: 40, padding: 4 }} />
                </Field>
              </div>

              {saveError ? <ErrorNotice error={saveError} /> : null}

              {canEdit && (
                <div className="row">
                  <Button type="submit" variant="primary" loading={saving} disabled={!name.trim() || handle.trim().length < 3}>
                    Guardar loja
                  </Button>
                </div>
              )}
            </form>
          </Section>

          <Section title="Imagens da marca (Logo e Capa)" description="Carrega o logótipo (mostrado no cabeçalho) e a fotografia principal da página inicial da loja.">
            {!sf.data ? (
              <Alert tone="info">Guarda primeiro a configuração geral acima para poderes carregar o logótipo e a imagem de capa.</Alert>
            ) : (
              <div className="grid-2">
                <div className="stack-sm">
                  <strong>Logótipo (LOGO)</strong>
                  <ImageUploadCard
                    organizationId={org}
                    current={logoMedia}
                    defaultAlt={`Logótipo ${sf.data.name}`}
                    canEdit={canEdit}
                    onUpload={async (payload) => {
                      await uploadStorefrontMedia(org, "LOGO", payload);
                      await media.reload();
                      toast.success("Logótipo guardado.");
                    }}
                    onRemove={async () => {
                      await removeStorefrontMedia(org, "LOGO");
                      await media.reload();
                      toast.success("Logótipo removido.");
                    }}
                  />
                </div>
                <div className="stack-sm">
                  <strong>Imagem de capa (HERO)</strong>
                  <ImageUploadCard
                    organizationId={org}
                    current={heroMedia}
                    defaultAlt={`Capa ${sf.data.name}`}
                    canEdit={canEdit}
                    onUpload={async (payload) => {
                      await uploadStorefrontMedia(org, "HERO", payload);
                      await media.reload();
                      toast.success("Imagem de capa guardada.");
                    }}
                    onRemove={async () => {
                      await removeStorefrontMedia(org, "HERO");
                      await media.reload();
                      toast.success("Imagem de capa removida.");
                    }}
                  />
                </div>
              </div>
            )}
          </Section>

          <Section
            title="Pontos de atendimento (Lojas / Balcões)"
            description="Locais onde o cliente pode levantar encomendas ou ser atendido."
            actions={
              canEdit && sf.data ? (
                <Button size="sm" variant="primary" icon={<Plus size={14} aria-hidden />} onClick={() => setEditingLocation("new")}>
                  Novo ponto
                </Button>
              ) : undefined
            }
          >
            {!sf.data ? (
              <Alert tone="info">Guarda primeiro a configuração da loja para adicionar pontos de atendimento.</Alert>
            ) : locations.error ? (
              <ErrorNotice error={locations.error} />
            ) : (
              <DataTable
                rows={locations.data}
                rowKey={(l) => l.id}
                empty={{ title: "Nenhum ponto de atendimento configurado." }}
                columns={[
                  {
                    key: "name",
                    header: "Ponto",
                    cell: (l) => (
                      <div className="row">
                        <MapPin size={14} aria-hidden />
                        <div className="stack-sm" style={{ gap: 1 }}>
                          <strong>{l.name}</strong>
                          <code className="mono subtle" style={{ fontSize: 11 }}>
                            {l.slug}
                          </code>
                        </div>
                      </div>
                    ),
                  },
                  { key: "phone", header: "Telefone", cell: (l) => l.phone ?? "—" },
                  {
                    key: "geo",
                    header: "Coordenadas / Morada",
                    cell: (l) => (
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <span>{l.address ?? "—"}</span>
                        {l.latitude != null && l.longitude != null ? (
                          <code className="mono subtle" style={{ fontSize: 11 }}>
                            {l.latitude.toFixed(4)}, {l.longitude.toFixed(4)}
                          </code>
                        ) : (
                          <span className="subtle" style={{ fontSize: 11 }}>
                            Sem GPS (necessário para cálculo de frete)
                          </span>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    cell: (l) => <Badge tone={l.status === "ACTIVE" ? "success" : "neutral"}>{l.status === "ACTIVE" ? "Activo" : "Inactivo"}</Badge>,
                  },
                  {
                    key: "actions",
                    header: "Acções",
                    srHeader: true,
                    cell: (l) =>
                      canEdit ? (
                        <Button size="sm" onClick={() => setEditingLocation(l)}>
                          Editar
                        </Button>
                      ) : null,
                  },
                ]}
              />
            )}
          </Section>

          <Section
            title="Políticas de Entrega e Motor de Frete"
            description="Define as regras internas de entrega ao domicílio: faixas de distância, tarifa por quilómetro, raio máximo e entrega grátis (usadas automaticamente no checkout)."
          >
            {!sf.data ? (
              <Alert tone="info">Guarda primeiro a configuração da loja para configurar o motor de frete.</Alert>
            ) : logistics.error ? (
              <ErrorNotice error={logistics.error} />
            ) : (
              <LogisticsPolicyEditor
                organizationId={org}
                policy={logistics.data ?? null}
                canEdit={canEdit}
                onSaved={(saved) => {
                  logistics.setData(saved);
                  toast.success("Política de frete guardada.");
                }}
              />
            )}
          </Section>
        </div>
      )}

      {editingLocation !== null && (
        <LocationModal
          organizationId={org}
          location={editingLocation === "new" ? null : editingLocation}
          nextPosition={(locations.data?.length ?? 0) + 1}
          deliveryRadiusKm={logistics.data?.maxRadiusKm}
          onClose={() => setEditingLocation(null)}
          onSaved={async () => {
            setEditingLocation(null);
            await locations.reload();
            toast.success("Ponto de atendimento guardado.");
          }}
        />
      )}
    </div>
  );
}

function LocationModal({
  organizationId,
  location,
  nextPosition,
  deliveryRadiusKm,
  onClose,
  onSaved,
}: {
  organizationId: string;
  location: StorefrontLocation | null;
  nextPosition: number;
  deliveryRadiusKm?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isNew = location === null;
  const [name, setName] = useState(location?.name ?? "");
  const [slug, setSlug] = useState(location?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [phone, setPhone] = useState(location?.phone ?? "");
  const [address, setAddress] = useState(location?.address ?? "");
  const [latitude, setLatitude] = useState(location?.latitude != null ? String(location.latitude) : "-8.8318");
  const [longitude, setLongitude] = useState(location?.longitude != null ? String(location.longitude) : "13.2314");
  const [mapsLink, setMapsLink] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(location?.status ?? "ACTIVE");
  const [opens, setOpens] = useState(location?.openingHours[0]?.opens ?? "09:00");
  const [closes, setCloses] = useState(location?.openingHours[0]?.closes ?? "22:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const latTrim = latitude.trim().replace(",", ".");
    const lngTrim = longitude.trim().replace(",", ".");
    if ((latTrim && !lngTrim) || (!latTrim && lngTrim)) {
      setError(new Error("Preenche ambas as coordenadas (latitude e longitude) ou deixa ambas em branco."));
      return;
    }
    const latNum = latTrim ? Number(latTrim) : null;
    const lngNum = lngTrim ? Number(lngTrim) : null;
    if ((latNum !== null && !Number.isFinite(latNum)) || (lngNum !== null && !Number.isFinite(lngNum))) {
      setError(new Error("Coordenadas inválidas. Ex.: Latitude -8.8318, Longitude 13.2314."));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const targetSlug = (slug.trim() || slugify(name, 50)).toLowerCase();
      await upsertStorefrontLocation(organizationId, targetSlug, {
        name: name.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        latitude: latNum,
        longitude: lngNum,
        status,
        position: location?.position ?? nextPosition,
        openingHours: opens && closes ? [{ days: [1, 2, 3, 4, 5, 6, 7], opens, closes }] : [],
      });
      await onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={isNew ? "Novo ponto de atendimento" : `Editar ponto: ${location.name}`}>
      <form onSubmit={submit}>
        <div className="grid-2">
          <Field label="Nome *">
            <input
              className="input"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugEdited) setSlug(slugify(e.target.value, 50));
              }}
              placeholder="Ex.: Maianga"
            />
          </Field>
          <Field label="Slug *">
            <input
              className="input mono"
              required
              disabled={!isNew}
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="maianga"
            />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Telefone">
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="923 000 000" />
          </Field>
          <Field label="Estado">
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}>
              <option value="ACTIVE">Activo</option>
              <option value="INACTIVE">Inactivo</option>
            </select>
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Abre às (HH:mm)">
            <input className="input" value={opens} onChange={(e) => setOpens(e.target.value)} placeholder="10:00" />
          </Field>
          <Field label="Fecha às (HH:mm)">
            <input className="input" value={closes} onChange={(e) => setCloses(e.target.value)} placeholder="22:00" />
          </Field>
        </div>
        <Field label="Morada física" hint="Mostrada ao cliente no ponto de atendimento">
          <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Ex.: Rua da Maianga, Luanda" />
        </Field>
        <Field label="Posição no mapa (ou colar link Google Maps)">
          <input
            className="input"
            value={mapsLink}
            onChange={(e) => {
              const raw = e.target.value;
              setMapsLink(raw);
              const m = raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || raw.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/) || raw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
              if (m) {
                setLatitude(m[1]!);
                setLongitude(m[2]!);
              }
            }}
            placeholder="Colar link do Google Maps ou arrastar o pino no mapa abaixo…"
          />
        </Field>
        <StoreLocationMap
          latitude={Number(latitude) || -8.8318}
          longitude={Number(longitude) || 13.2314}
          deliveryRadiusKm={deliveryRadiusKm}
          onChange={(lat, lng) => {
            setLatitude(String(lat));
            setLongitude(String(lng));
          }}
        />
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!name.trim()}>
            Guardar ponto
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface RangeDraft {
  minKm: string;
  maxKm: string;
  fee: string;
  estimatedDeliveryMinutes: string;
}

function LogisticsPolicyEditor({
  organizationId,
  policy,
  canEdit,
  onSaved,
}: {
  organizationId: string;
  policy: LogisticsPolicy | null;
  canEdit: boolean;
  onSaved: (p: LogisticsPolicy) => void;
}) {
  const [enabled, setEnabled] = useState(policy?.enabled ?? true);
  const [responsibility, setResponsibility] = useState<"COMPANY" | "PLATFORM">(policy?.deliveryResponsibility ?? "COMPANY");
  const [baseFee, setBaseFee] = useState(policy?.baseFee ?? "1000.00");
  const [pricePerKm, setPricePerKm] = useState(policy?.pricePerKm ?? "200.00");
  const [minimumOrderValue, setMinimumOrderValue] = useState(policy?.minimumOrderValue ?? "");
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(policy?.freeShippingThreshold ?? "");
  const [maxRadiusKm, setMaxRadiusKm] = useState(String(policy?.maxRadiusKm ?? 25));
  const [estimatedDeliveryMinutes, setEstimatedDeliveryMinutes] = useState(String(policy?.estimatedDeliveryMinutes ?? 40));
  const [roadFactor, setRoadFactor] = useState(String(policy?.roadFactor ?? 1.25));
  const [ranges, setRanges] = useState<RangeDraft[]>(() =>
    policy?.ranges.length
      ? policy.ranges.map((r) => ({
          minKm: String(r.minKm),
          maxKm: String(r.maxKm),
          fee: r.fee,
          estimatedDeliveryMinutes: r.estimatedDeliveryMinutes ? String(r.estimatedDeliveryMinutes) : "",
        }))
      : [
          { minKm: "0", maxKm: "3", fee: "1000.00", estimatedDeliveryMinutes: "30" },
          { minKm: "3.01", maxKm: "8", fee: "1500.00", estimatedDeliveryMinutes: "45" },
        ],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!policy) return;
    setEnabled(policy.enabled);
    setResponsibility(policy.deliveryResponsibility);
    setBaseFee(policy.baseFee);
    setPricePerKm(policy.pricePerKm);
    setMinimumOrderValue(policy.minimumOrderValue ?? "");
    setFreeShippingThreshold(policy.freeShippingThreshold ?? "");
    setMaxRadiusKm(String(policy.maxRadiusKm));
    setEstimatedDeliveryMinutes(String(policy.estimatedDeliveryMinutes));
    setRoadFactor(String(policy.roadFactor));
    setRanges(
      policy.ranges.map((r) => ({
        minKm: String(r.minKm),
        maxKm: String(r.maxKm),
        fee: r.fee,
        estimatedDeliveryMinutes: r.estimatedDeliveryMinutes ? String(r.estimatedDeliveryMinutes) : "",
      })),
    );
  }, [policy]);

  function updateRange(index: number, patch: Partial<RangeDraft>) {
    setRanges((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function addRange() {
    const last = ranges[ranges.length - 1];
    const nextMin = last ? Number(last.maxKm) + 0.01 : 0;
    const nextMax = Math.max(nextMin + 5, 5);
    setRanges((prev) => [
      ...prev,
      { minKm: nextMin.toFixed(2).replace(/\.00$/, ""), maxKm: String(Math.round(nextMax)), fee: "2000.00", estimatedDeliveryMinutes: "50" },
    ]);
  }

  function removeRange(index: number) {
    setRanges((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await upsertStorefrontLogistics(organizationId, {
        enabled,
        deliveryResponsibility: responsibility,
        baseFee: baseFee.replace(",", ".").trim() || "0.00",
        pricePerKm: pricePerKm.replace(",", ".").trim() || "0.00",
        minimumOrderValue: minimumOrderValue.trim() ? minimumOrderValue.replace(",", ".").trim() : null,
        freeShippingThreshold: freeShippingThreshold.trim() ? freeShippingThreshold.replace(",", ".").trim() : null,
        maxRadiusKm: Number(maxRadiusKm.replace(",", ".")),
        estimatedDeliveryMinutes: Number.parseInt(estimatedDeliveryMinutes, 10) || 40,
        roadFactor: Number(roadFactor.replace(",", ".")) || 1.25,
        ranges: ranges.map((r) => ({
          minKm: Number(r.minKm.replace(",", ".")),
          maxKm: Number(r.maxKm.replace(",", ".")),
          fee: r.fee.replace(",", ".").trim() || "0.00",
          estimatedDeliveryMinutes: r.estimatedDeliveryMinutes.trim() ? Number.parseInt(r.estimatedDeliveryMinutes, 10) : null,
        })),
      });
      onSaved(saved);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card stack">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div className="row">
          <Truck size={18} aria-hidden />
          <strong>Motor de Cálculo de Frete</strong>
        </div>
        <label className="checkbox-row">
          <input type="checkbox" disabled={!canEdit} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span>Entregas activas na Storefront</span>
        </label>
      </div>

      <div className="grid-3">
        <Field label="Responsável pela entrega">
          <select className="select" disabled={!canEdit} value={responsibility} onChange={(e) => setResponsibility(e.target.value as "COMPANY" | "PLATFORM")}>
            <option value="COMPANY">Logística própria da empresa</option>
            <option value="PLATFORM">Logística da plataforma</option>
          </select>
        </Field>
        <Field label="Raio máximo de entrega (km) *">
          <input className="input" type="number" step="0.5" min="1" max="500" disabled={!canEdit} value={maxRadiusKm} onChange={(e) => setMaxRadiusKm(e.target.value)} />
        </Field>
        <Field label="Prazo base estimado (min) *">
          <input className="input" type="number" min="5" max="1440" disabled={!canEdit} value={estimatedDeliveryMinutes} onChange={(e) => setEstimatedDeliveryMinutes(e.target.value)} />
        </Field>
      </div>

      <div className="grid-3">
        <Field label="Taxa base (Kz)" hint="Usada quando fora das faixas">
          <input className="input" inputMode="decimal" disabled={!canEdit} value={baseFee} onChange={(e) => setBaseFee(e.target.value)} />
        </Field>
        <Field label="Preço por km (Kz)" hint="Somado à taxa base fora das faixas">
          <input className="input" inputMode="decimal" disabled={!canEdit} value={pricePerKm} onChange={(e) => setPricePerKm(e.target.value)} />
        </Field>
        <Field label="Factor viário" hint="Ex.: 1.25 (correcção de estrada)">
          <input className="input" type="number" step="0.05" min="1" max="3" disabled={!canEdit} value={roadFactor} onChange={(e) => setRoadFactor(e.target.value)} />
        </Field>
      </div>

      <div className="grid-2">
        <Field label="Pedido mínimo para entrega (Kz)" hint="Opcional — deixa vazio para sem mínimo">
          <input className="input" inputMode="decimal" disabled={!canEdit} value={minimumOrderValue} onChange={(e) => setMinimumOrderValue(e.target.value)} placeholder="Ex.: 3000.00" />
        </Field>
        <Field label="Entrega grátis a partir de (Kz)" hint="Opcional — frete 0 Kz acima deste subtotal">
          <input className="input" inputMode="decimal" disabled={!canEdit} value={freeShippingThreshold} onChange={(e) => setFreeShippingThreshold(e.target.value)} placeholder="Ex.: 25000.00" />
        </Field>
      </div>

      <div className="stack-sm">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <strong>Faixas de distância (tarifa fixa por zona)</strong>
            <p className="subtle" style={{ fontSize: 12 }}>
              Quando a distância cai numa faixa, aplica-se a tarifa fixa; caso contrário usa-se Taxa Base + Preço/km.
            </p>
          </div>
          {canEdit && (
            <Button type="button" size="sm" icon={<Plus size={14} aria-hidden />} onClick={addRange}>
              Adicionar faixa
            </Button>
          )}
        </div>

        {ranges.length === 0 ? (
          <p className="subtle">Sem faixas fixas — o frete será calculado por Taxa Base + Preço/km.</p>
        ) : (
          <div className="stack-sm">
            {ranges.map((r, idx) => (
              <div key={idx} className="row" style={{ gap: 8, alignItems: "end", flexWrap: "wrap" }}>
                <Field label="De (km)">
                  <input className="input" style={{ width: 90 }} inputMode="decimal" disabled={!canEdit} value={r.minKm} onChange={(e) => updateRange(idx, { minKm: e.target.value })} />
                </Field>
                <Field label="Até (km)">
                  <input className="input" style={{ width: 90 }} inputMode="decimal" disabled={!canEdit} value={r.maxKm} onChange={(e) => updateRange(idx, { maxKm: e.target.value })} />
                </Field>
                <Field label="Tarifa (Kz)">
                  <input className="input" style={{ width: 130 }} inputMode="decimal" disabled={!canEdit} value={r.fee} onChange={(e) => updateRange(idx, { fee: e.target.value })} />
                </Field>
                <Field label="Prazo (min)">
                  <input className="input" style={{ width: 100 }} type="number" min="5" disabled={!canEdit} value={r.estimatedDeliveryMinutes} onChange={(e) => updateRange(idx, { estimatedDeliveryMinutes: e.target.value })} />
                </Field>
                {canEdit && (
                  <Button type="button" size="sm" variant="danger" icon={<Trash2 size={14} aria-hidden />} onClick={() => removeRange(idx)}>
                    Remover
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {error ? <ErrorNotice error={error} /> : null}

      {canEdit && (
        <div className="row">
          <Button type="submit" variant="primary" loading={busy}>
            Guardar política de frete
          </Button>
        </div>
      )}
    </form>
  );
}
