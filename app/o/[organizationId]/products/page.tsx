"use client";

import { Suspense } from "react";
import { ProductCatalog } from "../../../../components/catalog/ProductCatalog";
import { Skeleton } from "../../../../components/ui/Feedback";

export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton height={160} />}>
      <ProductCatalog />
    </Suspense>
  );
}
