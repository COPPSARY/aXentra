import { AuthUser } from '../../../../core/auth/auth.models';
import { HttpErrorResponse } from '@angular/common/http';
import { AppFileRecord } from '../../../files/services/files-api.service';
import {
  AssetProduct,
  AssetSpecValue,
  AssetTypeField,
} from '../../models/asset-view.models';
import { stripLoanProfileRemark } from '../../utils/loan-profile.utils';
import {
  SelectOption,
} from '../../../../shared/components/app-select/app-select.component';

/** State-free helpers for `CreateAssetComponent`. */

export const BARCODE_MAX_LENGTH = 64;

export const DIRECTORY_PROFILE_VALUE_PREFIX = 'profile:';

export const LOCAL_PROFILE_VALUE_PREFIX = 'local-profile:';

export const LINKED_FILE_ACCEPTED_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg']);

export const LINKED_FILE_ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export function specSelectOptions(field: AssetTypeField): SelectOption[] {
  return [
    { label: 'Select value', value: '' },
    ...(field.options || []).map((option) => ({
      label: option,
      value: option,
    })),
  ];
}

export function fileRecordLabel(file: AppFileRecord | null): string {
  return file ? resolveFileRecordLabel(file) : '';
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

export function withoutLoanProfileRemark(value: string): string {
  return stripLoanProfileRemark(value);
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

export function getProductOptionLabel(product: AssetProduct): string {
  return product.manufacturer
    ? `${product.productName} - ${product.manufacturer}`
    : product.productName;
}

export function normalizeBarcodeInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-+/g, '-')
    .slice(0, BARCODE_MAX_LENGTH);
}

export function isValidBarcodeValue(value: string): boolean {
  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(value);
}

export function toNullableString(value: string): string | null {
  const normalizedValue = value.trim();
  return normalizedValue || null;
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
  return /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(value.trim());
}

export function normalizeMacAddressInput(value: string): string {
  const hexadecimal = value
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 12)
    .toUpperCase();

  return hexadecimal.match(/.{1,2}/g)?.join(':') ?? '';
}

export function isSupportedLinkedFile(file: File): boolean {
  const extension = extractFileExtension(file.name);
  const normalizedMimeType = file.type.trim().toLowerCase();

  if (extension && LINKED_FILE_ACCEPTED_EXTENSIONS.has(extension)) {
    return true;
  }

  return LINKED_FILE_ACCEPTED_MIME_TYPES.has(normalizedMimeType);
}

export function isSupportedAssetImage(file: File): boolean {
  const extension = extractFileExtension(file.name);
  const normalizedMimeType = file.type.trim().toLowerCase();

  return (
    normalizedMimeType.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension)
  );
}

export function extractFileExtension(fileName: string): string {
  const normalizedName = fileName.trim().toLowerCase();
  const lastDotIndex = normalizedName.lastIndexOf('.');
  if (lastDotIndex <= 0 || lastDotIndex === normalizedName.length - 1) {
    return '';
  }

  return normalizedName.slice(lastDotIndex + 1);
}

export function resolveFileRecordLabel(file: AppFileRecord): string {
  return (
    file.fileLabel?.trim() ||
    file.fileName?.trim() ||
    `File #${file.fileId}`
  );
}

export function isConflictError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409;
}

export function getLoadErrorMessage(
  error: unknown,
  target: 'asset details' | 'asset type details',
): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error?.message === 'string' && error.error.message) {
      return error.error.message;
    }

    if (error.status === 404) {
      return target === 'asset details'
        ? 'Asset not found or inaccessible.'
        : 'Asset type not found or inaccessible.';
    }

    if (error.status === 403) {
      return 'You do not have permission to access this asset.';
    }
  }

  return `Unable to load ${target}.`;
}

export function getProductSaveErrorMessage(error: unknown): string {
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

    if (typeof error.error?.message === 'string' && error.error.message) {
      return error.error.message;
    }
  }

  return 'Unable to add product.';
}

export function getAssetTypeSaveErrorMessage(error: unknown): string {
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

    if (typeof error.error?.message === 'string' && error.error.message) {
      return error.error.message;
    }
  }

  return 'Unable to add asset type.';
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

    if (typeof error.error?.message === 'string' && error.error.message) {
      return error.error.message;
    }
  }

  return 'Unable to save specification field.';
}

export function isDuplicateBarcodeError(error: HttpErrorResponse): boolean {
  const message =
    typeof error.error?.message === 'string' ? error.error.message : '';

  return (
    /asset_barcode_key|barcode/i.test(message) &&
    /duplicate key|unique constraint/i.test(message)
  );
}

export function toDirectoryProfileValue(profileId: number): string {
  return `${DIRECTORY_PROFILE_VALUE_PREFIX}${profileId}`;
}

export function toLocalProfileValue(profileId: number): string {
  return `${LOCAL_PROFILE_VALUE_PREFIX}${profileId}`;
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
