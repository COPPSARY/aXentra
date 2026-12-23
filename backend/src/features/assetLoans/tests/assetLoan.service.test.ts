import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../activityLog/services/activityLogService.js", () => ({
  ActivityLogService: {
    record: vi.fn(),
    recordMany: vi.fn(),
  },
}));

vi.mock("../../../shared/utils/rbac.js", () => ({
  requirePermission: vi.fn(),
  hasPermission: vi.fn(),
}));

vi.mock("../repositories/assetLoanRepository.js", () => ({
  AssetLoanRepository: {
    listPaginated: vi.fn(),
    countByStatus: vi.fn(),
    findById: vi.fn(),
    findByShareToken: vi.fn(),
    createWithItems: vi.fn(),
    applyChanges: vi.fn(),
    update: vi.fn(),
    deleteById: vi.fn(),
  },
}));

vi.mock("../repositories/assetLoanItemRepository.js", () => ({
  AssetLoanItemRepository: {
    listByLoanId: vi.fn(),
    listByLoanIds: vi.fn(),
    findById: vi.fn(),
    countByLoanIdAndStatus: vi.fn(),
    listByAssetId: vi.fn(),
    listLoanedByAssetId: vi.fn(),
  },
}));

vi.mock("../repositories/assetLoanExtensionHistoryRepository.js", () => ({
  AssetLoanExtensionHistoryRepository: {
    listByLoanId: vi.fn(),
  },
}));

vi.mock("../../assets/repositories/assetRepository.js", () => ({
  AssetRepository: {
    findById: vi.fn(),
    findByIds: vi.fn(),
  },
}));

vi.mock("../../profiles/repositories/profileRepository.js", () => ({
  ProfileRepository: {
    list: vi.fn(),
    findById: vi.fn(),
  },
}));

vi.mock("../../locations/repositories/locationRepository.js", () => ({
  LocationRepository: {
    findById: vi.fn(),
  },
}));

vi.mock("../../users/repositories/userRepository.js", () => ({
  UserRepository: {
    findUserById: vi.fn(),
  },
}));

vi.mock("../../../shared/utils/crypto.js", () => ({
  generateRandomToken: vi.fn(),
}));

import { AssetLoanService } from "../services/assetLoanService.js";
import { AssetLoanRepository } from "../repositories/assetLoanRepository.js";
import { AssetLoanItemRepository } from "../repositories/assetLoanItemRepository.js";
import { AssetLoanExtensionHistoryRepository } from "../repositories/assetLoanExtensionHistoryRepository.js";
import { AssetRepository } from "../../assets/repositories/assetRepository.js";
import { ProfileRepository } from "../../profiles/repositories/profileRepository.js";
import { LocationRepository } from "../../locations/repositories/locationRepository.js";
import { UserRepository } from "../../users/repositories/userRepository.js";
import { generateRandomToken } from "../../../shared/utils/crypto.js";
import { ActivityLogService } from "../../activityLog/services/activityLogService.js";
import { ConflictError } from "../../../shared/utils/AppError.js";
import type { Actor } from "../../../shared/types/auth.js";
import { partial, stub } from "../../../shared/tests/helpers/stub.js";
import type { AssetLoan } from "../models/assetLoanModel.js";
import type { AssetLoanItemStatus } from "../../../shared/utils/constants.js";

const superAdmin = { userId: 1, role: "super_admin" } satisfies Actor;
const admin = { userId: 2, role: "admin", allowedLocationIds: [1] } satisfies Actor;

describe("AssetLoanService.deriveAssetStateFromItem", () => {
  it("Loaned → assigns borrower and disables loanable", () => {
    expect(AssetLoanService.deriveAssetStateFromItem("Loaned", 42)).toEqual({
      status: "Loaned",
      loanable: false,
      loanToProfileId: 42,
    });
  });

  it("Returned → frees the asset", () => {
    expect(AssetLoanService.deriveAssetStateFromItem("Returned", 42)).toEqual({
      status: "In Storage",
      loanable: true,
      loanToProfileId: null,
    });
  });

  it("Lost → asset becomes Lost, loanable false, no profile", () => {
    expect(AssetLoanService.deriveAssetStateFromItem("Lost", 42)).toEqual({
      status: "Lost",
      loanable: false,
      loanToProfileId: null,
    });
  });

  it("Damaged → asset becomes Damaged, loanable false, no profile", () => {
    expect(AssetLoanService.deriveAssetStateFromItem("Damaged", 42)).toEqual({
      status: "Damaged",
      loanable: false,
      loanToProfileId: null,
    });
  });

  it("unknown status → BadRequestError", () => {
    expect(() => AssetLoanService.deriveAssetStateFromItem("Weird" as AssetLoanItemStatus, 42)).toThrow(
      /Unknown loan item status/
    );
  });
});

describe("AssetLoanService.isOverdue", () => {
  it("Active loan past end_loan_date is overdue", () => {
    expect(
      AssetLoanService.isOverdue(partial<AssetLoan>({ status: "Active", endLoanDate: "2000-01-01" }))
    ).toBe(true);
  });

  it("Active loan with future end is not overdue", () => {
    expect(
      AssetLoanService.isOverdue(partial<AssetLoan>({ status: "Active", endLoanDate: "2099-01-01" }))
    ).toBe(false);
  });

  it("Returned loan is never overdue", () => {
    expect(
      AssetLoanService.isOverdue(partial<AssetLoan>({ status: "Returned", endLoanDate: "2000-01-01" }))
    ).toBe(false);
  });

  it("Cancelled loan is never overdue", () => {
    expect(
      AssetLoanService.isOverdue(partial<AssetLoan>({ status: "Cancelled", endLoanDate: "2000-01-01" }))
    ).toBe(false);
  });
});

describe("AssetLoanService.decorateAssetLoan", () => {
  it("adds effectiveStatus=Overdue when past end date", () => {
    const decorated = AssetLoanService.decorateAssetLoan(
      partial<AssetLoan>({ status: "Active", endLoanDate: "2000-01-01" }),
      []
    );
    expect(decorated.effectiveStatus).toBe("Overdue");
    expect(decorated.isOverdue).toBe(true);
  });

  it("effectiveStatus mirrors stored status when not overdue", () => {
    const decorated = AssetLoanService.decorateAssetLoan(
      partial<AssetLoan>({ status: "Returned", endLoanDate: "2000-01-01" }),
      []
    );
    expect(decorated.effectiveStatus).toBe("Returned");
    expect(decorated.isOverdue).toBe(false);
  });

  it("adds shareUrl when the loan has a share token", () => {
    const decorated = AssetLoanService.decorateAssetLoan(
      partial<AssetLoan>({ status: "Active", endLoanDate: "2099-01-01", shareToken: "raw-share-token" }),
      []
    );
    expect(decorated.shareUrl).toContain("/public/loan/raw-share-token");
  });
});

describe("AssetLoanService.getAssetLoanById", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns items plus extension history on the detail response", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      endLoanDate: "2099-01-01",
    });
    stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([
      { loanItemId: 12, assetLoanId: 7, itemStatus: "Loaned" },
    ]);
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([
      {
        assetLoanExtensionHistoryId: 3,
        assetLoanId: 7,
        previousEndLoanDate: "2026-06-10",
        newEndLoanDate: "2026-06-15",
      },
    ]);

    const result = await AssetLoanService.getAssetLoanById(7, superAdmin);

    expect(result.items).toHaveLength(1);
    expect(result.extensionHistory).toEqual([
      expect.objectContaining({
        assetLoanExtensionHistoryId: 3,
        previousEndLoanDate: "2026-06-10",
        newEndLoanDate: "2026-06-15",
      }),
    ]);
  });
});

describe("AssetLoanService.getPublicAssetLoanByToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns public loan data for an active shared token", async () => {
    stub(AssetLoanRepository.findByShareToken).mockResolvedValue({
      assetLoanId: 7,
      locationId: 1,
      borrowerProfileId: 9,
      lenderUserId: 2,
      startLoanDate: "2026-06-01",
      endLoanDate: "2099-01-01",
      returnDate: null,
      remark: "Handle with care",
      status: "Active",
      shareToken: "raw-token",
      shareEnabled: true,
      version: 3,
      createdAt: "2026-06-01T00:00:00.000Z",
      updatedAt: "2026-06-02T00:00:00.000Z",
    });
    stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([
      { loanItemId: 12, assetId: 55, itemStatus: "Loaned", returnDate: null },
      { loanItemId: 13, assetId: 56, itemStatus: "Lost", returnDate: null },
    ]);
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 9,
      fullName: "Jane Doe",
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      {
        assetId: 55,
        assetName: "Dell Latitude 5420",
        assetTag: "BC-34770",
        description: "Laptop",
      },
      {
        assetId: 56,
        assetName: "HP Dock G5",
        assetTag: "BC-34771",
        description: null,
      },
    ]);
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([
      {
        assetLoanExtensionHistoryId: 5,
        assetLoanId: 7,
        previousEndLoanDate: "2026-06-05",
        newEndLoanDate: "2026-06-10",
      },
    ]);
    stub(LocationRepository.findById).mockResolvedValue({
      locationId: 1,
      name: "  Phnom Penh Branch ",
    });
    stub(UserRepository.findUserById).mockResolvedValue({
      userId: 2,
      firstName: "Sok",
      lastName: "Dara",
      username: "sdara",
    });

    const result = await AssetLoanService.getPublicAssetLoanByToken("raw-token");

    expect(AssetLoanRepository.findByShareToken).toHaveBeenCalledWith("raw-token");
    expect(ProfileRepository.findById).toHaveBeenCalledWith(9);
    expect(AssetRepository.findByIds).toHaveBeenCalledWith([55, 56]);
    expect(AssetLoanExtensionHistoryRepository.listByLoanId).toHaveBeenCalledWith(7);
    expect(LocationRepository.findById).toHaveBeenCalledWith(1);
    expect(UserRepository.findUserById).toHaveBeenCalledWith(2);
    expect(result).toEqual({
      reference: "LN-00007",
      status: "Active",
      borrowerName: "Jane Doe",
      locationName: "Phnom Penh Branch",
      issuedBy: "Sok Dara",
      startDate: "2026-06-01",
      endDate: "2099-01-01",
      returnDate: null,
      remark: "Handle with care",
      updatedAt: "2026-06-02T00:00:00.000Z",
      items: [
        {
          name: "Dell Latitude 5420",
          identifier: "BC-34770",
          description: "Laptop",
          status: "Loaned",
        },
        {
          name: "HP Dock G5",
          identifier: "BC-34771",
          description: null,
          status: "Lost",
        },
      ],
      extensionHistory: [
        {
          previousEndDate: "2026-06-05",
          newEndDate: "2026-06-10",
          updatedAt: null,
        },
      ],
    });
    // The public view must not leak internal ids.
    const internal = result as Record<string, unknown>;
    expect(internal.borrowerProfileId).toBeUndefined();
    expect(internal.lenderUserId).toBeUndefined();
    expect(internal.locationId).toBeUndefined();
  });

  describe("branch and issuer names", () => {
    const arrangeLoan = () => {
      stub(AssetLoanRepository.findByShareToken).mockResolvedValue({
        assetLoanId: 7,
        locationId: 1,
        borrowerProfileId: 9,
        lenderUserId: 2,
        startLoanDate: "2026-06-01",
        endLoanDate: "2099-01-01",
        status: "Active",
        shareEnabled: true,
      });
      stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([]);
      stub(ProfileRepository.findById).mockResolvedValue({ profileId: 9, fullName: "Jane Doe" });
      stub(AssetRepository.findByIds).mockResolvedValue([]);
      stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([]);
    };

    it("omits both names when the lookups fail, instead of failing the page", async () => {
      arrangeLoan();
      stub(LocationRepository.findById).mockRejectedValue(new Error("db down"));
      stub(UserRepository.findUserById).mockRejectedValue(new Error("db down"));

      const result = await AssetLoanService.getPublicAssetLoanByToken("raw-token");

      expect(result).toMatchObject({ borrowerName: "Jane Doe", locationName: null, issuedBy: null });
    });

    it("names the issuer by username when they have no first or last name", async () => {
      arrangeLoan();
      stub(LocationRepository.findById).mockResolvedValue({ locationId: 1, name: "HQ" });
      stub(UserRepository.findUserById).mockResolvedValue({
        userId: 2,
        firstName: null,
        lastName: null,
        username: "sdara",
      });

      const result = await AssetLoanService.getPublicAssetLoanByToken("raw-token");

      expect(result).toMatchObject({ locationName: "HQ", issuedBy: "sdara" });
    });

    it("does not look anything up when the loan has no issuer", async () => {
      arrangeLoan();
      stub(AssetLoanRepository.findByShareToken).mockResolvedValue({
        assetLoanId: 7,
        locationId: 1,
        borrowerProfileId: 9,
        lenderUserId: 0,
        startLoanDate: "2026-06-01",
        endLoanDate: "2099-01-01",
        status: "Active",
        shareEnabled: true,
      });
      stub(LocationRepository.findById).mockResolvedValue({ locationId: 1, name: "HQ" });

      const result = await AssetLoanService.getPublicAssetLoanByToken("raw-token");

      expect(UserRepository.findUserById).not.toHaveBeenCalled();
      expect(result).toMatchObject({ issuedBy: null });
    });
  });
});

describe("AssetLoanService.createAssetLoan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates the loan, its items and the asset changes in one call", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 5,
      locationId: 1,
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "In Storage", loanable: true, locationId: 1, version: 1 },
      { assetId: 11, status: "In Storage", loanable: true, locationId: 1, version: 1 },
    ]);
    stub(AssetLoanRepository.createWithItems).mockResolvedValue({
      loan: {
        assetLoanId: 99,
        status: "Active",
        endLoanDate: "2099-01-01",
        version: 1,
      },
      items: [
        { loanItemId: 1, assetId: 10, itemStatus: "Loaned" },
        { loanItemId: 2, assetId: 11, itemStatus: "Loaned" },
      ],
    });

    const result = await AssetLoanService.createAssetLoan(
      {
        locationId: 1,
        borrowerProfileId: 5,
        startLoanDate: "2026-05-29",
        endLoanDate: "2099-01-01",
        items: [{ assetId: 10 }, { assetId: 11 }],
      },
      admin
    );

    expect(AssetLoanRepository.createWithItems).toHaveBeenCalledTimes(1);
    const [loan, assets, actorId, scope] = vi.mocked(AssetLoanRepository.createWithItems).mock
      .calls[0];
    expect(loan).toMatchObject({ lenderUserId: admin.userId, status: "Active" });
    expect(assets).toEqual([
      expect.objectContaining({ assetId: 10, version: 1 }),
      expect.objectContaining({ assetId: 11, version: 1 }),
    ]);
    expect(actorId).toBe(admin.userId);
    expect(scope).toEqual([1]);
    expect(result.assetLoanId).toBe(99);
    expect(result.items).toHaveLength(2);
  });

  it("uses payload lenderUserId when the client provides one", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 5,
      locationId: 1,
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "In Storage", loanable: true, locationId: 1, version: 1 },
    ]);
    stub(AssetLoanRepository.createWithItems).mockResolvedValue({
      loan: {
        assetLoanId: 99,
        status: "Active",
        endLoanDate: "2099-01-01",
        version: 1,
      },
      items: [
        { loanItemId: 1, assetId: 10, itemStatus: "Loaned" },
      ],
    });

    await AssetLoanService.createAssetLoan(
      {
        locationId: 1,
        borrowerProfileId: 5,
        lenderUserId: 77,
        startLoanDate: "2026-05-29",
        endLoanDate: "2099-01-01",
        items: [{ assetId: 10 }],
      },
      admin
    );

    expect(vi.mocked(AssetLoanRepository.createWithItems).mock.calls[0][0].lenderUserId).toBe(77);
  });

  it("creates a past-due loan with stored status Overdue", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 5,
      locationId: 1,
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "In Storage", loanable: true, locationId: 1, version: 1 },
    ]);
    stub(AssetLoanRepository.createWithItems).mockResolvedValue({
      loan: {
        assetLoanId: 100,
        status: "Overdue",
        endLoanDate: "2000-01-01",
        version: 1,
      },
      items: [
        { loanItemId: 1, assetId: 10, itemStatus: "Loaned" },
      ],
    });

    await AssetLoanService.createAssetLoan(
      {
        locationId: 1,
        borrowerProfileId: 5,
        startLoanDate: "1999-12-30",
        endLoanDate: "2000-01-01",
        items: [{ assetId: 10 }],
      },
      admin
    );

    expect(vi.mocked(AssetLoanRepository.createWithItems).mock.calls[0][0].status).toBe("Overdue");
  });

  it("rejects when items contain a non-loanable asset", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 5,
      locationId: 1,
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "Damaged", loanable: false, locationId: 1, version: 1 },
    ]);

    await expect(
      AssetLoanService.createAssetLoan(
        {
          locationId: 1,
          borrowerProfileId: 5,
          startLoanDate: "2026-05-29",
          endLoanDate: "2099-01-01",
          items: [{ assetId: 10 }],
        },
        admin
      )
    ).rejects.toThrow(/not available for loan/);

    expect(AssetLoanRepository.createWithItems).not.toHaveBeenCalled();
  });

  it("rejects when an asset location differs from the requested loan location", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({
      profileId: 5,
      locationId: 1,
    });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "In Storage", loanable: true, locationId: 2, version: 1 },
    ]);

    await expect(
      AssetLoanService.createAssetLoan(
        {
          locationId: 1,
          borrowerProfileId: 5,
          startLoanDate: "2026-05-29",
          endLoanDate: "2099-01-01",
          items: [{ assetId: 10 }],
        },
        admin
      )
    ).rejects.toThrow(/does not belong to the requested loan location/);
  });

  it("passes a database conflict on and records no activity", async () => {
    stub(ProfileRepository.findById).mockResolvedValue({ profileId: 5, locationId: 1 });
    stub(AssetRepository.findByIds).mockResolvedValue([
      { assetId: 10, status: "In Storage", loanable: true, locationId: 1, version: 1 },
    ]);
    stub(AssetLoanRepository.createWithItems).mockRejectedValue(new ConflictError("stale"));

    await expect(
      AssetLoanService.createAssetLoan(
        {
          locationId: 1,
          borrowerProfileId: 5,
          startLoanDate: "2026-05-29",
          endLoanDate: "2099-01-01",
          items: [{ assetId: 10 }],
        },
        admin
      )
    ).rejects.toThrow("stale");

    expect(ActivityLogService.record).not.toHaveBeenCalled();
  });
});

describe("AssetLoanService.updateAssetLoan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const recordedMetadata = () =>
    vi.mocked(ActivityLogService.record).mock.calls[0][0].metadata;

  it("extends the loan when endLoanDate changes", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Overdue",
      startLoanDate: "2026-06-01",
      endLoanDate: "2026-06-10",
      version: 1,
    });
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: {
        assetLoanId: 7,
        status: "Active",
        endLoanDate: "2099-06-15",
        version: 2,
      },
      items: [],
    });
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([
      {
        assetLoanExtensionHistoryId: 3,
        assetLoanId: 7,
        previousEndLoanDate: "2026-06-10",
        newEndLoanDate: "2099-06-15",
      },
    ]);

    const result = await AssetLoanService.updateAssetLoan(
      7,
      { endLoanDate: "2099-06-15", version: 1 },
      admin
    );

    expect(AssetLoanRepository.applyChanges).toHaveBeenCalledWith({
      assetLoanId: 7,
      expectedVersion: 1,
      loanUpdates: { end_loan_date: "2099-06-15", status: "Active" },
      actorId: 2,
      locationScope: [1],
    });
    expect(recordedMetadata()).toMatchObject({
      extended: true,
      previousEndLoanDate: "2026-06-10",
      newEndLoanDate: "2099-06-15",
    });
    expect(result.extensionHistory).toHaveLength(1);
  });

  it("does not count as an extension when only remark changes", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      startLoanDate: "2026-06-01",
      endLoanDate: "2026-06-10",
      version: 1,
    });
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: {
        assetLoanId: 7,
        status: "Active",
        endLoanDate: "2026-06-10",
        version: 2,
      },
      items: [],
    });
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([]);

    await AssetLoanService.updateAssetLoan(
      7,
      { remark: "extended by phone", version: 1 },
      admin
    );

    expect(recordedMetadata()).toMatchObject({ extended: false });
  });

  it("does not count as an extension when endLoanDate is unchanged", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      startLoanDate: "2026-06-01",
      endLoanDate: "2026-06-10",
      version: 1,
    });
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: {
        assetLoanId: 7,
        status: "Active",
        endLoanDate: "2026-06-10",
        version: 2,
      },
      items: [],
    });
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([]);

    await AssetLoanService.updateAssetLoan(
      7,
      { endLoanDate: "2026-06-10", version: 1 },
      admin
    );

    expect(recordedMetadata()).toMatchObject({ extended: false });
  });

  it("remark-only updates also correct stale open status when loan is already past due", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      startLoanDate: "2026-06-01",
      endLoanDate: "2000-01-01",
      version: 1,
    });
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: {
        assetLoanId: 7,
        status: "Overdue",
        endLoanDate: "2000-01-01",
        version: 2,
      },
      items: [],
    });
    stub(AssetLoanExtensionHistoryRepository.listByLoanId).mockResolvedValue([]);

    await AssetLoanService.updateAssetLoan(
      7,
      { remark: "note only", version: 1 },
      admin
    );

    expect(AssetLoanRepository.applyChanges).toHaveBeenCalledWith(
      expect.objectContaining({ loanUpdates: { remark: "note only", status: "Overdue" } })
    );
  });
});

describe("AssetLoanService.createAssetLoanShare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates a new share token and returns the share url", async () => {
    stub(generateRandomToken).mockReturnValue("raw-share-token");
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      version: 2,
    });
    stub(AssetLoanRepository.update).mockResolvedValue({
      assetLoanId: 7,
      shareToken: "raw-share-token",
      shareEnabled: true,
      version: 3,
    });

    const result = await AssetLoanService.createAssetLoanShare(
      7,
      admin
    );

    expect(generateRandomToken).toHaveBeenCalledWith(16);
    expect(AssetLoanRepository.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        share_token: "raw-share-token",
        share_enabled: true,
      }),
      2,
      expect.anything()
    );
    expect(result.shareToken).toBe("raw-share-token");
    expect(result.shareEnabled).toBe(true);
    expect(result.shareUrl).toContain("/public/loan/raw-share-token");
  });
});

describe("AssetLoanService.disableAssetLoanShare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("disables an existing shared loan link", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      version: 3,
    });
    stub(AssetLoanRepository.update).mockResolvedValue({
      assetLoanId: 7,
      shareEnabled: false,
      version: 4,
    });

    const result = await AssetLoanService.disableAssetLoanShare(
      7,
      admin
    );

    expect(AssetLoanRepository.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        share_enabled: false,
      }),
      3,
      expect.anything()
    );
    expect(result).toEqual({
      assetLoanId: 7,
      shareEnabled: false,
      version: 4,
    });
  });
});

describe("AssetLoanService.updateLoanItemStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Closing the loan once every item is settled happens in the database
  // function; assetLoanTransactions.db.test.ts covers it.
  it.each([
    ["Returned", "In Storage", true],
    ["Cancelled", "In Storage", true],
    ["Lost", "Lost", false],
    ["Damaged", "Damaged", false],
  ] as const)("%s item moves its asset to %s", async (itemStatus, assetStatus, assetLoanable) => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Overdue",
      borrowerProfileId: 5,
      endLoanDate: "2000-01-01",
      version: 1,
    });
    stub(AssetLoanItemRepository.findById).mockResolvedValue({
      loanItemId: 12,
      assetLoanId: 7,
      assetId: 10,
      itemStatus: "Loaned",
      version: 4,
    });
    stub(AssetRepository.findById).mockResolvedValue({ assetId: 10, assetName: "Laptop" });
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: { assetLoanId: 7, status: "Returned" },
      items: [{ loanItemId: 12, itemStatus }],
    });

    const result = await AssetLoanService.updateLoanItemStatus(
      7,
      12,
      { itemStatus, version: 3 },
      admin
    );

    expect(AssetLoanRepository.applyChanges).toHaveBeenCalledWith({
      assetLoanId: 7,
      // The version the client sent, not the one just read, so a stale client is refused.
      items: [{ loanItemId: 12, version: 3, itemStatus, assetStatus, assetLoanable }],
      returnDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      actorId: 2,
      locationScope: [1],
    });
    expect(result.status).toBe("Returned");
  });

  it("rejects transition back to Loaned", async () => {
    await expect(
      AssetLoanService.updateLoanItemStatus(7, 12, { itemStatus: "Loaned", version: 1 }, superAdmin)
    ).rejects.toThrow(/Cannot transition an item back to Loaned/);
  });

  it("rejects updating an item on a Cancelled loan", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Cancelled",
      borrowerProfileId: 5,
      version: 1,
    });

    await expect(
      AssetLoanService.updateLoanItemStatus(7, 12, { itemStatus: "Returned", version: 1 }, superAdmin)
    ).rejects.toThrow(/cancelled loan/);
  });
});

describe("AssetLoanService.listAssetLoans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stub(AssetLoanItemRepository.listByLoanIds).mockResolvedValue([]);
  });

  const emptyCounts = {
    all: 0,
    Active: 0,
    Returned: 0,
    Overdue: 0,
    Cancelled: 0,
  };

  it("returns statusCounts alongside the page", async () => {
    stub(AssetLoanRepository.listPaginated).mockResolvedValue({
      items: [{ assetLoanId: 7, status: "Active", endLoanDate: "2099-01-01" }],
      totalItems: 1,
    });
    stub(AssetLoanRepository.countByStatus).mockResolvedValue({
      all: 12,
      Active: 5,
      Returned: 4,
      Overdue: 2,
      Cancelled: 1,
    });

    const result = await AssetLoanService.listAssetLoans(superAdmin, {});

    expect(result.statusCounts).toEqual({
      all: 12,
      Active: 5,
      Returned: 4,
      Overdue: 2,
      Cancelled: 1,
    });
    expect(result.assetLoans).toHaveLength(1);
  });

  it("passes every loan status to the count query", async () => {
    stub(AssetLoanRepository.listPaginated).mockResolvedValue({ items: [], totalItems: 0 });
    stub(AssetLoanRepository.countByStatus).mockResolvedValue(emptyCounts);

    await AssetLoanService.listAssetLoans(superAdmin, {});

    expect(AssetLoanRepository.countByStatus).toHaveBeenCalledWith({
      statuses: ["Active", "Returned", "Overdue", "Cancelled"],
      filters: {},
      locationScope: null,
    });
  });

  it("scopes counts to an admin's assigned locations", async () => {
    stub(AssetLoanRepository.listPaginated).mockResolvedValue({ items: [], totalItems: 0 });
    stub(AssetLoanRepository.countByStatus).mockResolvedValue(emptyCounts);

    await AssetLoanService.listAssetLoans(admin, {});

    expect(AssetLoanRepository.countByStatus).toHaveBeenCalledWith(
      expect.objectContaining({ locationScope: [1] })
    );
  });

  it("forwards non-status filters to the counts so they narrow together", async () => {
    stub(AssetLoanRepository.listPaginated).mockResolvedValue({ items: [], totalItems: 0 });
    stub(AssetLoanRepository.countByStatus).mockResolvedValue(emptyCounts);

    await AssetLoanService.listAssetLoans(superAdmin, {
      borrowerProfileId: 5,
      lenderUserId: 9,
    });

    expect(AssetLoanRepository.countByStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: { borrowerProfileId: 5, lenderUserId: 9 },
      })
    );
  });

  it("still passes the status filter to the repository, which drops it for counts", async () => {
    stub(AssetLoanRepository.listPaginated).mockResolvedValue({ items: [], totalItems: 0 });
    stub(AssetLoanRepository.countByStatus).mockResolvedValue({ ...emptyCounts, all: 12, Active: 5 });

    const result = await AssetLoanService.listAssetLoans(superAdmin, { status: "Active" });

    // The service forwards the same filters object to both calls; countByStatus
    // is what strips `status`, so the tab totals stay whole.
    expect(AssetLoanRepository.countByStatus).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { status: "Active" } })
    );
    expect(result.statusCounts.all).toBe(12);
  });

  it("fetches the page and the counts concurrently", async () => {
    const order: string[] = [];
    vi.mocked(AssetLoanRepository.listPaginated).mockImplementation(async () => {
      order.push("page:start");
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push("page:end");
      return { items: [], totalItems: 0 };
    });
    vi.mocked(AssetLoanRepository.countByStatus).mockImplementation(async () => {
      order.push("counts:start");
      return emptyCounts;
    });

    await AssetLoanService.listAssetLoans(superAdmin, {});

    // counts must start before the page resolves, i.e. not awaited serially.
    expect(order.indexOf("counts:start")).toBeLessThan(order.indexOf("page:end"));
  });

  it("rejects an unknown status before querying anything", async () => {
    await expect(
      AssetLoanService.listAssetLoans(superAdmin, { status: "Exploded" })
    ).rejects.toThrow(/status must be one of/);

    expect(AssetLoanRepository.countByStatus).not.toHaveBeenCalled();
    expect(AssetLoanRepository.listPaginated).not.toHaveBeenCalled();
  });
});

describe("AssetLoanService.cancelAssetLoan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects cancel when any item is already terminal", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      borrowerProfileId: 5,
      version: 1,
    });
    stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([
      { loanItemId: 1, assetId: 10, itemStatus: "Loaned" },
      { loanItemId: 2, assetId: 11, itemStatus: "Returned" },
    ]);

    await expect(
      AssetLoanService.cancelAssetLoan(7, { version: 1 }, superAdmin)
    ).rejects.toThrow(/already returned/);
  });

  it("cancels the loan and every item in one call", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      borrowerProfileId: 5,
      version: 1,
    });
    stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([
      { loanItemId: 1, assetId: 10, itemStatus: "Loaned", version: 1 },
      { loanItemId: 2, assetId: 11, itemStatus: "Loaned", version: 2 },
    ]);
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: { assetLoanId: 7, status: "Cancelled" },
      items: [],
    });

    await AssetLoanService.cancelAssetLoan(7, { version: 1 }, superAdmin);

    const change = { itemStatus: "Cancelled", assetStatus: "In Storage", assetLoanable: true };
    expect(AssetLoanRepository.applyChanges).toHaveBeenCalledTimes(1);
    expect(AssetLoanRepository.applyChanges).toHaveBeenCalledWith(
      expect.objectContaining({
        assetLoanId: 7,
        expectedVersion: 1,
        loanUpdates: { status: "Cancelled", return_date: expect.any(String) },
        items: [
          { loanItemId: 1, version: 1, ...change },
          { loanItemId: 2, version: 2, ...change },
        ],
        locationScope: null,
      })
    );
  });
});

describe("AssetLoanService.returnAssetLoan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns an overdue loan, leaving settled items alone", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Overdue",
      borrowerProfileId: 5,
      version: 1,
    });
    stub(AssetLoanItemRepository.listByLoanId).mockResolvedValue([
      { loanItemId: 1, assetId: 10, itemStatus: "Loaned", version: 1 },
      { loanItemId: 2, assetId: 11, itemStatus: "Lost", version: 2 },
    ]);
    stub(AssetLoanRepository.applyChanges).mockResolvedValue({
      loan: { assetLoanId: 7, status: "Returned" },
      items: [],
    });

    const result = await AssetLoanService.returnAssetLoan(7, { version: 1 }, superAdmin);

    expect(vi.mocked(AssetLoanRepository.applyChanges).mock.calls[0][0].items).toEqual([
      {
        loanItemId: 1,
        version: 1,
        itemStatus: "Returned",
        assetStatus: "In Storage",
        assetLoanable: true,
      },
    ]);
    expect(result.status).toBe("Returned");
  });

  it("rejects a stale version before writing", async () => {
    stub(AssetLoanRepository.findById).mockResolvedValue({
      assetLoanId: 7,
      status: "Active",
      version: 2,
    });

    await expect(
      AssetLoanService.returnAssetLoan(7, { version: 1 }, superAdmin)
    ).rejects.toThrow(/modified by another user/);
    expect(AssetLoanRepository.applyChanges).not.toHaveBeenCalled();
  });
});
