import Joi from "joi";
import type { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../../../src/config/index.js";
import {
  resetUnknownFieldLog,
  validate,
  validateQuery,
} from "../../../src/middleware/validate.js";
import { AppError } from "../../../src/utils/AppError.js";
import { logger } from "../../../src/utils/logger.js";
import { partial } from "../../helpers/stub.js";

const profileSchema = Joi.object({
  locationId: Joi.number().integer().positive().required().messages({
    "any.required": "Location id is required",
  }),
  fullName: Joi.string().required().messages({ "any.required": "Full name is required" }),
  department: Joi.string().allow("", null),
});

const updateSchema = Joi.object({
  version: Joi.number().required(),
  fullName: Joi.string(),
}).min(2);

const makeRequest = (part: "body" | "query", input: unknown, route = "/") =>
  partial<Request>({
    method: "POST",
    baseUrl: "/api/profiles",
    route: { path: route },
    [part]: input,
  } as Partial<Request>);

/** Runs the middleware and returns what it passed to next(). */
const run = (handler: ReturnType<typeof validate>, req: Request) => {
  const next = vi.fn();
  handler(req, {} as Response, next);
  return { next, error: next.mock.calls[0]?.[0] as AppError | undefined };
};

describe("validate middleware unknown fields", () => {
  const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);

  beforeEach(() => {
    warn.mockClear();
    resetUnknownFieldLog();
    config.validation.rejectUnknownFields = false;
  });

  afterEach(() => {
    config.validation.rejectUnknownFields = false;
  });

  it("still ignores an unknown field, and logs it with a suggestion", () => {
    const req = makeRequest("body", { locationId: 1, fullName: "Jane", deparment: "IT" });

    const { next, error } = run(validate(profileSchema), req);

    expect(error).toBeUndefined();
    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ locationId: 1, fullName: "Jane" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "Request contains fields the API does not accept",
      expect.objectContaining({
        method: "POST",
        route: "/api/profiles/",
        part: "body",
        fields: [{ field: "deparment", suggestion: "department" }],
        action: "ignored",
      })
    );
  });

  it("never logs the values that were sent", () => {
    const req = makeRequest("body", { locationId: 1, fullName: "Jane", secret_note: "PERSONAL-DATA" });

    run(validate(profileSchema), req);

    expect(JSON.stringify(warn.mock.calls)).not.toContain("PERSONAL-DATA");
  });

  it("logs a given route and field once, not on every request", () => {
    const send = () =>
      run(validate(profileSchema), makeRequest("body", { locationId: 1, fullName: "J", nick: "x" }));

    send();
    send();
    send();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("logs the same field again on a different route", () => {
    const body = { locationId: 1, fullName: "J", nick: "x" };

    run(validate(profileSchema), makeRequest("body", body, "/"));
    run(validate(profileSchema), makeRequest("body", body, "/:profileId"));

    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("explains a required field that was sent in the wrong case", () => {
    const req = makeRequest("body", { location_id: 1, full_name: "Jane" });

    const { error } = run(validate(profileSchema), req);

    expect(error?.statusCode).toBe(400);
    expect(error?.errors).toEqual(
      expect.arrayContaining([
        { field: "locationId", message: "Location id is required" },
        { field: "location_id", message: 'Unknown field "location_id". Did you mean "locationId"?' },
        { field: "full_name", message: 'Unknown field "full_name". Did you mean "fullName"?' },
      ])
    );
  });

  it("names the cause when the only field sent was in the wrong case", () => {
    const req = makeRequest("body", { version: 1, full_name: "New name" });

    const { error } = run(validate(updateSchema), req);

    expect(error?.statusCode).toBe(400);
    expect(JSON.stringify(error?.errors)).toContain('Did you mean \\"fullName\\"?');
  });

  it("adds no hint when nothing is close", () => {
    const req = makeRequest("body", { version: 1, nickname: "x" });

    const { error } = run(validate(updateSchema), req);

    expect(error?.errors).toEqual(
      expect.arrayContaining([{ field: "nickname", message: 'Unknown field "nickname".' }])
    );
  });

  it("does not flag fields of a schema that allows unknown keys", () => {
    const open = Joi.object({ page: Joi.number() }).unknown(true);

    const { error } = run(validateQuery(open), makeRequest("query", { page: 1, anything: "x" }));

    expect(error).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not warn when every field is known", () => {
    run(validate(profileSchema), makeRequest("body", { locationId: 1, fullName: "Jane" }));

    expect(warn).not.toHaveBeenCalled();
  });

  it("checks query strings the same way", () => {
    const schema = Joi.object({ q: Joi.string().required(), locationId: Joi.number() });
    const req = makeRequest("query", { q: "abc", location_id: 4 });

    const { error } = run(validateQuery(schema), req);

    expect(error).toBeUndefined();
    expect(req.query).toEqual({ q: "abc" });
    expect(warn).toHaveBeenCalledWith(
      "Request contains fields the API does not accept",
      expect.objectContaining({ part: "query", fields: [{ field: "location_id", suggestion: "locationId" }] })
    );
  });

  describe("when REJECT_UNKNOWN_FIELDS is on", () => {
    beforeEach(() => {
      config.validation.rejectUnknownFields = true;
    });

    it("rejects an otherwise valid request that has an unknown field", () => {
      const req = makeRequest("body", { locationId: 1, fullName: "Jane", deparment: "IT" });

      const { next, error } = run(validate(profileSchema), req);

      expect(error?.statusCode).toBe(400);
      expect(error?.errors).toEqual([
        { field: "deparment", message: 'Unknown field "deparment". Did you mean "department"?' },
      ]);
      expect(next).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ action: "rejected" })
      );
    });

    it("still accepts a request with no unknown fields", () => {
      const { error } = run(
        validate(profileSchema),
        makeRequest("body", { locationId: 1, fullName: "Jane", department: "IT" })
      );

      expect(error).toBeUndefined();
    });
  });
});
