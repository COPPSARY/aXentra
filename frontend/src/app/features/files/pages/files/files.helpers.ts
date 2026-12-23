import {
  AppFileRecord,
  AssetListPage,
  FileSoftwareLicenseRecord,
} from '../../services/files-api.service';
import {
  SoftwareLicenseRecord,
} from '../../../licenses/services/software-licenses-api.service';
import {
  AssetRecord,
  AssetTypeSummaryResponse,
} from '../../../assets/models/asset-view.models';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';

/** State-free helpers for `FilesComponent`. */

export type FileFilter =
  | 'all'
  | 'document'
  | 'image'
  | 'spreadsheet'
  | 'archive'
  | 'other';

export interface FileListItem extends AppFileRecord {
  linkedAssetCount: number | null;
  linkedRecordCount: number | null;
  linkedSoftwareCount: number | null;
}

export interface PendingUploadFile {
  file: File;
  isSupported: boolean;
  previewUrl: string | null;
}

export type AlbumItemId = number | string;

export interface AlbumPreviewItem {
  imageId: AlbumItemId | null;
  fileName: string;
  filePath: string | null;
  publicUrl: string | null;
  fileSize: number | null;
  fileType: string | null;
  uploadedAt: string | null;
  order: number | null;
}

export interface FileDetailRecord extends FileListItem {
  assets: AssetRecord[];
  softwareLicenses: FileSoftwareLicenseRecord[];
}

export const SUPPORTED_FILE_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg']);

export const ASSET_ASSIGNMENT_PAGE_SIZE = 10;

export const SUPPORTED_FILE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
]);

export function pendingUploadCategory(file: File): FileFilter {
  const extension = extractFileExtension(file.name);
  const mimeType = file.type.trim().toLowerCase();

  if (
    extension === 'pdf' ||
    mimeType.includes('pdf') ||
    mimeType.includes('word') ||
    extension === 'doc' ||
    extension === 'docx' ||
    extension === 'txt'
  ) {
    return 'document';
  }

  if (
    mimeType.startsWith('image/') ||
    extension === 'png' ||
    extension === 'jpg' ||
    extension === 'jpeg' ||
    extension === 'webp' ||
    extension === 'svg'
  ) {
    return 'image';
  }

  if (
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    extension === 'xls' ||
    extension === 'xlsx' ||
    extension === 'csv'
  ) {
    return 'spreadsheet';
  }

  if (
    mimeType.includes('zip') ||
    mimeType.includes('rar') ||
    mimeType.includes('7z') ||
    extension === 'zip' ||
    extension === 'rar' ||
    extension === '7z'
  ) {
    return 'archive';
  }

  return 'other';
}

export function isAlbumFile(file: FileListItem): boolean {
  return fileImageCount(file) > 1;
}

export function filePrimaryLabel(file: FileListItem): string {
  return file.fileLabel?.trim() || file.fileName || `File #${file.fileId}`;
}

export function assignmentFileLabel(file: AppFileRecord): string {
  return (
    file.fileLabel?.trim() || file.fileName?.trim() || `File #${file.fileId}`
  );
}

export function fileSecondaryLabel(file: FileListItem): string {
  const imageCount = fileImageCount(file);
  if (imageCount > 1) {
    return `${imageCount} items · ${formatSize(file.fileSize ?? 0)}`;
  }

  return formatSize(file.fileSize ?? 0);
}

export function albumPreviewItemLabel(item: AlbumPreviewItem, index: number): string {
  const trimmedName = item.fileName.trim();
  return trimmedName || `Item ${index + 1}`;
}

export function albumPreviewItemMeta(item: AlbumPreviewItem): string {
  const segments = [formatSize(item.fileSize ?? 0)];
  const fileType = item.fileType?.trim();
  if (fileType) {
    segments.push(fileType);
  }
  const dateLabel = formatDateValue(item.uploadedAt);
  if (dateLabel) {
    segments.push(dateLabel);
  }

  return segments.join(' · ');
}

export function detailKindLabel(file: FileListItem): string {
  if (isAlbumFile(file)) {
    return 'Album';
  }

  switch (resolveFileCategory(file)) {
    case 'document':
      return 'Document';
    case 'image':
      return 'Image';
    case 'spreadsheet':
      return 'Spreadsheet';
    case 'archive':
      return 'Archive';
    default:
      return 'File';
  }
}

export function detailItemCountLabel(file: FileListItem): string {
  const count = fileImageCount(file);
  return `${count} item${count === 1 ? '' : 's'}`;
}

export function canPreviewAlbumItemInline(item: AlbumPreviewItem): boolean {
  const url = resolveAlbumItemUrl(item);
  if (!url) {
    return false;
  }

  return (
    resolveAlbumItemCategory(item) === 'image' ||
    isPdfAlbumItem(item)
  );
}

export function createdDateLabel(file: FileListItem): string {
  return formatDateValue(file.createdAt) || 'Unknown date';
}

export function modifiedDateLabel(file: FileListItem): string {
  return (
    formatDateValue(file.updatedAt || file.createdAt) || 'Unknown date'
  );
}

export function fileDateLabel(file: FileListItem): string {
  const dateValue = file.createdAt || file.updatedAt;
  if (!dateValue) {
    return 'Unknown date';
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date';
  }

  const day = date.toLocaleDateString('en-GB', { day: '2-digit' });
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}

export function fileLinkedLabel(file: FileListItem): string {
  if (file.linkedRecordCount === null) {
    return 'Manage links';
  }

  if (file.linkedRecordCount === 0) {
    return 'Manage links';
  }

  return `${file.linkedRecordCount} link${file.linkedRecordCount === 1 ? '' : 's'}`;
}

export function hasKnownLinkedRecordCount(file: FileListItem): boolean {
  return (
    typeof file.linkedRecordCount === 'number' && file.linkedRecordCount >= 0
  );
}

export function fileLinkedAriaLabel(file: FileListItem): string {
  const fileLabel = filePrimaryLabel(file);
  const linkedRecords = file.linkedRecordCount;

  if (linkedRecords === null) {
    return `Manage links for ${fileLabel}`;
  }

  if (linkedRecords === 0) {
    return `Manage links for ${fileLabel}`;
  }

  return `Manage ${linkedRecords} link${linkedRecords === 1 ? '' : 's'} for ${fileLabel}`;
}

export function resolveFileCategory(file: FileListItem): FileFilter {
  const raw = `${file.fileType ?? ''} ${file.fileName ?? ''}`.toLowerCase();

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

export function resolveFileTypeLabel(file: FileListItem): string {
  const category = resolveFileCategory(file);

  switch (category) {
    case 'document':
      return 'Document file';
    case 'image':
      return 'Image file';
    case 'spreadsheet':
      return 'Spreadsheet file';
    case 'archive':
      return 'Archive file';
    default:
      return 'File';
  }
}

export function resolveAlbumItemTypeLabel(item: AlbumPreviewItem): string {
  const category = resolveAlbumItemCategory(item);

  switch (category) {
    case 'document':
      return 'Document item';
    case 'image':
      return 'Image item';
    case 'spreadsheet':
      return 'Spreadsheet item';
    case 'archive':
      return 'Archive item';
    default:
      return 'Album item';
  }
}

export function resolveAlbumItemCategory(item: AlbumPreviewItem): FileFilter {
  const raw = `${item.fileType ?? ''} ${item.fileName ?? ''}`.toLowerCase();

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

export function isPdfAlbumItem(item: AlbumPreviewItem): boolean {
  const fileName = item.fileName.trim().toLowerCase();
  const fileType = item.fileType?.trim().toLowerCase() ?? '';

  return fileName.endsWith('.pdf') || fileType.includes('pdf');
}

export function isPdfFile(file: FileListItem): boolean {
  const fileName = file.fileName?.trim().toLowerCase() ?? '';
  const fileType = file.fileType?.trim().toLowerCase() ?? '';

  return fileName.endsWith('.pdf') || fileType.includes('pdf');
}

export function resolvePreviewUrl(file: File): string | null {
  if (!file.type.trim().toLowerCase().startsWith('image/')) {
    return null;
  }

  return URL.createObjectURL(file);
}

export function revokePendingPreviewUrls(files: PendingUploadFile[]): void {
  for (const item of files) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }
}

export function buildDefaultUploadLabel(files: File[]): string {
  if (files.length === 1) {
    return files[0].name;
  }

  const firstFileName = files[0]?.name?.trim();
  return firstFileName
    ? `${firstFileName} album`
    : `${files.length} files album`;
}

export function sortFiles(items: FileListItem[]): FileListItem[] {
  return [...items].sort((a, b) => {
    const dateA = new Date(a.createdAt ?? a.updatedAt ?? 0).getTime();
    const dateB = new Date(b.createdAt ?? b.updatedAt ?? 0).getTime();
    return dateB - dateA;
  });
}

export function sortAssignmentAssetTypes(
  assetTypes: AssetTypeSummaryResponse[],
): AssetTypeSummaryResponse[] {
  return [...assetTypes].sort((left, right) =>
    left.assetType.name.localeCompare(right.assetType.name),
  );
}

export function resolveInitialAssetTypeId(
  attachedAssets: AssetRecord[],
  assetTypes: AssetTypeSummaryResponse[],
): number | null {
  const availableAssetTypeIds = new Set(
    assetTypes
      .map((summary) => summary.assetType.assetTypeId)
      .filter(
        (assetTypeId): assetTypeId is number =>
          Number.isInteger(assetTypeId) && assetTypeId > 0,
      ),
  );
  const attachedAssetTypeId = attachedAssets.find((asset) =>
    availableAssetTypeIds.has(asset.assetTypeId),
  )?.assetTypeId;

  return (
    attachedAssetTypeId ??
    assetTypes.find((summary) =>
      availableAssetTypeIds.has(summary.assetType.assetTypeId),
    )?.assetType.assetTypeId ??
    null
  );
}

export function emptyAssetListPage(): AssetListPage {
  return {
    assets: [],
    page: 1,
    limit: ASSET_ASSIGNMENT_PAGE_SIZE,
    totalItems: 0,
    totalPages: 0,
    pageItems: 0,
  };
}

export function assetTypeOptionLabel(summary: AssetTypeSummaryResponse): string {
  const name = summary.assetType.name?.trim() || 'Asset type';
  const total =
    typeof summary.totalItems === 'number' && summary.totalItems >= 0
      ? summary.totalItems
      : typeof summary.filteredItems === 'number' &&
          summary.filteredItems >= 0
        ? summary.filteredItems
        : null;

  return total === null ? name : `${name} (${total})`;
}

export function resolveFileUrl(file: FileListItem): string | null {
  if (typeof file.publicUrl === 'string' && file.publicUrl.trim()) {
    return normalizeFileUrl(file.publicUrl);
  }

  const primaryImageUrl = file.images?.[0]?.publicUrl?.trim();
  if (primaryImageUrl) {
    return normalizeFileUrl(primaryImageUrl);
  }

  if (typeof file.filePath === 'string' && file.filePath.trim()) {
    return normalizeFileUrl(file.filePath);
  }

  const primaryImagePath = file.images?.[0]?.filePath?.trim();
  if (primaryImagePath) {
    return normalizeFileUrl(primaryImagePath);
  }

  return null;
}

export function resolveAlbumItemUrl(item: AlbumPreviewItem): string | null {
  if (item.publicUrl?.trim()) {
    return normalizeFileUrl(item.publicUrl);
  }

  if (item.filePath?.trim()) {
    return normalizeFileUrl(item.filePath);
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

export function resolveErrorMessage(error: unknown, fallback: string): string {
  const validationMessage = extractValidationMessage(error);
  if (validationMessage) {
    return validationMessage;
  }

  if (
    error instanceof HttpErrorResponse &&
    typeof error.error?.message === 'string' &&
    error.error.message.trim()
  ) {
    return error.error.message.trim();
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    typeof (error as { error?: { message?: unknown } }).error?.message ===
      'string'
  ) {
    return (error as { error: { message: string } }).error.message;
  }

  return fallback;
}

export function extractValidationMessage(error: unknown): string | null {
  if (
    error instanceof HttpErrorResponse &&
    Array.isArray(error.error?.errors)
  ) {
    const joined = error.error.errors
      .filter((item: unknown): item is string => typeof item === 'string')
      .map((item: string) => item.trim())
      .filter(Boolean)
      .join(' ');

    if (joined) {
      return joined;
    }
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    Array.isArray((error as { error?: { errors?: unknown } }).error?.errors)
  ) {
    const joined = (error as { error: { errors: unknown[] } }).error.errors
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .join(' ');

    if (joined) {
      return joined;
    }
  }

  return null;
}

export function toFileListItem(record: AppFileRecord): FileListItem {
  const linkedAssetCount = resolveLinkedAssetCount(record);
  const linkedSoftwareCount = resolveLinkedSoftwareCount(record);
  return {
    ...record,
    linkedAssetCount,
    linkedRecordCount:
      linkedAssetCount === null && linkedSoftwareCount === null
        ? null
        : (linkedAssetCount ?? 0) + (linkedSoftwareCount ?? 0),
    linkedSoftwareCount,
  };
}

export function toFileDetailRecord(
  record: AppFileRecord & {
    assets?: AssetRecord[] | null;
    softwareLicenses?: FileSoftwareLicenseRecord[] | null;
  },
): FileDetailRecord {
  const linkedAssetCount =
    resolveLinkedAssetCount(record) ??
    (Array.isArray(record.assets) ? record.assets.length : null) ??
    undefined;
  const linkedSoftwareCount =
    resolveLinkedSoftwareCount(record) ??
    (Array.isArray(record.softwareLicenses)
      ? record.softwareLicenses.length
      : null) ??
    undefined;

  return {
    ...toFileListItem({
      ...record,
      linkedAssets: linkedAssetCount,
      assignedSoftwareLicenseCount: linkedSoftwareCount,
    }),
    assets: Array.isArray(record.assets) ? record.assets : [],
    softwareLicenses: Array.isArray(record.softwareLicenses)
      ? record.softwareLicenses
      : [],
  };
}

export function buildAlbumItems(file: FileListItem): AlbumPreviewItem[] {
  if (Array.isArray(file.images) && file.images.length > 0) {
    return [...file.images]
      .sort((left, right) => {
        const leftOrder =
          typeof left.order === 'number'
            ? left.order
            : Number.MAX_SAFE_INTEGER;
        const rightOrder =
          typeof right.order === 'number'
            ? right.order
            : Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      })
      .map((item) => ({
        imageId: resolveAlbumItemId(item.imageId),
        fileName: item.fileName?.trim() || file.fileName || 'Item',
        filePath: item.filePath?.trim() || null,
        publicUrl: item.publicUrl?.trim() || null,
        fileSize: item.fileSize ?? null,
        fileType: item.fileType?.trim() || null,
        uploadedAt: item.uploadedAt ?? null,
        order: item.order ?? null,
      }));
  }

  const fallbackUrl = resolveFileUrl(file);
  if (!fallbackUrl) {
    return [];
  }

  return [
    {
      imageId: null,
      fileName: file.fileName || filePrimaryLabel(file),
      filePath: file.filePath?.trim() || null,
      publicUrl: file.publicUrl?.trim() || fallbackUrl,
      fileSize: file.fileSize ?? null,
      fileType: file.fileType?.trim() || null,
      uploadedAt: file.createdAt ?? file.updatedAt ?? null,
      order: 1,
    },
  ];
}

export function resolveAlbumItemId(value: unknown): AlbumItemId | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }

  return null;
}

export function resolveNumericUserId(
  user: { userId?: unknown; id?: unknown } | null | undefined,
): number | null {
  if (!user) {
    return null;
  }

  const directUserId = toPositiveInteger(user.userId);
  if (directUserId) {
    return directUserId;
  }

  return toPositiveInteger(user.id);
}

export function toPositiveInteger(value: unknown): number | null {
  const numericValue =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number.NaN;

  return Number.isInteger(numericValue) && numericValue > 0
    ? numericValue
    : null;
}

export function resolveLinkedAssetCount(record: AppFileRecord): number | null {
  const candidates = [
    record.linkedAssets,
    record.assignedAssetCount,
    record.assetCount,
    record.assetsCount,
    record.totalAssets,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'number' && candidate >= 0) {
      return candidate;
    }
  }

  return null;
}

export function resolveLinkedSoftwareCount(record: AppFileRecord): number | null {
  const candidates = [record.assignedSoftwareLicenseCount];

  for (const candidate of candidates) {
    if (typeof candidate === 'number' && candidate >= 0) {
      return candidate;
    }
  }

  return null;
}

export function formatSize(sizeInBytes: number): string {
  if (!Number.isFinite(sizeInBytes) || sizeInBytes <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = sizeInBytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const precision = size >= 10 || unitIndex === 0 ? 0 : 1;
  return `${size.toFixed(precision)} ${units[unitIndex]}`;
}

export function isPositiveFileId(
  fileId: number | null | undefined,
): fileId is number {
  return Number.isInteger(fileId) && (fileId ?? 0) > 0;
}

export function softwareLicenseLabel(
  license: Pick<SoftwareLicenseRecord, 'softwareName' | 'softwareVersion'>,
): string {
  return license.softwareVersion?.trim()
    ? `${license.softwareName} ${license.softwareVersion.trim()}`
    : license.softwareName;
}

export function isSupportedFile(file: File): boolean {
  const extension = extractFileExtension(file.name);
  const normalizedMimeType = file.type.trim().toLowerCase();

  if (extension && SUPPORTED_FILE_EXTENSIONS.has(extension)) {
    return true;
  }

  return Boolean(
    normalizedMimeType && SUPPORTED_FILE_MIME_TYPES.has(normalizedMimeType),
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

export function extractLockedExtension(fileName: string): string {
  const normalizedName = fileName.trim();
  const lastDotIndex = normalizedName.lastIndexOf('.');
  if (lastDotIndex <= 0 || lastDotIndex === normalizedName.length - 1) {
    return '';
  }

  return normalizedName.slice(lastDotIndex);
}

export function normalizeRenameDraft(
  value: string,
  file: FileListItem | null,
): string {
  const nextValue = value ?? '';
  if (!file) {
    return nextValue;
  }

  const extension = extractLockedExtensionForRename(file);
  if (!extension) {
    return nextValue;
  }

  const trimmedValue = nextValue.trim();
  if (
    trimmedValue &&
    trimmedValue.toLowerCase().endsWith(extension.toLowerCase())
  ) {
    return trimmedValue.slice(0, trimmedValue.length - extension.length);
  }

  return nextValue;
}

export function resolveEditableFileName(file: FileListItem): string {
  const fallbackName = file.fileName?.trim() || '';
  const extension = extractLockedExtensionForRename(file);
  const preferredName = file.fileLabel?.trim() || fallbackName;

  if (!extension) {
    return preferredName;
  }

  if (preferredName.toLowerCase().endsWith(extension.toLowerCase())) {
    return preferredName.slice(0, preferredName.length - extension.length);
  }

  return preferredName;
}

export function extractLockedExtensionForRename(file: FileListItem): string {
  return fileImageCount(file) > 1
    ? ''
    : extractLockedExtension(file.fileName);
}

export function fileImageCount(file: FileListItem): number {
  return Array.isArray(file.images) && file.images.length > 0
    ? file.images.length
    : 1;
}

export function formatDateValue(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const day = date.toLocaleDateString('en-GB', { day: '2-digit' });
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}
