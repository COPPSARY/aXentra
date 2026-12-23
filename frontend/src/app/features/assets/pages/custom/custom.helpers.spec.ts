import { assetTypeInitials } from './custom.helpers';

describe('custom type helpers', () => {
  it('builds initials from the type name', () => {
    expect(assetTypeInitials('Access point')).toBe('AP');
    expect(assetTypeInitials('Laptop')).toBe('LA');
    expect(assetTypeInitials(' - ')).toBe('?');
  });
});
