import type { Request, RequestHandler } from "express";
import type { Schema } from "joi";
import { config } from "../../config/index.js";
import { BadRequestError } from "../utils/AppError.js";
import { suggestFieldName } from "../utils/fieldNames.js";
import { logger } from "../utils/logger.js";

type RequestPart = "body" | "query";

interface UnknownField {
  field: string;
  suggestion: string | undefined;
}

const SCHEMA_KEYS = new WeakMap<Schema, readonly string[] | null>();

/**
 * The top-level fields a schema accepts, or `null` when it does not describe a
 * closed set of fields (for example `.unknown(true)`), so nothing counts as unknown.
 */
const acceptedFields = (schema: Schema): readonly string[] | null => {
  const cached = SCHEMA_KEYS.get(schema);
  if (cached !== undefined) {
    return cached;
  }

  const description = schema.describe() as {
    keys?: Record<string, unknown>;
    flags?: { unknown?: boolean };
  };
  const keys =
    description.keys && !description.flags?.unknown ? Object.keys(description.keys) : null;

  SCHEMA_KEYS.set(schema, keys);
  return keys;
};

/** Fields the client sent that the schema does not accept, with a suggested correction. */
const findUnknownFields = (schema: Schema, input: unknown): UnknownField[] => {
  const accepted = acceptedFields(schema);
  if (!accepted || !input || typeof input !== "object" || Array.isArray(input)) {
    return [];
  }

  return Object.keys(input)
    .filter((field) => !accepted.includes(field))
    .map((field) => ({ field, suggestion: suggestFieldName(field, accepted) }));
};

const describeUnknownField = ({ field, suggestion }: UnknownField): string =>
  suggestion
    ? `Unknown field "${field}". Did you mean "${suggestion}"?`
    : `Unknown field "${field}".`;

// One warning per route and field is enough to find a client sending something
// the API ignores; logging every request would drown the log.
const LOGGED_LIMIT = 1000;
const loggedUnknownFields = new Set<string>();

/** Clears the already-logged set. Tests only. */
export const resetUnknownFieldLog = (): void => loggedUnknownFields.clear();

const logUnknownFields = (req: Request, part: RequestPart, unknown: UnknownField[]): void => {
  // The route pattern, not the URL, so ids and query strings stay out of the log.
  const route = `${req.baseUrl}${req.route?.path ?? ""}`;
  const fresh = unknown.filter(({ field }) => {
    const key = `${req.method} ${route} ${part}.${field}`;
    if (loggedUnknownFields.has(key) || loggedUnknownFields.size >= LOGGED_LIMIT) {
      return false;
    }
    loggedUnknownFields.add(key);
    return true;
  });

  if (fresh.length) {
    // Field names only. Values can hold personal data and are never logged.
    logger.warn("Request contains fields the API does not accept", {
      method: req.method,
      route,
      part,
      fields: fresh.map(({ field, suggestion }) => (suggestion ? { field, suggestion } : { field })),
      action: config.validation.rejectUnknownFields ? "rejected" : "ignored",
    });
  }
};

const buildValidator =
  (part: RequestPart) =>
  (schema: Schema): RequestHandler =>
  (req, res, next) => {
    const { error, value } = schema.validate(req[part], {
      abortEarly: false,
      stripUnknown: true,
    });

    const unknown = findUnknownFields(schema, req[part]);
    if (unknown.length) {
      logUnknownFields(req, part, unknown);
    }

    const reject = Boolean(error) || (unknown.length > 0 && config.validation.rejectUnknownFields);
    if (reject) {
      const errors = [
        ...(error?.details ?? []).map((detail) => ({
          field: detail.path.join("."),
          message: detail.message,
        })),
        // Explains the usual cause of a confusing error, such as a required field
        // reported missing because it was sent in the wrong case.
        ...unknown.map((entry) => ({ field: entry.field, message: describeUnknownField(entry) })),
      ];

      return next(new BadRequestError("Validation failed", errors));
    }

    req[part] = value;
    next();
  };

export const validate = buildValidator("body");

export const validateQuery = buildValidator("query");
