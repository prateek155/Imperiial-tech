import { createRemoteJWKSet, jwtVerify } from "jose";

const firebaseJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export type FirebaseIdentity = {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
};

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
): Promise<FirebaseIdentity> {
  if (!projectId.trim()) {
    throw new Error("FIREBASE_PROJECT_ID is required.");
  }

  const { payload } = await jwtVerify(token, firebaseJwks, {
    algorithms: ["RS256"],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  });

  const now = Math.floor(Date.now() / 1000);
  const issuedAt = payload.iat;
  const authenticatedAt = payload.auth_time;
  if (
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    typeof payload.email !== "string" ||
    typeof issuedAt !== "number" ||
    issuedAt > now + 5 ||
    now - issuedAt > 60 * 60 + 5 ||
    typeof authenticatedAt !== "number" ||
    authenticatedAt > now + 5
  ) {
    throw new Error("The Firebase ID token is missing required identity claims.");
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true,
    displayName: typeof payload.name === "string" ? payload.name : null,
  };
}
