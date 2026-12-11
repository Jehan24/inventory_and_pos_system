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
  { href: '/inventory/products', label: 'Products', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/inventory/categories-suppliers', label: 'Categories & Suppliers', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  // Milestone 4+: Stock-In, Stock Adjustment, Stock Levels,
  // Stock Movement, POS Sale, Held Sales, Shift, Approvals, Reports, Audit Log, Settings
];
