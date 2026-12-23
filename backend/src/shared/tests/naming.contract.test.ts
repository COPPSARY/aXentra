import fs from "node:fs";
import path from "node:path";
import SwaggerParser from "@apidevtools/swagger-parser";
import Joi from "joi";
import { describe, expect, it } from "vitest";
import {
  ASSET_LOAN_ITEM_STATUS_VALUES,
  ASSET_LOAN_STATUS_VALUES,
  ASSET_STATUS_VALUES,
  SOFTWARE_LICENSE_STATUS_VALUES,
} from "../utils/constants.js";

/**
 * Naming contract.
 *
 * Database columns and model row interfaces are snake_case. Everything a
 * client sees or sends is camelCase: JSON properties, request fields, query
 * and path parameters. A mix of the two once leaked into the activity log, so
 * these tests fail if a name is in the wrong style.
 *
 * Enum VALUES (for example `entityType: "asset_loan"` or `role: "super_admin"`)
 * are identifiers, not property names, and are not checked.
 */

const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;
const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

const root = path.resolve(__dirname, "../..");
const read = (relative: string) => fs.readFileSync(path.join(root, relative), "utf8");
/** Every `.ts` file in one layer folder of every feature, as paths relative to `src/`. */
const sourceFiles = (layer: string) =>
  fs
    .readdirSync(path.join(root, "features"))
    .map((feature) => path.join("features", feature, layer))
    .filter((dir) => fs.existsSync(path.join(root, dir)))
    .flatMap((dir) =>
      fs
        .readdirSync(path.join(root, dir))
        .filter((file) => file.endsWith(".ts"))
        .map((file) => path.join(dir, file))
    );

/**
 * Responses such as `statusCounts` are objects keyed by a status value
 * ("In Storage", "Overdue"). The key is the value, so it is not a property name.
 */
const KEYED_BY_STATUS_VALUE: ReadonlySet<string> = new Set<string>([
  ...ASSET_STATUS_VALUES,
  ...SOFTWARE_LICENSE_STATUS_VALUES,
  ...ASSET_LOAN_STATUS_VALUES,
  ...ASSET_LOAN_ITEM_STATUS_VALUES,
]);

/** Documented query parameters that are a pattern, not a fixed name: `field.cpu=intel`. */
const DYNAMIC_PARAMETERS: ReadonlySet<string> = new Set(["field.<fieldKey>"]);

/** Names that break the rule. Empty when the contract holds. */
const violations = (
  names: Iterable<string>,
  rule: RegExp,
  allowed: ReadonlySet<string> = new Set()
): string[] => [...new Set(names)].filter((name) => !allowed.has(name) && !rule.test(name)).sort();

describe("naming contract: checker", () => {
  // Guards the guard: a test that cannot fail proves nothing.
  it("flags snake_case as a camelCase violation, and camelCase as a snake_case one", () => {
    expect(violations(["firstName", "first_name", "ID"], CAMEL_CASE)).toEqual(["ID", "first_name"]);
    expect(violations(["first_name"], CAMEL_CASE, new Set(["first_name"]))).toEqual([]);
    expect(violations(["first_name", "firstName", "options_json"], SNAKE_CASE)).toEqual(["firstName"]);
  });
});

describe("naming contract: OpenAPI spec", () => {
  const collect = async () => {
    const spec = await SwaggerParser.bundle(path.join(root, "docs/swagger/openapi.yaml"));
    const properties = new Set<string>();
    const parameters = new Set<string>();

    const visit = (node: unknown, key = ""): void => {
      if (Array.isArray(node)) {
        node.forEach((item) => visit(item));
        return;
      }
      if (!node || typeof node !== "object") {
        return;
      }

      const record = node as Record<string, unknown>;
      // Example payloads are data, not schema: skip them.
      if (key === "example" || key === "examples") {
        return;
      }
      if (record.properties && typeof record.properties === "object") {
        Object.keys(record.properties).forEach((name) => properties.add(name));
      }
      if (Array.isArray(record.parameters)) {
        for (const parameter of record.parameters as Array<Record<string, unknown>>) {
          if (typeof parameter?.name === "string" && ["query", "path"].includes(String(parameter.in))) {
            parameters.add(parameter.name);
          }
        }
      }
      Object.entries(record).forEach(([childKey, child]) => visit(child, childKey));
    };

    visit(spec);
    return { properties, parameters };
  };

  it("describes every response and request property in camelCase", async () => {
    const { properties } = await collect();

    expect(properties.size).toBeGreaterThan(50);
    expect(violations(properties, CAMEL_CASE, KEYED_BY_STATUS_VALUE)).toEqual([]);
  });

  it("names every query and path parameter in camelCase", async () => {
    const { parameters } = await collect();

    expect(parameters.size).toBeGreaterThan(5);
    expect(violations(parameters, CAMEL_CASE, DYNAMIC_PARAMETERS)).toEqual([]);
  });
});

describe("naming contract: request validators", () => {
  /** Every field name a schema accepts, at any depth. */
  const fieldNames = (description: unknown, found = new Set<string>()): Set<string> => {
    if (Array.isArray(description)) {
      description.forEach((item) => fieldNames(item, found));
    } else if (description && typeof description === "object") {
      const record = description as Record<string, unknown>;
      if (record.keys && typeof record.keys === "object") {
        Object.keys(record.keys).forEach((name) => found.add(name));
      }
      Object.values(record).forEach((value) => fieldNames(value, found));
    }
    return found;
  };

  it("accepts only camelCase field names", async () => {
    const names = new Set<string>();
    let schemaCount = 0;

    for (const file of sourceFiles("validators")) {
      const loaded = (await import(`../../${file}`)) as Record<string, unknown>;
      for (const value of Object.values(loaded)) {
        if (Joi.isSchema(value)) {
          schemaCount += 1;
          fieldNames(value.describe(), names);
        }
      }
    }

    expect(schemaCount).toBeGreaterThan(20);
    expect(violations(names, CAMEL_CASE)).toEqual([]);
  });
});

describe("naming contract: models", () => {
  /** Property names declared inside every `export interface <Name><suffix> { ... }`. */
  const interfaceFields = (suffix: "Row" | "Props") => {
    const fields: Array<{ owner: string; name: string }> = [];

    for (const file of sourceFiles("models")) {
      const source = read(file);
      const pattern = new RegExp(`export interface (\\w+${suffix}) \\{([\\s\\S]*?)\\n\\}`, "g");
      for (const match of source.matchAll(pattern)) {
        for (const line of (match[2] as string).split("\n")) {
          const field = line.match(/^\s+(\w+)\??:/);
          if (field) {
            fields.push({ owner: match[1] as string, name: field[1] as string });
          }
        }
      }
    }

    return fields;
  };

  it("declares database rows in snake_case", () => {
    const fields = interfaceFields("Row");

    expect(fields.length).toBeGreaterThan(150);
    expect(violations(fields.map((field) => field.name), SNAKE_CASE)).toEqual([]);
  });

  it("declares model inputs in camelCase", () => {
    const fields = interfaceFields("Props");

    expect(fields.length).toBeGreaterThan(150);
    expect(violations(fields.map((field) => field.name), CAMEL_CASE)).toEqual([]);
  });

  it("maps every column to the camelCase of its own name, except the listed exceptions", () => {
    // Where a column is deliberately exposed under a different name.
    const exceptions: Record<string, string> = { options_json: "options" };
    const toCamel = (column: string) =>
      column.replace(/_([a-z0-9])/g, (_match, char: string) => char.toUpperCase());

    const mismatches: string[] = [];
    let mappings = 0;

    for (const file of sourceFiles("models")) {
      const source = read(file);
      const fromRow = source.match(/static fromRow\([^)]*\): \w+ \| null \{([\s\S]*?)\n  \}\n/);
      for (const [, property, column] of (fromRow?.[1] ?? "").matchAll(/^\s+(\w+): row\.(\w+)/gm)) {
        mappings += 1;
        const expected = exceptions[column as string] ?? toCamel(column as string);
        if (property !== expected) {
          mismatches.push(`${file}: ${column} -> ${property} (expected ${expected})`);
        }
      }
    }

    expect(mappings).toBeGreaterThan(150);
    expect(mismatches).toEqual([]);
  });
});
