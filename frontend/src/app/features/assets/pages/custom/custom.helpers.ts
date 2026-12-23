import { environment } from '../../../../../environments/environment';
import {
  AssetCategoryIcon,
  AssetTypeField,
  AssetTypeSummaryResponse,
} from '../../models/asset-view.models';
import { HttpErrorResponse } from '@angular/common/http';
import { getAssetTypeBarcodePrefix } from '../../utils/barcode-prefix.utils';

/** State-free helpers for `CustomComponent`. */

export const ASSET_STATUSES = [
  'In Storage',
  'Loaned',
  'In Repair',
  'Damaged',
  'Lost',
  'Disposed',
] as const;

export const CATEGORY_ICON_BY_NAME: Record<string, AssetCategoryIcon> = {
  router: 'router',
  switch: 'switch',
  'access point': 'accessPoint',
  laptop: 'laptop',
  desktop: 'desktop',
  firewall: 'firewall',
  monitor: 'monitor',
  'network device': 'networkDevice',
  projector: 'projector',
  printer: 'printer',
  server: 'server',
  ups: 'ups',
  workstation: 'workstation',
  workstations: 'workstation',
  'adobe cc': 'creativeCloud',
  'adobe creative cloud': 'creativeCloud',
  'microsoft 365': 'microsoft',
  figma: 'figma',
  zoom: 'video',
  'windows server': 'windows',
  antivirus: 'shield',
  autocad: 'cad',
  github: 'github',
};

/** "Windows, macOS, Linux +1" for select fields. */
export function optionsPreview(field: AssetTypeField): string {
  const options = field.options ?? [];
  const shown = options.slice(0, 3).join(', ');
  return options.length > 3 ? `${shown} +${options.length - 3}` : shown;
}

export function assetTypeAssetsLabel(totalItems: number): string {
  return `${totalItems} asset${totalItems === 1 ? '' : 's'}`;
}

export function statusCount(
  assetType: AssetTypeSummaryResponse | null,
  status: (typeof ASSET_STATUSES)[number],
): number {
  return assetType?.statusCounts[status] ?? 0;
}

export function hasOptions(field: AssetTypeField): boolean {
  return Array.isArray(field.options) && field.options.length > 0;
}

export function assetTypeBarcodePrefix(assetTypeId: number): string {
  return getAssetTypeBarcodePrefix(assetTypeId);
}

export function assetTypeInitials(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/[^a-z0-9]/gi, ''))
    .filter(Boolean);

  if (tokens.length === 0) {
    return '?';
  }

  if (tokens.length === 1) {
    return tokens[0].slice(0, 2).toUpperCase();
  }

  return `${tokens[0][0] ?? ''}${tokens[1][0] ?? ''}`.toUpperCase();
}

export function assetTypeBuiltInIcon(name: string): AssetCategoryIcon | null {
  return CATEGORY_ICON_BY_NAME[name.trim().toLowerCase()] ?? null;
}

export function getErrorMessage(error: unknown, fallbackMessage: string): string {
  if (error instanceof HttpErrorResponse) {
    const validationErrors = Array.isArray(error.error?.errors)
      ? error.error.errors
          .map((item: { message?: unknown }) =>
            typeof item.message === 'string' ? item.message : '',
          )
          .filter(Boolean)
      : [];

    if (validationErrors.length > 0) {
      return validationErrors.join(' ');
    }

    if (
      typeof error.error?.message === 'string' &&
      error.error.message.trim().length > 0
    ) {
      return error.error.message.trim();
    }
  }

  return fallbackMessage;
}

export function resolveAssetTypeImageUrl(
  summary: AssetTypeSummaryResponse,
): string | null {
  const assetType = summary.assetType;
  const directCandidates = [
    assetType.iconUrl,
    assetType.imageUrl,
    assetType.fileUrl,
  ];

  for (const candidate of directCandidates) {
    const normalized = normalizeImageUrl(candidate);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

export function normalizeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  const apiOrigin = new URL(environment.apiUrl).origin;
  const normalizedRelativePath = normalized.replace(/^\/+/, '');

  if (normalized.startsWith('/')) {
    return `${apiOrigin}${normalized}`;
  }

  if (normalizedRelativePath.startsWith('api/')) {
    return `${apiOrigin}/${normalizedRelativePath}`;
  }

  return `${environment.apiUrl}/${normalizedRelativePath}`;
}

export function toFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[^a-z]+/, '');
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
