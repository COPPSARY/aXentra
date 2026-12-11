/**
 * Helpers for the two naming styles in this codebase.
 *
 * Database columns are `snake_case`. Everything a client sees or sends (JSON
 * properties, query parameters) is `camelCase`. These helpers convert between
 * them in one place, so the rule is not re-implemented at each call site.
 */

/** Columns whose API name is not the plain camelCase of the column name. */
const COLUMN_ALIASES: Readonly<Record<string, string>> = {
  options_json: "options",
};

/** `first_name` becomes `firstName`. A name that is already camelCase is unchanged. */
export const toCamelCase = (name: string): string =>
  name.replace(/[_-]+([a-zA-Z0-9])/g, (_match, char: string) => char.toUpperCase());

/** The API name of a database column, for example `loan_to_profile_id` to `loanToProfileId`. */
export const toFieldName = (column: string): string =>
  COLUMN_ALIASES[column] ?? toCamelCase(column);

/** Keys that record who or when, not what changed, so they never count as a change. */
const AUDIT_KEYS: readonly string[] = ["updated_by", "updatedBy", "updated_at", "updatedAt"];

/**
 * The names of the fields an update touches, as the API names them.
 *
 * Services build update objects keyed by column name (and asset types keyed by
 * camelCase), so listing `Object.keys(updates)` directly produced a mix of
 * both styles in the activity log. This always returns camelCase.
 */
export const changedFieldNames = (updates: object, ignore: readonly string[] = []): string[] =>
  Object.keys(updates)
    .filter((key) => !AUDIT_KEYS.includes(key) && !ignore.includes(key))
    .map(toFieldName);

/** Lowercase with separators removed, so `Full_Name`, `full-name` and `fullname` compare equal. */
const normalize = (name: string): string => name.replace(/[_\-\s]/g, "").toLowerCase();

/** Number of single-character edits needed to turn `a` into `b`. */
const editDistance = (a: string, b: string): number => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + cost
      );
    }
    previous = current;
  }

  return previous[b.length] as number;
};

/**
 * The accepted field a client most likely meant, or `undefined` when nothing is close.
 *
 * Matches the same name in another style (`full_name` for `fullName`) and
 * near misses (`deparment` for `department`). Short names only match on a
 * single edit, so unrelated words are not suggested.
 */
export const suggestFieldName = (
  unknownName: string,
  knownNames: readonly string[]
): string | undefined => {
  const target = normalize(unknownName);

  const sameName = knownNames.find((known) => normalize(known) === target);
  if (sameName) {
    return sameName;
  }

  if (target.length < 4) {
    return undefined;
  }

  const maxDistance = target.length <= 5 ? 1 : 2;
  let best: { name: string; distance: number } | undefined;

  for (const known of knownNames) {
    const distance = editDistance(target, normalize(known));
    if (distance <= maxDistance && (!best || distance < best.distance)) {
      best = { name: known, distance };
    }
  }

  return best?.name;
};
