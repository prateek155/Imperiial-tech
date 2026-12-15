import { ADMIN_PERMISSION_DEFINITIONS, ADMIN_ROLE_DEFINITIONS } from "@imperiial/types";
import type { Database } from "./index";
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
} from "./schema";

/** Idempotently creates missing system roles, permissions, and their initial grants. */
export async function seedAdminRbac(database: Database): Promise<void> {
  await database.insert(adminRoles).values(ADMIN_ROLE_DEFINITIONS.map((role) => ({
      key: role.key,
      name: role.name,
      description: role.description,
      isSystem: true,
  }))).onConflictDoNothing({ target: adminRoles.key });

  await database.insert(adminPermissions).values([...ADMIN_PERMISSION_DEFINITIONS])
    .onConflictDoNothing({ target: adminPermissions.key });

  const roles = await database.select({ id: adminRoles.id, key: adminRoles.key }).from(adminRoles);
  const permissions = await database.select({ id: adminPermissions.id, key: adminPermissions.key }).from(adminPermissions);
  const roleIds = new Map(roles.map((role) => [role.key, role.id]));
  const permissionIds = new Map(permissions.map((permission) => [permission.key, permission.id]));

  const grants: Array<{ roleId: string; permissionId: string }> = [];
  for (const definition of ADMIN_ROLE_DEFINITIONS) {
    const roleId = roleIds.get(definition.key);
    if (!roleId) throw new Error(`Unable to load the ${definition.key} role after seeding.`);

    for (const permissionKey of definition.permissions) {
      const permissionId = permissionIds.get(permissionKey);
      if (!permissionId) throw new Error(`Unable to load permission ${permissionKey} after seeding.`);
      grants.push({ roleId, permissionId });
    }
  }

  await database.insert(adminRolePermissions).values(grants).onConflictDoNothing();
  if (!roleIds.has("SUPER_ADMIN")) throw new Error("SUPER_ADMIN role was not created.");
}
