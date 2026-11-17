/**
 * Turns an API field name into lowercase words for display, for example in an
 * activity history line such as "Changed: asset name, serial number".
 *
 * Handles both styles the activity log has contained:
 * - `assetName` (camelCase, what the API sends now)
 * - `asset_name` (snake_case, stored by older log entries)
 *
 * Only for field names. Text a person typed (a custom field label, say) must
 * not go through this, because `iPhone` would become `i phone`.
 */
export function fieldNameToWords(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
