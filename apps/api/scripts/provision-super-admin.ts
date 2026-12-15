import { createInterface, emitKeypressEvents } from "node:readline";
import { stdin, stdout } from "node:process";
import { and, eq } from "drizzle-orm";
import {
  adminAuditLogs,
  adminRoles,
  adminUserRoles,
  adminUsers,
  createDatabase,
  seedAdminRbac,
} from "@imperiial/database";
import { verifyFirebaseIdToken } from "../src/lib/firebase-token";

function askLine(question: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => readline.question(question, (answer) => {
    readline.close();
    resolve(answer.trim());
  }));
}

function askPassword(): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Run this provisioning command in an interactive terminal so the password can stay hidden.");
  }

  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  stdout.write("Firebase password (input hidden): ");

  return new Promise((resolve, reject) => {
    let password = "";
    const finish = (error?: Error) => {
      stdin.off("keypress", onKeypress);
      stdin.setRawMode(false);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(password);
    };
    const onKeypress = (input: string, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === "c") {
        finish(new Error("Provisioning cancelled."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
      } else if (key.name === "backspace") {
        password = password.slice(0, -1);
        stdout.write("\b \b");
      } else if (input && !key.ctrl) {
        password += input;
        stdout.write("*");
      }
    };
    stdin.on("keypress", onKeypress);
  });
}

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!projectId || !apiKey || !databaseUrl) {
    throw new Error("Set FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY, and DATABASE_URL for this terminal session.");
  }

  console.log("Imperiial.tech one-time Super Admin provisioning");
  console.log("The account must already exist in Firebase and have a verified email address.");
  const email = await askLine("Firebase admin email: ");
  if (!email || !email.includes("@")) throw new Error("Enter a valid Firebase account email.");
  const password = await askPassword();
  if (!password) throw new Error("The Firebase password cannot be empty.");

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!response.ok) throw new Error("Firebase could not verify this account. Check the credentials and email verification status.");
  const tokenResult = await response.json() as { idToken?: unknown };
  if (typeof tokenResult.idToken !== "string") throw new Error("Firebase did not return a valid identity token.");

  const identity = await verifyFirebaseIdToken(tokenResult.idToken, projectId);
  if (!identity.emailVerified || identity.email !== email.toLowerCase()) {
    throw new Error("The Firebase account email must be verified and match the address entered.");
  }

  const database = createDatabase(databaseUrl);
  await seedAdminRbac(database);
  const [role] = await database.select({ id: adminRoles.id })
    .from(adminRoles)
    .where(eq(adminRoles.key, "SUPER_ADMIN"))
    .limit(1);
  if (!role) throw new Error("SUPER_ADMIN role is missing. Run the database migrations first.");

  let [admin] = await database.select({
    id: adminUsers.id,
    firebaseUid: adminUsers.firebaseUid,
    email: adminUsers.email,
    status: adminUsers.status,
    isInitialSuperAdmin: adminUsers.isInitialSuperAdmin,
  }).from(adminUsers).where(eq(adminUsers.isInitialSuperAdmin, true)).limit(1);

  if (admin && (admin.firebaseUid !== identity.uid || admin.email !== identity.email)) {
    throw new Error("An initial Super Admin is already provisioned. No account was changed.");
  }

  if (!admin) {
    const [existingAccount] = await database.select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.firebaseUid, identity.uid))
      .limit(1);
    if (existingAccount) throw new Error("This Firebase account is already registered as an admin.");

    const [createdAdmin] = await database.insert(adminUsers).values({
      firebaseUid: identity.uid,
      email: identity.email,
      displayName: identity.displayName,
      isInitialSuperAdmin: true,
    }).onConflictDoNothing().returning({
      id: adminUsers.id,
      firebaseUid: adminUsers.firebaseUid,
      email: adminUsers.email,
      status: adminUsers.status,
      isInitialSuperAdmin: adminUsers.isInitialSuperAdmin,
    });
    admin = createdAdmin;
  }

  if (!admin || admin.status !== "ACTIVE" || !admin.isInitialSuperAdmin) {
    throw new Error("The initial Super Admin could not be provisioned. Review the existing admin record.");
  }

  await database.insert(adminUserRoles).values({ adminUserId: admin.id, roleId: role.id }).onConflictDoNothing();
  const [assignment] = await database.select({ adminUserId: adminUserRoles.adminUserId })
    .from(adminUserRoles)
    .where(and(
      eq(adminUserRoles.adminUserId, admin.id),
      eq(adminUserRoles.roleId, role.id),
    ))
    .limit(1);
  if (!assignment) throw new Error("The initial Super Admin role could not be assigned.");

  await database.insert(adminAuditLogs).values({
    adminUserId: admin.id,
    event: "provision.initial-super-admin",
    resource: "admin-user",
    resourceId: admin.id,
    outcome: "SUCCESS",
  });

  console.log(`Super Admin access is ready for ${identity.email}.`);
  console.log("The Firebase password and identity token were not stored in the database.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Super Admin provisioning failed.");
  process.exitCode = 1;
});
