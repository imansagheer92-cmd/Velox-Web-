// ══════════════════════════════════════
// STATE — single source of truth
// ══════════════════════════════════════

export const state = {
  adminUser: {
    uid:   '',
    email: '',
    role:  ''   // 'super-admin' | 'read-only'
  },
  // Cached datasets
  users:        [],
  transactions: [],
  loans:        [],
  insurance:    [],
  savings:      [],
  auditLogs:    [],
  // Active detail context
  activeUserId:  null,
  activeTxnPath: null,
  activeLoanPath: null,
  activeInsPath:  null,
  activeSavingsUid: null,
  // Pagination state
  usersPage:       1,
  txnPage:         1,
  loansPage:       1,
  insPage:         1,
  savingsPage:     1,
  auditPage:       1,
  // Filtered datasets (after search/filter)
  filteredUsers:        null,
  filteredTransactions: null,
  filteredLoans:        null,
  filteredIns:          null,
  filteredAudit:        null,
};
