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
  { href: '/pos/shift', label: 'Open / Close Shift', roles: ['CASHIER'] },
  { href: '/pos', label: 'POS Sale', roles: ['CASHIER'] },
  { href: '/pos/held', label: 'Held Sales', roles: ['CASHIER'] },
  { href: '/pos/sales', label: 'My Sales', roles: ['CASHIER'] },
  { href: '/pos/receipts', label: 'Receipt Reprint', roles: ['CASHIER'] },
  { href: '/inventory/products', label: 'Products', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/inventory/categories-suppliers', label: 'Categories & Suppliers', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/inventory/stock-in', label: 'Stock-In', roles: ['INVENTORY_STAFF'] }, // SRS 7.3: Inventory only
  { href: '/inventory/adjustments', label: 'Stock Adjustment', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/inventory/stock-levels', label: 'Stock Levels', roles: ALL_ROLES },
  { href: '/inventory/movements', label: 'Stock Movement', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/reports', label: 'Reports', roles: ['ADMIN', 'INVENTORY_STAFF'] },
  { href: '/admin/approvals', label: 'Void / Refund Approvals', roles: ['ADMIN'] },
  { href: '/admin/users', label: 'Staff Accounts', roles: ['ADMIN'] },
  { href: '/admin/sms-logs', label: 'SMS Alerts', roles: ['ADMIN'] },
  { href: '/admin/audit-logs', label: 'Audit Logs', roles: ['ADMIN'] },
  { href: '/admin/settings', label: 'Settings', roles: ['ADMIN'] },
];
