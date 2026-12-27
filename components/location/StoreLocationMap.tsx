"use client";

import dynamic from "next/dynamic";
import type { StoreLocationMapProps } from "./StoreLocationMapGL";

const StoreLocationMapGL = dynamic(() => import("./StoreLocationMapGL"), {
  ssr: false,
  loading: () => (
    <div style={{ height: 240, display: "grid", placeItems: "center", borderRadius: 10, border: "1px solid var(--np-border)", fontSize: 12 }}>
      A carregar mapa…
    </div>
  ),
});

export function StoreLocationMap(props: StoreLocationMapProps) {
  return <StoreLocationMapGL {...props} />;
}
