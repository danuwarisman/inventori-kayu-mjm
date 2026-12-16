import { type AppRole, normalizeRole } from '@/lib/session';

/**
 * Izin aksi per role (UI-level).
 *
 * Sistem Role:
 * - Admin: Seluruh aksi operasional (Kayu Log, Sawmill, Dry Kiln, Supplier, Customer, Pembelian PO, Stok).
 * - Manager: Hanya melihat data operasional dan dashboard.
 *
 * Alur Pembelian:
 * - Admin menginput PO (`purchase:create`, `purchase:update`, `purchase:delete`).
 * - Pembelian dikelola Admin dan tidak memerlukan approval Manager.
 */
export type Permission =
  | 'log:create'
  | 'log:update'
  | 'log:delete'
  | 'sawmill:create'
  | 'sawmill:update'
  | 'sawmill:delete'
  | 'plank:create'
  | 'plank:update'
  | 'plank:delete'
  | 'dry-kiln:create'
  | 'dry-kiln:update'
  | 'dry-kiln:delete'
  | 'pra-dry-kiln:create'
  | 'pra-dry-kiln:update'
  | 'supplier:create'
  | 'supplier:update'
  | 'supplier:delete'
  | 'purchase:create'
  | 'purchase:update'
  | 'purchase:delete'
  | 'purchase:approve'
  | 'purchase:reject'
  | 'customer:create'
  | 'customer:update'
  | 'customer:delete'
  | 'sales:create'
  | 'sales:approve'
  | 'sales:reject'
  | 'stock:create'
  | 'account:create'
  | 'account:update'
  | 'settings:manage-data';

const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<Permission>> = {
  manager: new Set<Permission>(['sales:approve']),
  admin: new Set<Permission>([
    'log:create',
    'log:update',
    'log:delete',
    'sawmill:create',
    'sawmill:update',
    'sawmill:delete',
    'plank:create',
    'plank:update',
    'plank:delete',
    'dry-kiln:create',
    'dry-kiln:update',
    'dry-kiln:delete',
    'pra-dry-kiln:create',
    'pra-dry-kiln:update',
    'supplier:create',
    'supplier:update',
    'supplier:delete',
    'customer:create',
    'customer:update',
    'customer:delete',
    'account:create',
    'account:update',
    'purchase:create',
    'purchase:update',
    'purchase:delete',
    'sales:create',
    'stock:create',
    'settings:manage-data',
  ]),
};

/** Cek apakah role boleh melakukan aksi tertentu. `null`/role tak dikenal = false. */
export function can(
  role: string | null | undefined,
  permission: Permission
): boolean {
  if (!role) return false;
  const normalized = normalizeRole(role);
  if (!normalized) return false;
  return ROLE_PERMISSIONS[normalized]?.has(permission) ?? false;
}
