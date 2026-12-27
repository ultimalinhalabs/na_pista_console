import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductFormDialog } from "./ProductForm";
import { ProductVariantsSection } from "./ProductVariantsSection";
import type { Category, Product, ProductVariant } from "../../lib/api/types";

const productsApi = vi.hoisted(() => ({
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  uploadProductImage: vi.fn(),
  listProductVariants: vi.fn(),
  createProductVariant: vi.fn(),
  updateProductVariant: vi.fn(),
}));
vi.mock("../../lib/api/products", () => productsApi);

const categories: Category[] = [
  { id: "cat-1", organizationId: "org-a", name: "Hambúrgueres", description: null, status: "ACTIVE", visibility: "PUBLIC", slug: "hamburgueres", createdAt: "", updatedAt: "" },
];

const existingVariant: ProductVariant = {
  id: "var-1",
  organizationId: "org-a",
  productId: "prod-1",
  slug: "500ml",
  label: "500 ml",
  sizeAmount: "500.00",
  sizeUnit: "ML",
  price: "1500.00",
  status: "ACTIVE",
  visibility: "PUBLIC",
  position: 1,
  createdAt: "",
  updatedAt: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  productsApi.listProductVariants.mockResolvedValue([existingVariant]);
});

describe("ProductFormDialog (real-seller create with unit, visibility & auto-slug)", () => {
  it("auto-generates slug when switching visibility to PUBLIC and creates product with unit/price/visibility/slug", async () => {
    const created: Product = {
      id: "prod-new",
      organizationId: "org-a",
      categoryId: "cat-1",
      name: "Hambúrguer Clássico",
      description: "Carne artesanal",
      unit: "UNIT",
      price: "3500.00",
      status: "ACTIVE",
      visibility: "PUBLIC",
      slug: "hamburguer-classico",
      primaryImage: null,
      variantCount: 0,
      createdAt: "",
      updatedAt: "",
    };
    productsApi.createProduct.mockResolvedValue(created);
    const onSaved = vi.fn();

    render(<ProductFormDialog organizationId="org-a" categories={categories} onClose={vi.fn()} onSaved={onSaved} />);
    await userEvent.type(screen.getByLabelText("Nome *"), "Hambúrguer Clássico");
    await userEvent.type(screen.getByLabelText("Descrição"), "Carne artesanal");
    await userEvent.selectOptions(screen.getByLabelText("Categoria"), "cat-1");
    await userEvent.type(screen.getByLabelText("Preço base (Kz)"), "3500,00");
    await userEvent.selectOptions(screen.getByLabelText("Visibilidade na Loja Online"), "PUBLIC");

    expect(screen.getByLabelText("Endereço amigável (slug)")).toHaveValue("hamburguer-classico");

    await userEvent.click(screen.getByRole("button", { name: "Adicionar produto" }));
    await waitFor(() =>
      expect(productsApi.createProduct).toHaveBeenCalledWith("org-a", {
        name: "Hambúrguer Clássico",
        description: "Carne artesanal",
        categoryId: "cat-1",
        unit: "UNIT",
        price: "3500.00",
        visibility: "PUBLIC",
        slug: "hamburguer-classico",
      }),
    );
    expect(onSaved).toHaveBeenCalledWith(created);
  });
});

describe("ProductVariantsSection", () => {
  it("lists variants and lets seller add a new size option", async () => {
    productsApi.createProductVariant.mockResolvedValue({ ...existingVariant, id: "var-2", slug: "1l", label: "1 Litro", sizeAmount: "1.00", sizeUnit: "L", price: "2800.00" });

    render(<ProductVariantsSection organizationId="org-a" productId="prod-1" canEdit />);
    expect(await screen.findByText("500ml")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Nova opção" }));
    const dialog = screen.getByRole("dialog", { name: "Nova opção / variante" });
    await userEvent.type(within(dialog).getByLabelText("Rótulo *"), "1 Litro");
    await userEvent.clear(within(dialog).getByLabelText("Quantidade / Medida *"));
    await userEvent.type(within(dialog).getByLabelText("Quantidade / Medida *"), "1");
    await userEvent.selectOptions(within(dialog).getByLabelText("Unidade *"), "L");
    await userEvent.type(within(dialog).getByLabelText("Preço (Kz)"), "2800,00");
    await userEvent.click(within(dialog).getByRole("button", { name: "Adicionar opção" }));

    await waitFor(() =>
      expect(productsApi.createProductVariant).toHaveBeenCalledWith("org-a", "prod-1", {
        label: "1 Litro",
        slug: "1-litro",
        sizeAmount: "1",
        sizeUnit: "L",
        price: "2800.00",
        visibility: "PUBLIC",
        position: 2,
      }),
    );
  });
});
