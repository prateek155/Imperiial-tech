"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import {
  inMemoryPersistence,
  getAuth,
  initializeAuth,
  type Auth,
} from "firebase/auth";

let auth: Auth | null = null;

export function getAdminFirebaseAuth(): Auth {
  if (auth) return auth;

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

  if (!apiKey?.trim() || !authDomain?.trim() || !projectId?.trim() || !appId?.trim()) {
    throw new Error("Firebase admin sign-in is not configured for this environment.");
  }

  const config = { apiKey, authDomain, projectId, appId };
  const app = getApps().length > 0 ? getApp() : initializeApp(config);
  try {
    auth = initializeAuth(app, { persistence: inMemoryPersistence });
  } catch {
    // Next development hot reload can retain the already initialized Auth instance.
    auth = getAuth(app);
  }

  return auth;
}
