import { describe, expect, it } from "vitest";
import {
  changedFieldNames,
  suggestFieldName,
  toCamelCase,
  toFieldName,
} from "../../../src/utils/fieldNames.js";

describe("toCamelCase", () => {
  it("converts snake_case", () => {
    expect(toCamelCase("first_name")).toBe("firstName");
    expect(toCamelCase("loan_to_profile_id")).toBe("loanToProfileId");
    expect(toCamelCase("warranty_expiry_date")).toBe("warrantyExpiryDate");
  });

  it("leaves camelCase and single words unchanged", () => {
    expect(toCamelCase("gridFieldIds")).toBe("gridFieldIds");
    expect(toCamelCase("version")).toBe("version");
  });

  it("converts kebab-case too", () => {
    expect(toCamelCase("full-name")).toBe("fullName");
  });
});

describe("toFieldName", () => {
  it("uses the API name for a column that is not a plain conversion", () => {
    expect(toFieldName("options_json")).toBe("options");
  });

  it("falls back to camelCase for every other column", () => {
    expect(toFieldName("asset_type_id")).toBe("assetTypeId");
  });
});

describe("changedFieldNames", () => {
  it("returns camelCase for snake_case update keys and drops audit keys", () => {
    const updates = { updated_by: 3, asset_name: "A", serial_number: "S", loan_to_profile_id: 9 };

    expect(changedFieldNames(updates)).toEqual(["assetName", "serialNumber", "loanToProfileId"]);
  });

  it("returns the same names for an update already keyed by camelCase", () => {
    const updates = { updatedBy: 3, name: "Laptop", typeKey: "laptop", gridFieldIds: [1] };

    expect(changedFieldNames(updates)).toEqual(["name", "typeKey", "gridFieldIds"]);
  });

  it("drops updated_at and any extra keys the caller names", () => {
    const updates = { updated_at: "now", updated_by: 1, first_name: "A", password: "x" };

    expect(changedFieldNames(updates, ["password"])).toEqual(["firstName"]);
  });

  it("maps options_json to options", () => {
    expect(changedFieldNames({ updated_by: 1, options_json: ["a"] })).toEqual(["options"]);
  });

  it("returns an empty list when only audit keys changed", () => {
    expect(changedFieldNames({ updated_by: 1 })).toEqual([]);
  });
});

describe("suggestFieldName", () => {
  const known = ["locationId", "fullName", "phone", "department", "remark"];

  it("finds the same name written in another style", () => {
    expect(suggestFieldName("full_name", known)).toBe("fullName");
    expect(suggestFieldName("Location_Id", known)).toBe("locationId");
    expect(suggestFieldName("fullname", known)).toBe("fullName");
  });

  it("finds a near miss", () => {
    expect(suggestFieldName("deparment", known)).toBe("department");
    expect(suggestFieldName("phon", known)).toBe("phone");
  });

  it("suggests nothing when no accepted field is close", () => {
    expect(suggestFieldName("department_name", known)).toBeUndefined();
    expect(suggestFieldName("nickname", known)).toBeUndefined();
  });

  it("does not guess for very short names", () => {
    expect(suggestFieldName("fn", known)).toBeUndefined();
    expect(suggestFieldName("id", known)).toBeUndefined();
  });

  it("prefers the closest accepted field", () => {
    expect(suggestFieldName("remarks", ["remark", "remarkText"])).toBe("remark");
  });
});
