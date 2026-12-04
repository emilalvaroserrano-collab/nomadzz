import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";
import { get, getDatabase, onValue, ref, remove, set, type Database, type Unsubscribe } from "firebase/database";
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCm9fMcbhiPwy7xmZCjO8V83uaZNScES64",
  authDomain: "beatrice-os.firebaseapp.com",
  databaseURL: "https://beatrice-os-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "beatrice-os",
  storageBucket: "beatrice-os.firebasestorage.app",
  messagingSenderId: "112636717363",
  appId: "1:112636717363:web:202bf0eb68ed80acb93646",
  measurementId: "G-Q82BHFCNZT",
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let database: Database | null = null;
let storage: FirebaseStorage | null = null;

export function firebaseEnabled() {
  return typeof window !== "undefined";
}

function client() {
  if (!firebaseEnabled()) return null;
  if (!app) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    database = getDatabase(app);
    storage = getStorage(app);
    void isSupported().then((ok) => {
      if (ok && app) getAnalytics(app);
    });
  }
  return { auth: auth!, db: database!, storage: storage! };
}

export function firebaseAuth() {
  return client()?.auth ?? null;
}

export function firebaseDatabase() {
  return client()?.db ?? null;
}

let pendingWrites = 0;

export function cloudWritesInFlight() {
  return pendingWrites;
}

export async function saveProject(uid: string, project: { id: string }) {
  const db = firebaseDatabase();
  if (!db) return;
  pendingWrites += 1;
  try {
    const payload = JSON.parse(JSON.stringify({ ...project, updatedAt: new Date().toISOString() })) as {
      id: string;
    };
    await set(ref(db, `users/${uid}/projects/${project.id}`), payload);
  } finally {
    pendingWrites -= 1;
  }
}

export async function deleteProject(uid: string, id: string) {
  const db = firebaseDatabase();
  if (!db) return;
  pendingWrites += 1;
  try {
    await remove(ref(db, `users/${uid}/projects/${id}`));
  } finally {
    pendingWrites -= 1;
  }
}

export type SavedImage = {
  id: string;
  prompt: string;
  url: string;
  aspectRatio: string;
  createdAt: string;
};

export async function saveImage(uid: string, image: SavedImage) {
  const db = firebaseDatabase();
  if (!db) return;
  pendingWrites += 1;
  try {
    await set(ref(db, `users/${uid}/images/${image.id}`), image);
  } finally {
    pendingWrites -= 1;
  }
}

export function watchImages(uid: string, onImages: (images: SavedImage[]) => void): Unsubscribe | void {
  const db = firebaseDatabase();
  if (!db) return;
  return onValue(ref(db, `users/${uid}/images`), (snapshot) => {
    const value = (snapshot.val() ?? {}) as Record<string, SavedImage>;
    onImages(Object.values(value).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
  });
}

export async function storageFileUrl(path: string) {
  const bucket = client()?.storage;
  if (!bucket) throw new Error("Storage is only available in the browser.");
  return getDownloadURL(storageRef(bucket, path));
}

export async function uploadGeneratedImage(uid: string, id: string, file: Blob, contentType: string) {
  const bucket = client()?.storage;
  if (!bucket) throw new Error("Storage is only available in the browser.");
  const stored = storageRef(bucket, `users/${uid}/images/${id}`);
  await uploadBytes(stored, file, { contentType: contentType || "image/jpeg" });
  return getDownloadURL(stored);
}

export async function saveIntegration(uid: string, name: "gemini" | "higgsfield" | "cartesia", apiKey: string) {
  const db = firebaseDatabase();
  if (!db) return;
  await set(ref(db, `users/${uid}/integrations/${name}`), {
    apiKey,
    updatedAt: new Date().toISOString(),
  });
}

export async function clearIntegration(uid: string, name: "gemini" | "higgsfield" | "cartesia") {
  const db = firebaseDatabase();
  if (!db) return;
  await remove(ref(db, `users/${uid}/integrations/${name}`));
}

export async function readIntegrations(uid: string) {
  const db = firebaseDatabase();
  if (!db) return null;
  const snapshot = await get(ref(db, `users/${uid}/integrations`));
  return (snapshot.val() as Record<string, { apiKey?: string }> | null) ?? null;
}

export async function uploadReference(uid: string, file: File) {
  const bucket = client()?.storage;
  if (!bucket) throw new Error("Storage is only available in the browser.");
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80);
  const path = `users/${uid}/references/${Date.now()}-${safe}`;
  const stored = storageRef(bucket, path);
  await uploadBytes(stored, file, { contentType: file.type || "application/octet-stream" });
  return getDownloadURL(stored);
}

export async function signInWithEmail(email: string, password: string) {
  const auth = firebaseAuth();
  if (!auth) throw new Error("Sign-in is only available in the browser.");
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string) {
  const auth = firebaseAuth();
  if (!auth) throw new Error("Sign-up is only available in the browser.");
  await createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function signInWithGoogle() {
  const auth = firebaseAuth();
  if (!auth) throw new Error("Google sign-in is only available in the browser.");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(auth, provider);
}

export async function signOutAccount() {
  const auth = firebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

export function authErrorMessage(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "That email or password is not right.";
  }
  if (code === "auth/email-already-in-use") return "An account already uses that email. Sign in instead.";
  if (code === "auth/invalid-email") return "Enter a valid email address.";
  if (code === "auth/weak-password") return "Use at least 6 characters.";
  if (code === "auth/unauthorized-domain") {
    return "Google sign-in is not allowed on this domain yet. Add the domain in Firebase Authentication, or use email.";
  }
  if (code === "auth/popup-blocked" || code === "auth/popup-closed-by-user") {
    return "The Google window did not finish. Allow popups, or sign in with email.";
  }
  if (code === "auth/operation-not-allowed") return "This sign-in method is turned off in the Firebase project.";
  if (code === "PERMISSION_DENIED" || /permission_denied/i.test(error instanceof Error ? error.message : "")) {
    return "Firebase refused the save. Allow each signed-in user to read and write only their own data.";
  }
  return error instanceof Error ? error.message : "Something went wrong with the account.";
}
