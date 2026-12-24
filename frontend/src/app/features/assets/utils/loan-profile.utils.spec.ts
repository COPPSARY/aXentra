import { assetBorrowerDetail, assetBorrowerName } from './loan-profile.utils';

describe('asset borrower', () => {
  const loaned = {
    assignedUserId: 1,
    description: null,
    remark: null,
    status: 'Loaned' as const,
  };

  it('shows the profile name and department', () => {
    const asset = {
      ...loaned,
      assignedUserName: 'Jamie Rivera',
      assignedUserDepartment: 'Design',
    };
    expect(assetBorrowerName(asset)).toBe('Jamie Rivera');
    expect(assetBorrowerDetail(asset)).toBe('Design');
  });

  it('names the profile id, not a user, when the profile is not available', () => {
    expect(assetBorrowerName(loaned)).toBe('Profile #1');
    expect(assetBorrowerDetail(loaned)).toBe('Current borrower');
  });

  it('shows no borrower for an asset in storage', () => {
    const asset = { ...loaned, assignedUserId: null, status: 'In Storage' as const };
    expect(assetBorrowerName(asset)).toBe('-');
    expect(assetBorrowerDetail(asset)).toBe('No borrower');
  });
});
