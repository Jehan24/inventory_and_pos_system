export type Role = 'ADMIN' | 'INVENTORY_STAFF' | 'CASHIER';

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Admin / Owner',
  INVENTORY_STAFF: 'Inventory Staff',
  CASHIER: 'Cashier',
};

export const ALL_ROLES: Role[] = ['ADMIN', 'INVENTORY_STAFF', 'CASHIER'];

/** Sidebar menu per role (FR-01). The API enforces permissions; this only hides links. */
export const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: '/dashboard', label: 'Dashboard', roles: ALL_ROLES },
  { href: '/admin/users', label: 'Staff Accounts', roles: ['ADMIN'] },
  // Milestone 3+: Products, Categories & Suppliers, Stock-In, Stock Adjustment, Stock Levels,
  // Stock Movement, POS Sale, Held Sales, Shift, Approvals, Reports, Audit Log, Settings
];
