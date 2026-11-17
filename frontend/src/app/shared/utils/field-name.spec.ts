import { fieldNameToWords } from './field-name';

describe('fieldNameToWords', () => {
  it('splits camelCase, which is what the API sends now', () => {
    expect(fieldNameToWords('assetName')).toBe('asset name');
    expect(fieldNameToWords('loanToProfileId')).toBe('loan to profile id');
  });

  it('splits snake_case, which older activity entries contain', () => {
    expect(fieldNameToWords('asset_name')).toBe('asset name');
    expect(fieldNameToWords('loan_to_profile_id')).toBe('loan to profile id');
  });

  it('gives the same words for the same field in either style', () => {
    expect(fieldNameToWords('serialNumber')).toBe(fieldNameToWords('serial_number'));
    expect(fieldNameToWords('avatarPic')).toBe(fieldNameToWords('avatar_pic'));
  });

  it('leaves a single word as it is, in lowercase', () => {
    expect(fieldNameToWords('status')).toBe('status');
    expect(fieldNameToWords('Remark')).toBe('remark');
  });

  it('handles kebab-case and stray whitespace', () => {
    expect(fieldNameToWords('end-loan-date')).toBe('end loan date');
    expect(fieldNameToWords('  first_name  ')).toBe('first name');
  });

  it('returns an empty string for an empty name', () => {
    expect(fieldNameToWords('')).toBe('');
  });
});
