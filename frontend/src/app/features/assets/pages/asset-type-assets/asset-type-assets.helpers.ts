import {
  AssetRecord,
  AssetSpecValue,
  AssetStatus,
  AssetTypeAssetsResponse,
  AssetTypeField,
  AssetViewMode,
} from '../../models/asset-view.models';
import { AuthUser } from '../../../../core/auth/auth.models';
import { AssetLabelItem } from '../../models/asset-label.models';
import { HttpErrorResponse } from '@angular/common/http';
import {
  buildGeneratedBarcode,
  getAssetTypeBarcodePrefix,
} from '../../utils/barcode-prefix.utils';
import {
  SelectOption,
} from '../../../../shared/components/app-select/app-select.component';

/** State-free helpers for `AssetTypeAssetsComponent`. */

export const ASSET_STATUSES: AssetStatus[] = [
  'In Storage',
  'Loaned',
  'In Repair',
  'Damaged',
  'Lost',
  'Disposed',
];

export const OPTIMISTIC_LOCK_MESSAGE =
  'This record was updated by someone else. Please refresh and try again.';

export type AssetTableColumnKey =
  | 'name'
  | 'serialNumber'
  | 'status'
  | 'warrantyExpiry'
  | 'createdBy';

export type AssetTableVisibilityMap = Record<AssetTableColumnKey, boolean>;

export type AssetTablePreferences = {
  wrapColumns: boolean;
  visibleColumns: AssetTableVisibilityMap;
};

export function statusTone(status: AssetStatus): string {
  switch (status) {
    case 'Loaned':
      return 'status-loaned';
    case 'In Repair':
      return 'status-repair';
    case 'Damaged':
    case 'Lost':
      return 'status-danger';
    case 'Disposed':
      return 'status-muted';
    case 'In Storage':
    default:
      return 'status-storage';
  }
}

export function displayIdentifier(asset: AssetRecord): string {
  return asset.barcode || `AST-${asset.assetId}`;
}

export function displayUserOption(user: AuthUser): string {
  return resolveUserDisplayName(user);
}

export function loanFromUserOptionValue(user: AuthUser): number | null {
  return resolveNumericUserId(user);
}

export function toUserOptionValue(user: AuthUser): number | null {
  return resolveNumericUserId(user);
}

export function displayWarrantyExpiry(asset: AssetRecord): string {
  if (!asset.warrantyExpiryDate) {
    return '-';
  }

  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(asset.warrantyExpiryDate));
}

export function specSelectOptions(field: AssetTypeField): SelectOption[] {
  return [
    { label: 'Select value', value: '' },
    ...(field.options || []).map((option) => ({
      label: option,
      value: option,
    })),
  ];
}

export function normalizeSpecFieldOptionValues(options: string[]): string[] {
  const nonEmptyOptions = options.filter((option) => option.trim().length > 0);
  return [...nonEmptyOptions, ''];
}

export function toFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[^a-z]+/, '');
}

export function createDefaultTablePreferences(): AssetTablePreferences {
  return {
    wrapColumns: false,
    visibleColumns: {
      name: true,
      serialNumber: true,
      status: true,
      warrantyExpiry: true,
      createdBy: true,
    },
  };
}

export function cloneTablePreferences(
  preferences: AssetTablePreferences,
): AssetTablePreferences {
  return {
    wrapColumns: preferences.wrapColumns,
    visibleColumns: { ...preferences.visibleColumns },
  };
}

export function isAssetViewMode(value: string | null): value is AssetViewMode {
  return value === 'list' || value === 'grid';
}

export function getAllAssetCount(response: AssetTypeAssetsResponse): number {
  const statusTotal = ASSET_STATUSES.reduce(
    (total, status) => total + (response.statusCounts[status] ?? 0),
    0,
  );

  if (statusTotal > 0) {
    return statusTotal;
  }

  if (
    typeof response.filteredItems === 'number' &&
    Number.isFinite(response.filteredItems) &&
    response.filteredItems >= 0
  ) {
    return response.filteredItems;
  }

  return Math.max(response.totalItems ?? 0, 0);
}

export function getSpecInputValue(
  field: AssetTypeField,
  spec: AssetSpecValue | undefined,
): string | number | boolean | null {
  if (!spec) {
    return field.fieldType === 'boolean' ? false : '';
  }

  switch (field.fieldType) {
    case 'number':
      return spec.valueNumber ?? '';
    case 'date':
      return (
        normalizeDateInput(spec.valueDate ?? '') ?? spec.valueDate ?? ''
      );
    case 'boolean':
      return spec.valueBoolean ?? false;
    case 'select':
    case 'text':
    default:
      return spec.valueText ?? '';
  }
}

export function toNullableString(value: string): string | null {
  const normalizedValue = value.trim();
  return normalizedValue || null;
}

export function toTrimmedString(
  value: string | number | boolean | null | undefined,
): string {
  return `${value ?? ''}`.trim();
}

export function generateBarcodeValue(assetTypeId: number): string {
  return buildGeneratedBarcode(
    getAssetTypeBarcodePrefix(assetTypeId),
    assetTypeId,
  );
}

export function normalizeDateInput(value: string): string | null {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return null;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmedValue);
  if (isoMatch) {
    const normalizedDate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    return isRealIsoDate(normalizedDate) ? normalizedDate : null;
  }

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmedValue);
  if (slashMatch) {
    const month = slashMatch[1].padStart(2, '0');
    const day = slashMatch[2].padStart(2, '0');
    const normalizedDate = `${slashMatch[3]}-${month}-${day}`;
    return isRealIsoDate(normalizedDate) ? normalizedDate : null;
  }

  return null;
}

export function isRealIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidMacAddress(value: string): boolean {
  return /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(value.trim());
}

export function getSaveErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 409) {
      return OPTIMISTIC_LOCK_MESSAGE;
    }

    const validationErrors = Array.isArray(error.error?.errors)
      ? error.error.errors
          .map((item: { message?: unknown }) =>
            typeof item.message === 'string' ? item.message : '',
          )
          .filter(Boolean)
      : [];

    if (validationErrors.length) {
      return validationErrors.join(' ');
    }

    const apiMessage =
      typeof error.error?.message === 'string' ? error.error.message : '';

    if (apiMessage) {
      return apiMessage;
    }

    if (error.status === 403) {
      return 'You do not have permission to update assets.';
    }
  }

  return 'Unable to save asset changes.';
}

export function isConflictError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409;
}

export function getFieldBuilderErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const validationErrors = Array.isArray(error.error?.errors)
      ? error.error.errors
          .map((item: { message?: unknown }) =>
            typeof item.message === 'string' ? item.message : '',
          )
          .filter(Boolean)
      : [];

    if (validationErrors.length) {
      return validationErrors.join(' ');
    }

    const apiMessage =
      typeof error.error?.message === 'string' ? error.error.message : '';

    if (apiMessage) {
      return apiMessage;
    }

    if (error.status === 403) {
      return 'You do not have permission to create specification fields.';
    }
  }

  return 'Unable to add specification field.';
}

export function getDeleteErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const apiMessage =
      typeof error.error?.message === 'string' ? error.error.message : '';

    if (apiMessage) {
      return apiMessage;
    }

    if (error.status === 403) {
      return 'You do not have permission to delete this item.';
    }
  }

  return 'Unable to delete this item.';
}

export function isDuplicateBarcodeError(error: HttpErrorResponse): boolean {
  const message =
    typeof error.error?.message === 'string' ? error.error.message : '';

  return (
    /asset_barcode_key|barcode/i.test(message) &&
    /duplicate key|unique constraint/i.test(message)
  );
}

export function resolveNumericUserId(
  user: AuthUser | null | undefined,
): number | null {
  if (!user) {
    return null;
  }

  const directUserId = toPositiveInteger(
    (user as { userId?: unknown }).userId,
  );
  if (directUserId) {
    return directUserId;
  }

  return toPositiveInteger((user as { id?: unknown }).id);
}

export function resolveUserDisplayName(user: AuthUser): string {
  const fullName = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();

  return user.fullName || user.name || fullName || user.username;
}

export function toAssetLabelItem(asset: AssetRecord): AssetLabelItem {
  return {
    assetId: asset.assetId,
    assetName: asset.assetName,
    barcode: asset.barcode?.trim().toUpperCase() || '',
  };
}

export function createUserNameByIdMap(users: AuthUser[]): Map<number, string> {
  const userNameMap = new Map<number, string>();

  for (const user of users) {
    const userId = resolveNumericUserId(user);
    if (!userId) {
      continue;
    }

    userNameMap.set(userId, resolveUserDisplayName(user));
  }

  return userNameMap;
}

export function readAssetUserName(asset: AssetRecord, keys: string[]): string | null {
  const unknownAsset = asset as unknown as Record<string, unknown>;

  for (const key of keys) {
    const value = unknownAsset[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

export function toPositiveInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  if (typeof value === 'string') {
    const trimmedValue = value.trim();
    if (!trimmedValue) {
      return null;
    }

    const numericValue = Number(trimmedValue);
    return Number.isInteger(numericValue) && numericValue > 0
      ? numericValue
      : null;
  }

  return null;
}
