import { HttpErrorResponse } from '@angular/common/http';
import { ActivityLogItem } from '../../models/asset-view.models';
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

/** State-free helpers for `AssetLoanDetailComponent`. */

export interface LoanItemViewModel {
  loanItemId: number;
  assetId: number;
  assetName: string;
  assetTypeId: number | null;
  barcode: string;
  assetStatus: string;
  itemStatus: AssetLoanItemStatus;
  returnDate: string | null;
  version: number | null;
}

export function canUpdateItemStatus(item: LoanItemViewModel): boolean {
  return item.itemStatus === 'Loaned' && item.version !== null;
}

export function assetDetailLink(item: LoanItemViewModel): unknown[] | null {
  if (!item.assetTypeId) {
    return null;
  }

  return ['/assets/types', item.assetTypeId, 'assets', item.assetId];
}

export function itemStatusTone(status: AssetLoanItemStatus): string {
  switch (status) {
    case 'Returned':
      return 'item-status-returned';
    case 'Lost':
      return 'item-status-lost';
    case 'Damaged':
      return 'item-status-damaged';
    case 'Cancelled':
      return 'item-status-cancelled';
    case 'Loaned':
    default:
      return 'item-status-loaned';
  }
}

export function statusTone(status: AssetLoanStatus): string {
  switch (status) {
    case 'Active':
      return 'status-active';
    case 'Returned':
      return 'status-returned';
    case 'Overdue':
      return 'status-overdue';
    case 'Cancelled':
      return 'status-cancelled';
    default:
      return 'status-active';
  }
}

export function statusLabel(status: AssetLoanStatus): string {
  return getAssetLoanStatusLabel(status);
}

export function itemStatusLabel(status: AssetLoanItemStatus): string {
  return getAssetLoanItemStatusLabel(status);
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

export function formatDurationLabel(
  startLoanDate: string,
  endLoanDate: string,
  status: AssetLoanStatus,
): string {
  const start = parseDateOnly(startLoanDate);
  const end = parseDateOnly(endLoanDate);
  if (!start || !end) {
    return '-';
  }

  if (status === 'Overdue') {
    const overdueDays = daysBetweenInclusive(end, todayDate()) - 1;
    return overdueDays <= 1
      ? 'Overdue by 1 day'
      : `Overdue by ${overdueDays} days`;
  }

  const durationDays = daysBetweenInclusive(start, end);
  return durationDays === 1 ? '1 day' : `${durationDays} days`;
}

export function toHistoryEntry(activity: ActivityLogItem) {
  const metadata = activity.metadata ?? {};
  const text = (key: string) =>
    typeof metadata[key] === 'string' ? (metadata[key] as string).trim() : '';
  const changedFields = Array.isArray(metadata['changedFields'])
    ? (metadata['changedFields'] as unknown[])
        .filter((field): field is string => typeof field === 'string')
        .map(fieldNameToWords)
    : [];

  let summary: string;
  let detail = '';
  switch (activity.action) {
    case 'created': {
      const count = metadata['itemCount'];
      summary =
        typeof count === 'number'
          ? `Created the loan with ${count} ${count === 1 ? 'item' : 'items'}`
          : 'Created the loan';
      break;
    }
    case 'updated':
      if (metadata['extended'] === true && text('newEndLoanDate')) {
        summary = `Extended to ${formatDate(text('newEndLoanDate'))}`;
        if (text('previousEndLoanDate')) {
          detail = `Was due ${formatDate(text('previousEndLoanDate'))}`;
        }
      } else if (text('itemStatus') && text('assetName')) {
        summary = `Marked ${text('assetName')} as ${text('itemStatus').toLowerCase()}`;
      } else {
        summary = 'Updated details';
        if (changedFields.length > 0) {
          detail = `Changed: ${changedFields.join(', ')}`;
        }
      }
      break;
    case 'returned': {
      const returnedCount = metadata['returnedItemCount'];
      if (text('assetName')) {
        summary = `Returned ${text('assetName')}`;
      } else if (typeof returnedCount === 'number') {
        summary = `Returned ${returnedCount} ${returnedCount === 1 ? 'item' : 'items'}`;
      } else {
        summary = 'Returned';
      }
      break;
    }
    case 'cancelled':
      summary = 'Cancelled the loan';
      break;
    case 'deleted':
      summary = 'Deleted the loan';
      break;
    case 'marked_overdue':
      summary = 'Marked overdue';
      break;
    case 'shared':
      summary =
        metadata['shareEnabled'] === false
          ? 'Turned off the public share link'
          : 'Turned on the public share link';
      break;
    default:
      summary = activity.action.replace(/[_-]+/g, ' ');
      summary = summary.charAt(0).toUpperCase() + summary.slice(1);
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

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  date.setHours(0, 0, 0, 0);
  return date;
}

export function todayDate(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

export function daysBetweenInclusive(start: Date, end: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((end.getTime() - start.getTime()) / msPerDay) + 1;
}

export function isLaterDate(
  nextEndLoanDate: string,
  currentEndLoanDate: string,
): boolean {
  const nextValue = Date.parse(`${nextEndLoanDate}T00:00:00`);
  const currentValue = Date.parse(`${currentEndLoanDate}T00:00:00`);

  return (
    Number.isFinite(nextValue) &&
    Number.isFinite(currentValue) &&
    nextValue > currentValue
  );
}

export function formatDate(value: string | null): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

export function formatDateTime(value: string | null): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatAddedDays(
  previousEndLoanDate: string,
  newEndLoanDate: string,
): string {
  const previous = parseDateOnly(previousEndLoanDate);
  const next = parseDateOnly(newEndLoanDate);
  if (!previous || !next) {
    return '';
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const addedDays = Math.round(
    (next.getTime() - previous.getTime()) / msPerDay,
  );

  if (addedDays <= 0) {
    return '';
  }

  return addedDays === 1 ? '+1 day' : `+${addedDays} days`;
}

export function normalizeRemark(value: string | null | undefined): string | null {
  const normalized = value?.trim() || '';
  return normalized ? normalized : null;
}

export function resolveApiError(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    return error.error?.message || fallback;
  }

  return fallback;
}
