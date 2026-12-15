import assert from "node:assert/strict";
import { test } from "node:test";
import { createR2PresignedUrl, encodeObjectKey, getPublicMediaUrl, getR2Config } from "../src/lib/r2";

test("R2 object keys encode segments without changing path boundaries", () => {
  assert.equal(encodeObjectKey("media/a name(1).jpg"), "media/a%20name%281%29.jpg");
});

test("R2 stays disabled until all required bindings use an HTTPS public URL", () => {
  assert.equal(getR2Config({}), null);
  assert.equal(getR2Config({
    R2_ACCOUNT_ID: "account",
    R2_ACCESS_KEY_ID: "key-id",
    R2_SECRET_ACCESS_KEY: "secret-value",
    R2_BUCKET_NAME: "bucket",
    R2_PUBLIC_BASE_URL: "http://media.example.test",
  }), null);
});

test("presigned uploads expire and keep the secret out of the browser URL", async () => {
  const config = {
    accountId: "account-id",
    accessKeyId: "public-access-key-id",
    secretAccessKey: "private-secret-value",
    bucket: "media bucket",
    publicBaseUrl: "https://media.example.test",
  };
  const signedUrl = await createR2PresignedUrl(config, "media/asset id.webp", "PUT", "image/webp", 600);
  const url = new URL(signedUrl);

  assert.equal(url.hostname, "account-id.r2.cloudflarestorage.com");
  assert.equal(url.pathname, "/media%20bucket/media/asset%20id.webp");
  assert.equal(url.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.equal(url.searchParams.get("X-Amz-Expires"), "600");
  assert.equal(url.searchParams.get("X-Amz-SignedHeaders"), "content-type;host");
  assert.match(url.searchParams.get("X-Amz-Signature") ?? "", /^[a-f0-9]{64}$/);
  assert.equal(signedUrl.includes(config.secretAccessKey), false);
});

test("public media URLs preserve folder structure while encoding unsafe characters", () => {
  const config = {
    accountId: "account-id",
    accessKeyId: "access-key-id",
    secretAccessKey: "private-secret-value",
    bucket: "media",
    publicBaseUrl: "https://cdn.example.test",
  };
  assert.equal(getPublicMediaUrl(config, "media/a b.webp"), "https://cdn.example.test/media/a%20b.webp");
});
