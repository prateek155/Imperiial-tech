import assert from "node:assert/strict";
import test from "node:test";
import { getWebSecurityHeaders, buildContentSecurityPolicy } from "../src/lib/security-headers";
import { safeCmsHref } from "../src/lib/public-cms";
import { isSupportedModelUrl } from "../src/data/startup-city";

test("Security headers enforce CSP, frame, MIME, referrer, and HSTS protections", () => {
  const headers = getWebSecurityHeaders();
  const map = new Map(headers.map((entry) => [entry.key, entry.value]));

  assert.equal(map.get("X-Frame-Options"), "DENY");
  assert.equal(map.get("X-Content-Type-Options"), "nosniff");
  assert.equal(map.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.ok(map.get("Strict-Transport-Security")?.includes("max-age=31536000"));
  assert.ok(map.get("Permissions-Policy")?.includes("camera=()"));

  const csp = buildContentSecurityPolicy();
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("https://identitytoolkit.googleapis.com"));
  assert.ok(csp.includes("blob:"));
});

test("safeCmsHref permits safe site paths and https URLs while rejecting unsafe schemes", () => {
  assert.equal(safeCmsHref("/services/cloud"), "/services/cloud");
  assert.equal(safeCmsHref("https://imperiial.tech/assets/hero.png"), "https://imperiial.tech/assets/hero.png");

  assert.equal(safeCmsHref("mailto:hello@imperiial.tech"), null);
  assert.equal(safeCmsHref("javascript:alert(1)"), null);
  assert.equal(safeCmsHref("data:image/svg+xml,<svg/>"), null);
  assert.equal(safeCmsHref("http://insecure.example/img.png"), null);
  assert.equal(safeCmsHref("//evil.example/payload.png"), null);
  assert.equal(safeCmsHref(null), null);
});

test("isSupportedModelUrl allows safe .glb/.gltf URLs and falls back on unsafe or unsupported URLs", () => {
  assert.equal(isSupportedModelUrl("/assets/city-landmark.glb"), true);
  assert.equal(isSupportedModelUrl("https://cdn.imperiial.tech/buildings/tower.gltf?v=2"), true);

  assert.equal(isSupportedModelUrl("http://cdn.imperiial.tech/tower.glb"), false);
  assert.equal(isSupportedModelUrl("javascript:alert(1)//.glb"), false);
  assert.equal(isSupportedModelUrl("https://cdn.imperiial.tech/image.png"), false);
  assert.equal(isSupportedModelUrl(null), false);
});
