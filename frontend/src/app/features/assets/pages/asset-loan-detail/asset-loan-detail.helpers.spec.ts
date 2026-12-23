import {
  type LoanItemViewModel,
  assetDetailLink,
  canUpdateItemStatus,
} from './asset-loan-detail.helpers';

const item = (fields: Partial<LoanItemViewModel>) =>
  ({ assetId: 4, assetTypeId: 2, itemStatus: 'Loaned', version: 1, ...fields }) as LoanItemViewModel;

describe('asset loan detail helpers', () => {
  it('allows a status change only for an item that is still loaned', () => {
    expect(canUpdateItemStatus(item({}))).toBeTrue();
    expect(canUpdateItemStatus(item({ itemStatus: 'Returned' }))).toBeFalse();
    expect(canUpdateItemStatus(item({ version: null }))).toBeFalse();
  });

  it('links to the asset only when its type is known', () => {
    expect(assetDetailLink(item({}))).toEqual(['/assets/types', 2, 'assets', 4]);
    expect(assetDetailLink(item({ assetTypeId: null }))).toBeNull();
  });
});
