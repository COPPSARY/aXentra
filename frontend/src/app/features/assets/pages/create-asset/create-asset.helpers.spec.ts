import { HttpErrorResponse } from '@angular/common/http';

import {
  isDuplicateBarcodeError,
  isValidBarcodeValue,
  isValidMacAddress,
  normalizeBarcodeInput,
  normalizeDateInput,
  normalizeMacAddressInput,
  normalizeSpecFieldOptionValues,
  toFieldKey,
} from './create-asset.helpers';

describe('create asset helpers', () => {
  it('cleans up a typed barcode', () => {
    expect(normalizeBarcodeInput('ita 12_3--b')).toBe('ITA-123-B');
    expect(isValidBarcodeValue('ITA-123-B')).toBeTrue();
    expect(isValidBarcodeValue('ITA-')).toBeFalse();
  });

  it('formats and checks MAC addresses', () => {
    expect(normalizeMacAddressInput('aabb.ccdd-eeff99')).toBe('AA:BB:CC:DD:EE:FF');
    expect(isValidMacAddress('AA:BB:CC:DD:EE:FF')).toBeTrue();
    expect(isValidMacAddress('AA:BB:CC')).toBeFalse();
  });

  it('normalizes dates and rejects impossible ones', () => {
    expect(normalizeDateInput('2/9/2026')).toBe('2026-02-09');
    expect(normalizeDateInput('2026-02-09T10:00:00Z')).toBe('2026-02-09');
    expect(normalizeDateInput('2026-02-30')).toBeNull();
    expect(normalizeDateInput('')).toBeNull();
  });

  it('derives a field key from a label', () => {
    expect(toFieldKey(' 2nd Screen Size (in) ')).toBe('nd_screen_size_in');
  });

  it('keeps one empty option at the end of the list', () => {
    expect(normalizeSpecFieldOptionValues(['SSD', ' ', 'HDD'])).toEqual(['SSD', 'HDD', '']);
  });

  it('recognizes a duplicate barcode error', () => {
    const error = (message: string) =>
      new HttpErrorResponse({ status: 409, error: { message } });
    expect(
      isDuplicateBarcodeError(
        error('duplicate key value violates unique constraint "asset_barcode_key"'),
      ),
    ).toBeTrue();
    expect(isDuplicateBarcodeError(error('Asset was changed'))).toBeFalse();
  });
});
