import { createClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { supabase } from "../../../config/supabase.js";
import type { Actor } from "../../../shared/types/auth.js";
import { AssetLoanService } from "../services/assetLoanService.js";

/**
 * Runs the loan service against a real Postgres through PostgREST. The unit
 * tests mock the repositories, so only these prove that a failed change leaves
 * nothing behind.
 */

const today = new Date().toISOString().slice(0, 10);
let superAdmin: Actor;
let hqAdmin: Actor;
let hq: number;
let branch: number;
let borrower: number;
let assetTypeId: number;
let productId: number;

const insert = async (table: string, row: object) => {
  const { data, error } = await supabase.from(table).insert(row).select("*").single();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
};

const addAsset = async (name: string, locationId = hq): Promise<number> =>
  (
    await insert("asset", {
      asset_name: name,
      product_id: productId,
      asset_type_id: assetTypeId,
      location_id: locationId,
    })
  ).asset_id;

const readAsset = async (assetId: number) =>
  (await supabase.from("asset").select("*").eq("asset_id", assetId).single()).data;

const countRows = async (table: string) =>
  (await supabase.from(table).select("*", { count: "exact", head: true })).count;

const lend = (assetIds: number[], dates = {}) =>
  AssetLoanService.createAssetLoan(
    {
      locationId: hq,
      borrowerProfileId: borrower,
      startLoanDate: today,
      endLoanDate: "2099-01-01",
      items: assetIds.map((assetId) => ({ assetId })),
      ...dates,
    },
    superAdmin
  );

beforeAll(async () => {
  const user = await insert("users", {
    username: "root",
    email: "root@example.com",
    password: "x",
    role: "super_admin",
  });
  superAdmin = { userId: user.user_id, role: "super_admin" };
  hq = (await insert("locations", { name: "HQ", address: "1 Main St" })).location_id;
  branch = (await insert("locations", { name: "Branch", address: "1 Main St" })).location_id;
  hqAdmin = { userId: user.user_id, role: "admin", allowedLocationIds: [hq] };
  borrower = (await insert("profile", { full_name: "Jane", phone: "1", location_id: hq })).profile_id;
  assetTypeId = (
    await insert("asset_type", { name: "Laptop", type_key: "laptop", location_id: hq })
  ).asset_type_id;
  productId = (
    await insert("product", {
      product_name: "Latitude",
      asset_type_id: assetTypeId,
      location_id: hq,
    })
  ).product_id;
});

beforeEach(async () => {
  await supabase.from("asset_loan").delete().gt("asset_loan_id", 0);
  await supabase.from("asset").delete().gt("asset_id", 0);
});

describe("create", () => {
  it("creates the loan and items, and marks every asset as loaned", async () => {
    const ids = [await addAsset("a"), await addAsset("b")];

    const loan = await lend(ids);

    expect(loan).toMatchObject({ status: "Active", version: 1, startLoanDate: today });
    expect(loan.items.map((item) => item.assetId)).toEqual(ids);
    for (const id of ids) {
      expect(await readAsset(id)).toMatchObject({
        status: "Loaned",
        loanable: false,
        loan_to_profile_id: borrower,
        version: 2,
      });
    }
  });

  it("lends an asset only once when two people lend it at the same time", async () => {
    const shared = await addAsset("shared");
    const others = [await addAsset("x"), await addAsset("y")];

    const results = await Promise.allSettled([
      lend([shared, others[0]]),
      lend([others[1], shared]),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const failed = results.find((result) => result.status === "rejected");
    expect(failed?.reason.message).toMatch(/modified by another user|not available for loan/);
    // Nothing is left of the losing loan: no loan, no items, and its other asset is free.
    expect(await countRows("asset_loan")).toBe(1);
    expect(await countRows("asset_loan_item")).toBe(2);
    const states = await Promise.all(others.map(readAsset));
    expect(states.map((asset) => asset.status).sort()).toEqual(["In Storage", "Loaned"]);
  });
});

describe("resolve items", () => {
  it("keeps the loan open until the last item, then closes it as Returned", async () => {
    const loan = await lend([await addAsset("a"), await addAsset("b")]);
    const [first, second] = loan.items;

    const open = await AssetLoanService.updateLoanItemStatus(
      loan.assetLoanId,
      first.loanItemId,
      { itemStatus: "Cancelled", version: 1 },
      superAdmin
    );
    expect(open).toMatchObject({ status: "Active", version: 1 });

    const closed = await AssetLoanService.updateLoanItemStatus(
      loan.assetLoanId,
      second.loanItemId,
      { itemStatus: "Lost", version: 1 },
      superAdmin
    );
    expect(closed).toMatchObject({ status: "Returned", returnDate: today, version: 2 });
    expect(await readAsset(second.assetId)).toMatchObject({
      status: "Lost",
      loanable: false,
      loan_to_profile_id: null,
    });
  });

  it("closes the loan as Cancelled when every item was cancelled", async () => {
    const loan = await lend([await addAsset("a")]);
    const closed = await AssetLoanService.updateLoanItemStatus(
      loan.assetLoanId,
      loan.items[0].loanItemId,
      { itemStatus: "Cancelled", version: 1 },
      superAdmin
    );
    expect(closed.status).toBe("Cancelled");
  });

  it("closes the loan when the last two items are returned at the same time", async () => {
    const loan = await lend([await addAsset("a"), await addAsset("b")]);

    await Promise.all(
      loan.items.map((item) =>
        AssetLoanService.updateLoanItemStatus(
          loan.assetLoanId,
          item.loanItemId,
          { itemStatus: "Returned", version: 1 },
          superAdmin
        )
      )
    );

    const after = await AssetLoanService.getAssetLoanById(loan.assetLoanId, superAdmin);
    expect(after.status).toBe("Returned");
  });

  it("refuses a stale item version with a 409", async () => {
    const loan = await lend([await addAsset("a")]);
    await expect(
      AssetLoanService.updateLoanItemStatus(
        loan.assetLoanId,
        loan.items[0].loanItemId,
        { itemStatus: "Returned", version: 9 },
        superAdmin
      )
    ).rejects.toMatchObject({ statusCode: 409, message: /item was modified by another user/ });
  });
});

describe("return and cancel", () => {
  it("returns every item and frees the assets", async () => {
    const ids = [await addAsset("a"), await addAsset("b")];
    const loan = await lend(ids);

    const returned = await AssetLoanService.returnAssetLoan(
      loan.assetLoanId,
      { version: 1 },
      superAdmin
    );

    expect(returned).toMatchObject({ status: "Returned", returnDate: today, version: 2 });
    expect(returned.items.every((item) => item.itemStatus === "Returned")).toBe(true);
    expect((await readAsset(ids[1])).status).toBe("In Storage");
  });

  it("changes nothing when one asset cannot be updated", async () => {
    const ids = [await addAsset("a"), await addAsset("b")];
    const loan = await lend(ids);
    // The second asset moved to a location this admin cannot access.
    await supabase.from("asset").update({ location_id: branch }).eq("asset_id", ids[1]);

    await expect(
      AssetLoanService.returnAssetLoan(loan.assetLoanId, { version: 1 }, hqAdmin)
    ).rejects.toMatchObject({ statusCode: 409 });

    const after = await AssetLoanService.getAssetLoanById(loan.assetLoanId, superAdmin);
    expect(after).toMatchObject({ status: "Active", version: 1 });
    expect(after.items.map((item) => item.itemStatus)).toEqual(["Loaned", "Loaned"]);
    expect((await readAsset(ids[0])).status).toBe("Loaned");
  });

  it("cancels a loan that has not started yet", async () => {
    const loan = await lend([await addAsset("a")], { startLoanDate: "2098-01-01" });
    const cancelled = await AssetLoanService.cancelAssetLoan(
      loan.assetLoanId,
      { version: 1 },
      superAdmin
    );
    expect(cancelled).toMatchObject({ status: "Cancelled", returnDate: "2098-01-01" });
  });

  it("closes a loan left open with no item on loan", async () => {
    const loan = await lend([await addAsset("a")]);
    await supabase
      .from("asset_loan_item")
      .update({ item_status: "Returned" })
      .eq("asset_loan_id", loan.assetLoanId);

    const returned = await AssetLoanService.returnAssetLoan(
      loan.assetLoanId,
      { version: 1 },
      superAdmin
    );
    expect(returned.status).toBe("Returned");
  });
});

describe("update and delete", () => {
  it("records an extension only when the end date changes", async () => {
    const loan = await lend([await addAsset("a")]);

    const noted = await AssetLoanService.updateAssetLoan(
      loan.assetLoanId,
      { remark: "note", version: 1 },
      superAdmin
    );
    expect(noted).toMatchObject({ remark: "note", version: 2, extensionHistory: [] });

    const extended = await AssetLoanService.updateAssetLoan(
      loan.assetLoanId,
      { endLoanDate: "2099-06-01", version: 2 },
      superAdmin
    );
    expect(extended.remark).toBe("note");
    expect(extended.extensionHistory).toEqual([
      expect.objectContaining({
        previousEndLoanDate: "2099-01-01",
        newEndLoanDate: "2099-06-01",
      }),
    ]);

    await expect(
      AssetLoanService.updateAssetLoan(
        loan.assetLoanId,
        { endLoanDate: "2099-09-01", version: 2 },
        superAdmin
      )
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(await countRows("asset_loan_extension_history")).toBe(1);
  });

  it("removes items and history with the loan", async () => {
    const loan = await lend([await addAsset("a")]);
    await AssetLoanService.returnAssetLoan(loan.assetLoanId, { version: 1 }, superAdmin);
    await AssetLoanService.deleteAssetLoan(loan.assetLoanId, superAdmin);
    expect(await countRows("asset_loan_item")).toBe(0);
  });
});

describe("Row Level Security", () => {
  it("hides every table from the anon key", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_KEY!);
    expect(await countRows("users")).toBe(1);
    expect((await anon.from("users").select("*")).data).toEqual([]);
    const { error } = await anon.from("locations").insert({ name: "Nope", address: "1 Main St" });
    expect(error?.code).toBe("42501");
  });
});
