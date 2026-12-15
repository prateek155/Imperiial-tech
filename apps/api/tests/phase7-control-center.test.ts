import assert from "node:assert/strict";
import test from "node:test";
import app from "../src/index";
import { mediaUploadSchema, verifyMediaSignature } from "../src/routes/cms";
import { ownerBuildingSchema, ownerStartupSchema } from "../src/routes/owner-portal";
import { fallbackCitySnapshot } from "../src/routes/startups";

test("Phase 7 admin routes reject unauthenticated access and unverified mutations", async () => {
  const overview = await app.request("http://localhost/api/v1/admin/city/overview");
  assert.equal(overview.status, 401);

  const users = await app.request("http://localhost/api/v1/admin/system/users");
  assert.equal(users.status, 401);

  const startupsList = await app.request("http://localhost/api/v1/admin/startups");
  assert.equal(startupsList.status, 401);

  const unverifiedMutation = await app.request("http://localhost/api/v1/admin/city/districts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "test", name: "Test", industry: "Technology" }),
  });
  assert.equal(unverifiedMutation.status, 403);
});

test("Owner portal enforces authentication, origin headers, and anti-mass-assignment", async () => {
  const unauthStartup = await app.request("http://localhost/api/v1/owner/startup");
  assert.equal(unauthStartup.status, 401);

  const missingHeaderMutation = await app.request("http://localhost/api/v1/owner/startup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(missingHeaderMutation.status, 403);

  const privilegeEscalationAttempt = ownerStartupSchema.safeParse({
    name: "Nova Labs",
    slug: "nova-labs",
    tagline: "Building developer infrastructure",
    industry: "Technology",
    isPublished: true,
    applicationStatus: "APPROVED",
    verified: true,
  });
  assert.equal(privilegeEscalationAttempt.success, false);

  const plotTamperAttempt = ownerBuildingSchema.safeParse({
    nameboardText: "Nova Labs",
    plotId: "00000000-0000-0000-0000-000000000000",
    isPublished: true,
  });
  assert.equal(plotTamperAttempt.success, false);

  const validOwnerSubmission = ownerStartupSchema.safeParse({
    name: "Nova Labs",
    slug: "nova-labs",
    tagline: "Building developer infrastructure",
    industry: "Technology",
  });
  assert.equal(validOwnerSubmission.success, true);
});

test("Public city snapshot endpoint exposes safe fallback structure with zero private owner fields", async () => {
  const response = await app.request(
    "http://localhost/api/v1/public/startups/city",
    {},
    { PUBLIC_WEB_ORIGIN: "http://localhost:3000" },
  );
  assert.equal(response.status, 200);
  const body = await response.json() as { success: boolean; data: ReturnType<typeof fallbackCitySnapshot> };
  assert.equal(body.success, true);
  assert.equal(body.data.districts.length, 6);
  assert.equal(body.data.roads.length, 3);
  assert.equal(body.data.templates.length, 5);
  assert.deepEqual(body.data.buildings, []);
});

test("Media validation supports images and GLB/GLTF 3D assets while blocking executables and oversize files", () => {
  const glbUpload = mediaUploadSchema.safeParse({
    filename: "tower.glb",
    mimeType: "model/gltf-binary",
    sizeBytes: 15 * 1024 * 1024,
    category: "building_model",
  });
  assert.equal(glbUpload.success, true);

  const oversizeImage = mediaUploadSchema.safeParse({
    filename: "banner.png",
    mimeType: "image/png",
    sizeBytes: 12 * 1024 * 1024,
  });
  assert.equal(oversizeImage.success, false);

  const svgRejected = mediaUploadSchema.safeParse({
    filename: "script.svg",
    mimeType: "image/svg+xml",
    sizeBytes: 1024,
  });
  assert.equal(svgRejected.success, false);

  assert.equal(verifyMediaSignature("model/gltf-binary", new Uint8Array([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00])), true);
  assert.equal(verifyMediaSignature("model/gltf-binary", new Uint8Array([0x4d, 0x5a, 0x90, 0x00])), false);
  assert.equal(verifyMediaSignature("model/gltf+json", new TextEncoder().encode("{\"asset\":{\"version\":\"2.0\"}}")), true);
});
