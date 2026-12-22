import admin from "firebase-admin";
import { env } from "./env.js";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY,
    }),
  });
}

export const db = admin.firestore();
export const { FieldValue, FieldPath, Timestamp } = admin.firestore;

export const movies = () => db.collection("movies");
export const shows = () => db.collection("shows");
export const bookings = () => db.collection("bookings");
export const favorites = () => db.collection("favorites");
export const waitlist = () => db.collection("waitlist");
export const adminUsers = () => db.collection("adminUsers");

export async function connectDb() {
  await db.listCollections();
  console.log("[db] Firestore ready");
}
