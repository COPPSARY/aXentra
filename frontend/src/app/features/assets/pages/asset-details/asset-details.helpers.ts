import JsBarcode from 'jsbarcode';
import {
  ActivityLogItem,
  AssetAlbumItem,
  AssetRecord,
  AssetStatus,
} from '../../models/asset-view.models';
import { fieldNameToWords } from '../../../../shared/utils/field-name';
import {
  AssetLoanItemStatus,
  AssetLoanRecord,
  AssetLoanStatus,
} from '../../models/asset-loan.models';
import {
  getAssetLoanItemStatusLabel,
  getAssetLoanStatusLabel,
  resolveAssetLoanStatus,
} from '../../utils/loan-status-display.utils';
import { AuthUser } from '../../../../core/auth/auth.models';
import { environment } from '../../../../../environments/environment';
import { AppFileRecord } from '../../../files/services/files-api.service';

/** State-free helpers for `AssetDetailsComponent`. */

export interface HistoryEntry {
  id: number;
  actor: string;
  summary: string;
  detail: string;
  occurredAt: string;
  relative: string;
  exact: string;
}

export interface FileDetailItem {
  fileId: string | number;
  label: string;
  fileName: string;
  fileType: string;
  url: string | null;
  isAlbum?: boolean;
}

export type AssetFileCategory =
  | 'document'
  | 'image'
  | 'spreadsheet'
  | 'archive'
  | 'other';

/** Fixed badge mapping: blue on loan, amber in repair, red damaged or lost. */
export function badgeTone(status: AssetStatus): string {
  switch (status) {
    case 'Loaned':
      return 'app-badge--info';
    case 'In Repair':
      return 'app-badge--warning';
    case 'Damaged':
    case 'Lost':
      return 'app-badge--danger';
    case 'In Storage':
      return 'app-badge--success';
    default:
      return '';
  }
}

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

export function editAssetLink(asset: AssetRecord): (string | number)[] {
  return ['/assets/types', asset.assetTypeId, 'assets', asset.assetId, 'edit'];
}

export function formatDueDate(value: string): string {
  return formatDate(value);
}

export function isAssetAlbumFile(file: FileDetailItem): boolean {
  return Boolean(file.isAlbum);
}

export function linkedAlbumItemCategory(item: AssetAlbumItem): AssetFileCategory {
  return resolveAssetFileCategory({
    fileId: 0,
    label: item.fileName ?? '',
    fileName: item.fileName ?? '',
    fileType: item.fileType ?? '',
    url: null,
  });
}

export function isLinkedAlbumItemPdf(item: AssetAlbumItem): boolean {
  const fileName = item.fileName?.trim().toLowerCase() ?? '';
  const fileType = item.fileType?.trim().toLowerCase() ?? '';
  return fileName.endsWith('.pdf') || fileType.includes('pdf');
}

export function linkedAlbumItemUrl(item: AssetAlbumItem): string | null {
  return resolveLinkedFileItemUrl(item);
}

export function canPreviewLinkedAlbumItemInline(item: AssetAlbumItem): boolean {
  const url = linkedAlbumItemUrl(item);
  if (!url) {
    return false;
  }

  return (
    linkedAlbumItemCategory(item) === 'image' ||
    isLinkedAlbumItemPdf(item)
  );
}

export function formatFileSize(sizeInBytes: number | null | undefined): string {
  if (!Number.isFinite(sizeInBytes) || (sizeInBytes ?? 0) <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = sizeInBytes as number;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const precision = size >= 10 || unitIndex === 0 ? 0 : 1;
  return `${size.toFixed(precision)} ${units[unitIndex]}`;
}

export function formatFileDate(value: string | null | undefined): string {
  if (!value) {
    return 'Unknown date';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date';
  }

  const day = date.toLocaleDateString('en-GB', { day: '2-digit' });
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}

export function loanStatusTone(status: AssetLoanStatus): string {
  switch (status) {
    case 'Returned':
      return 'loan-status-returned';
    case 'Overdue':
      return 'loan-status-overdue';
    case 'Cancelled':
      return 'loan-status-cancelled';
    case 'Active':
    default:
      return 'loan-status-active';
  }
}

export function loanStatusLabel(status: AssetLoanStatus): string {
  return getAssetLoanStatusLabel(status);
}

export function loanItemStatusLabel(status: AssetLoanItemStatus): string {
  return getAssetLoanItemStatusLabel(status);
}

export function resolveAssetFileCategory(file: FileDetailItem): AssetFileCategory {
  const raw = `${file.fileType} ${file.fileName} ${file.label}`.toLowerCase();

  if (
    raw.includes('pdf') ||
    raw.includes('word') ||
    raw.endsWith('.doc') ||
    raw.endsWith('.docx') ||
    raw.endsWith('.txt')
  ) {
    return 'document';
  }

  if (
    raw.includes('image') ||
    raw.endsWith('.png') ||
    raw.endsWith('.jpg') ||
    raw.endsWith('.jpeg') ||
    raw.endsWith('.webp') ||
    raw.endsWith('.svg')
  ) {
    return 'image';
  }

  if (
    raw.includes('spreadsheet') ||
    raw.includes('excel') ||
    raw.endsWith('.xls') ||
    raw.endsWith('.xlsx') ||
    raw.endsWith('.csv')
  ) {
    return 'spreadsheet';
  }

  if (
    raw.includes('zip') ||
    raw.includes('rar') ||
    raw.includes('7z') ||
    raw.endsWith('.zip') ||
    raw.endsWith('.rar') ||
    raw.endsWith('.7z')
  ) {
    return 'archive';
  }

  return 'other';
}

export function isAssetPdfFile(file: FileDetailItem): boolean {
  const fileName = file.fileName.trim().toLowerCase();
  const fileType = file.fileType.trim().toLowerCase();

  return fileName.endsWith('.pdf') || fileType.includes('pdf');
}

export function resolveAssetFileLabel(
  asset: AssetRecord,
  linkedFile: AppFileRecord | null,
): string {
  const fileLabel = linkedFile?.fileLabel?.trim();
  if (fileLabel) {
    return fileLabel;
  }

  const fileName = linkedFile?.fileName?.trim();
  if (fileName) {
    return fileName;
  }

  const unknownAsset = asset as unknown as Record<string, unknown>;
  const assetFileNameCandidates = [
    unknownAsset['fileLabel'],
    unknownAsset['fileName'],
    unknownAsset['originalFileName'],
  ];

  for (const candidate of assetFileNameCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  return `File #${asset.fileId}`;
}

export function resolveAssetFileUrl(
  asset: AssetRecord,
  linkedFile: AppFileRecord | null,
): string | null {
  const publicUrl = linkedFile?.publicUrl?.trim();
  if (publicUrl) {
    return normalizeFileUrl(publicUrl);
  }

  const filePath = linkedFile?.filePath?.trim();
  if (filePath) {
    return normalizeFileUrl(filePath);
  }

  return null;
}

export function resolveLinkedFileItemUrl(item: AssetAlbumItem): string | null {
  const publicUrl = item.publicUrl?.trim();
  if (publicUrl) {
    return normalizeFileUrl(publicUrl);
  }

  const filePath = item.filePath?.trim();
  if (filePath) {
    return normalizeFileUrl(filePath);
  }

  return null;
}

export function normalizeFileUrl(value: string): string | null {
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

export function isSoftwareSpec(label: string): boolean {
  // Word boundaries so labels like "Cost" or "Hostname" don't match "os".
  return /\b(software|licen[cs]e|subscription|os|operating|key|version)\b/i.test(
    label,
  );
}

export function resolveUserDisplayName(user: AuthUser): string {
  const fullName = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();

  return user.fullName || user.name || fullName || user.username;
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

export function toPositiveInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  if (typeof value === 'string') {
    const numericValue = Number(value.trim());
    return Number.isInteger(numericValue) && numericValue > 0
      ? numericValue
      : null;
  }

  return null;
}

export function formatDate(value: string | null): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export function formatDateTime(value: string | null): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export function renderBarcodeOnSvg(
  svg: SVGSVGElement,
  barcode: string,
  options: {
    displayValue: boolean;
    fontSize: number;
    height: number;
    margin: number;
    width: number;
  },
): boolean {
  try {
    JsBarcode(svg, barcode, {
      background: '#ffffff',
      displayValue: options.displayValue,
      font: 'monospace',
      fontOptions: '600',
      fontSize: options.fontSize,
      height: options.height,
      lineColor: '#0f172a',
      margin: options.margin,
      width: options.width,
    });
    return true;
  } catch {
    svg.innerHTML = '';
    return false;
  }
}

export function resolveEffectiveStatus(loan: AssetLoanRecord): AssetLoanStatus {
  return resolveAssetLoanStatus(loan);
}

export function formatLoanNo(assetLoanId: number): string {
  return `LN-${String(assetLoanId).padStart(5, '0')}`;
}

export function formatLoanPeriod(startLoanDate: string, endLoanDate: string): string {
  const start = parseDateOnly(startLoanDate);
  const end = parseDateOnly(endLoanDate);
  if (!start || !end) {
    return '-';
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  const monthDayFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const monthDayYearFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (sameMonth) {
    const monthLabel = new Intl.DateTimeFormat('en-US', {
      month: 'short',
    }).format(start);
    return `${monthLabel} ${start.getDate()}-${end.getDate()}, ${start.getFullYear()}`;
  }

  if (sameYear) {
    return `${monthDayFormatter.format(start)} - ${monthDayYearFormatter.format(end)}`;
  }

  return `${monthDayYearFormatter.format(start)} - ${monthDayYearFormatter.format(end)}`;
}

export function toHistoryEntry(activity: ActivityLogItem): HistoryEntry {
  const metadata = activity.metadata ?? {};
  const changedFields = Array.isArray(metadata['changedFields'])
    ? (metadata['changedFields'] as unknown[])
        .filter((field): field is string => typeof field === 'string')
        .map(fieldNameToWords)
    : [];
  const previousStatus =
    typeof metadata['previousStatus'] === 'string'
      ? metadata['previousStatus']
      : '';

  let summary: string;
  let detail = '';
  switch (activity.action) {
    case 'created':
      summary = 'Created the asset';
      break;
    case 'deleted':
      summary = 'Deleted the asset';
      break;
    case 'updated':
      if (previousStatus && activity.status) {
        summary = `Changed status from ${previousStatus} to ${activity.status}`;
      } else {
        summary = 'Updated details';
      }
      if (changedFields.length > 0) {
        detail = changedFields.join(', ');
      }
      break;
    case 'assigned':
      summary = 'Loaned out';
      break;
    case 'returned':
      summary = 'Returned';
      break;
    case 'marked_overdue':
      summary = 'Loan marked overdue';
      break;
    default:
      summary = humanizeLabel(activity.action);
  }

  return {
    id: activity.activityLogId,
    actor: activity.actorName?.trim() || 'System',
    summary,
    detail,
    occurredAt: activity.occurredAt,
    relative: formatRelativeTime(activity.occurredAt),
    exact: formatDateTime(activity.occurredAt),
  };
}

/** `RAM_16` → "RAM 16", `warranty_expiry_date` → "Warranty expiry date"; clean labels pass through. */
export function humanizeLabel(value: string): string {
  const normalized = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return value;
  }

  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function describeDayCount(days: number): string {
  if (days >= 60) {
    const months = Math.round(days / 30);
    return `${months} months`;
  }

  return days === 1 ? '1 day' : `${days} days`;
}

export function formatRelativeTime(value: string | null): string {
  if (!value) {
    return '-';
  }

  const time = new Date(value).getTime();
  if (Number.isNaN(time)) {
    return '-';
  }

  const seconds = Math.round((Date.now() - time) / 1000);
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (seconds < 60) {
    return 'just now';
  }
  if (seconds < 3600) {
    return formatter.format(-Math.floor(seconds / 60), 'minute');
  }
  if (seconds < 86400) {
    return formatter.format(-Math.floor(seconds / 3600), 'hour');
  }
  if (seconds < 86400 * 30) {
    return formatter.format(-Math.floor(seconds / 86400), 'day');
  }

  return formatDate(value);
}

export function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  date.setHours(0, 0, 0, 0);
  return date;
}
