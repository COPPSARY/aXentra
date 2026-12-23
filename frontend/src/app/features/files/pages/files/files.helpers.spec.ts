import { HttpErrorResponse } from '@angular/common/http';

import {
  type FileListItem,
  extractLockedExtension,
  extractValidationMessage,
  formatSize,
  isSupportedFile,
  resolveFileCategory,
  toPositiveInteger,
} from './files.helpers';

const file = (fileName: string, fileType = '') =>
  ({ fileName, fileType }) as FileListItem;

describe('files helpers', () => {
  it('formats file sizes', () => {
    expect(formatSize(0)).toBe('0 B');
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(1536)).toBe('1.5 KB');
    expect(formatSize(20 * 1024 * 1024)).toBe('20 MB');
  });

  it('accepts a file by extension or by type', () => {
    expect(isSupportedFile(new File([], 'scan.PDF'))).toBeTrue();
    expect(isSupportedFile(new File([], 'photo', { type: 'image/png' }))).toBeTrue();
    expect(isSupportedFile(new File([], 'run.exe'))).toBeFalse();
  });

  it('groups files into categories', () => {
    expect(resolveFileCategory(file('a.pdf'))).toBe('document');
    expect(resolveFileCategory(file('a.png'))).toBe('image');
  });

  it('keeps the original extension when renaming', () => {
    expect(extractLockedExtension('Invoice.May.PDF')).toBe('.PDF');
    expect(extractLockedExtension('.hidden')).toBe('');
  });

  it('joins validation messages from the API', () => {
    const error = new HttpErrorResponse({ status: 400, error: { errors: [' One. ', 'Two.', 3] } });
    expect(extractValidationMessage(error)).toBe('One. Two.');
  });

  it('accepts only positive whole numbers as ids', () => {
    expect(toPositiveInteger('7')).toBe(7);
    expect(toPositiveInteger(0)).toBeNull();
    expect(toPositiveInteger('1.5')).toBeNull();
    expect(toPositiveInteger(undefined)).toBeNull();
  });
});
