import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../activityLog/services/activityLogService.js", () => ({
  ActivityLogService: {
    record: vi.fn(),
    recordMany: vi.fn(),
  },
}));

vi.mock("../../../shared/utils/rbac.js", () => ({
  requirePermission: vi.fn(),
}));

vi.mock("../../assetTypes/repositories/assetTypeRepository.js", () => ({
  AssetTypeRepository: {
    findById: vi.fn(),
  },
}));

vi.mock("../repositories/productRepository.js", () => ({
  ProductRepository: {
    listByAssetTypeId: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteById: vi.fn(),
  },
}));

import { ProductService } from "../services/productService.js";
import { AssetTypeRepository } from "../../assetTypes/repositories/assetTypeRepository.js";
import { ProductRepository } from "../repositories/productRepository.js";
import type { Actor } from "../../../shared/types/auth.js";
import { stub } from "../../../shared/tests/helpers/stub.js";

describe("ProductService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createProduct should reject payload location outside asset type location", async () => {
    const actor = { userId: 1, role: "super_admin" } satisfies Actor;

    stub(AssetTypeRepository.findById).mockResolvedValue({
      assetTypeId: 10,
      locationId: 1,
    });

    await expect(
      ProductService.createProduct(
        10,
        {
          locationId: 2,
          productName: "Laptop Pro",
          manufacturer: "Dell",
          cost: 1000,
        },
        actor
      )
    ).rejects.toThrow("Asset type not found");

    expect(ProductRepository.create).not.toHaveBeenCalled();
  });

  it("updateProduct should map optional update fields", async () => {
    const actor = { userId: 9, role: "admin", allowedLocationIds: [3] } satisfies Actor;

    stub(ProductRepository.findById).mockResolvedValue({
      productId: 5,
      assetTypeId: 10,
      locationId: 3,
      productName: "Old",
      manufacturer: "Old",
      cost: 1,
    });

    stub(ProductRepository.update).mockResolvedValue({
      productId: 5,
      locationId: 3,
      productName: "Laptop",
      manufacturer: null,
      cost: 250,
    });

    const updated = await ProductService.updateProduct(
      5,
      {
        productName: "  Laptop  ",
        manufacturer: "   ",
        cost: 250,
        version: 1,
      },
      actor
    );

    expect(ProductRepository.update).toHaveBeenCalledWith(
      5,
      {
        updated_by: 9,
        product_name: "Laptop",
        manufacturer: null,
        cost: 250,
      },
      1,
      [3]
    );
    expect(updated.productId).toBe(5);
  });
});
