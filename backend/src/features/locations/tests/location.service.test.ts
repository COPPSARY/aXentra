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

vi.mock("../repositories/locationRepository.js", () => ({
  LocationRepository: {
    listPaginated: vi.fn(),
    findById: vi.fn(),
    deleteById: vi.fn(),
  },
}));

import { LocationService } from "../services/locationService.js";
import { LocationRepository } from "../repositories/locationRepository.js";
import { ActivityLogService } from "../../activityLog/services/activityLogService.js";
import type { Actor } from "../../../shared/types/auth.js";
import { stub } from "../../../shared/tests/helpers/stub.js";

describe("LocationService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("listLocations should return an empty page for admin without assigned locations", async () => {
    const actor = { userId: 2, role: "admin", allowedLocationIds: [] } satisfies Actor;
    stub(LocationRepository.listPaginated).mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    const result = await LocationService.listLocations(actor, { page: 1, limit: 10 });

    expect(LocationRepository.listPaginated).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      locationScope: [],
    });
    expect(result.locations).toEqual([]);
    expect(result.totalItems).toBe(0);
  });

  it("deleteLocation should reject a location name that does not match", async () => {
    const actor = { userId: 1, role: "super_admin" } satisfies Actor;
    stub(LocationRepository.findById).mockResolvedValue({
      locationId: 2,
      name: "HQ",
    });

    await expect(LocationService.deleteLocation(2, "hq", actor)).rejects.toThrow(
      "Location name does not match"
    );

    expect(LocationRepository.deleteById).not.toHaveBeenCalled();
  });

  it("deleteLocation should delete when the location name matches exactly", async () => {
    const actor = { userId: 1, role: "super_admin" } satisfies Actor;
    const deleted = { locationId: 2, name: "HQ" };
    stub(LocationRepository.findById).mockResolvedValue({
      locationId: 2,
      name: "HQ",
    });
    stub(LocationRepository.deleteById).mockResolvedValue(deleted);

    await expect(LocationService.deleteLocation(2, "HQ", actor)).resolves.toEqual(deleted);
    expect(LocationRepository.deleteById).toHaveBeenCalledWith(2, null);
  });

  it("deleteLocation should record a deleted activity entry", async () => {
    const actor = { userId: 1, role: "super_admin" } satisfies Actor;
    stub(LocationRepository.findById).mockResolvedValue({ locationId: 2, name: "HQ" });
    stub(LocationRepository.deleteById).mockResolvedValue({ locationId: 2, name: "HQ" });

    await LocationService.deleteLocation(2, "HQ", actor);

    expect(ActivityLogService.record).toHaveBeenCalledWith({
      entityType: "location",
      entityId: 2,
      entityLabel: "HQ",
      action: "deleted",
      locationId: 2,
      locationName: "HQ",
      actor,
    });
  });

  it("deleteLocation should not record activity when the name check fails", async () => {
    const actor = { userId: 1, role: "super_admin" } satisfies Actor;
    stub(LocationRepository.findById).mockResolvedValue({ locationId: 2, name: "HQ" });

    await expect(LocationService.deleteLocation(2, "hq", actor)).rejects.toThrow();

    expect(ActivityLogService.record).not.toHaveBeenCalled();
  });
});
