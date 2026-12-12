// Firebase Auth + Firestore: saved plans (shareable by link) and chats. Rules: firestore.rules.
// The SDK loads only when a page saves or opens something, so the landing page stays light.
// A web app's Firebase config is public by design; Firestore rules decide what each visitor may do.
// Type-only imports are erased at build time, so they don't pull the SDK into the first page load.
import type * as FirestoreSdk from "firebase/firestore";
import type { DocumentData, Firestore } from "firebase/firestore";
import type { ChatPlan } from "../api/types";

const CONFIG = {
  apiKey: "AIzaSyCk2Ey5Pa-xT0vapqR25VP-vXssEngoboM",
  authDomain: "climate-plot-cb6ed.firebaseapp.com",
  projectId: "climate-plot-cb6ed",
  storageBucket: "climate-plot-cb6ed.firebasestorage.app",
  messagingSenderId: "502991607160",
  appId: "1:502991607160:web:422e8bafd1e67849b1248d",
};

let connection: Promise<{ fs: typeof FirestoreSdk; db: Firestore; uid: string }> | null = null;

/** Firestore plus this browser's anonymous user (created on first use, then remembered by Firebase). */
function connect() {
  connection ??= (async () => {
    const [{ initializeApp }, auth, fs] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
      import("firebase/firestore"),
    ]);
    const app = initializeApp(CONFIG);
    const users = auth.getAuth(app);
    await users.authStateReady();
    const user = users.currentUser ?? (await auth.signInAnonymously(users)).user;
    const db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true });
    return { fs, db, uid: user.uid };
  })();
  // A failed start (offline, blocked) shouldn't stick: the next call tries again.
  connection.catch(() => (connection = null));
  return connection;
}

export interface PlanSnapshot {
  /** The results page query, so the link reopens exactly this plan. */
  query: string;
  city: string;
  budget_pkr: number;
  design_key: string;
  monthly_bill_pkr: number;
  saving_pct: number;
}

export interface SavedPlan extends PlanSnapshot {
  id: string;
  createdAt: Date | null;
}

/** Saves a plan and returns its id; `/s/<id>` opens it for anyone. */
export async function savePlan(plan: PlanSnapshot): Promise<string> {
  const { fs, db, uid } = await connect();
  const ref = await fs.addDoc(fs.collection(db, "plans"), { ...plan, owner: uid, createdAt: fs.serverTimestamp() });
  return ref.id;
}

function toSaved(id: string, data: DocumentData): SavedPlan {
  return {
    id,
    query: data.query,
    city: data.city,
    budget_pkr: data.budget_pkr,
    design_key: data.design_key,
    monthly_bill_pkr: data.monthly_bill_pkr,
    saving_pct: data.saving_pct,
    createdAt: data.createdAt?.toDate() ?? null,
  };
}

export async function loadPlan(id: string): Promise<SavedPlan | null> {
  const { fs, db } = await connect();
  const snap = await fs.getDoc(fs.doc(db, "plans", id));
  return snap.exists() ? toSaved(snap.id, snap.data()) : null;
}

/** This browser's saved plans, newest first. */
export async function myPlans(): Promise<SavedPlan[]> {
  const { fs, db, uid } = await connect();
  const snap = await fs.getDocs(fs.query(fs.collection(db, "plans"), fs.where("owner", "==", uid)));
  // Sorted here: ordering in the query would need a composite index.
  return snap.docs
    .map((d) => toSaved(d.id, d.data()))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export interface StoredChat<M> {
  locale: "en" | "ur";
  plan: ChatPlan | null;
  messages: M[];
}

// Firestore rules cap a chat at 60 messages; older ones drop off.
const MAX_MESSAGES = 60;

export async function saveChat<M>(id: string, chat: StoredChat<M>): Promise<void> {
  const { fs, db, uid } = await connect();
  await fs.setDoc(fs.doc(db, "chats", id), {
    owner: uid,
    updatedAt: fs.serverTimestamp(),
    locale: chat.locale,
    plan: chat.plan,
    messages: chat.messages.slice(-MAX_MESSAGES),
  });
}

/** A chat this browser started, or null when it doesn't exist (or belongs to another browser). */
export async function loadChat<M>(id: string): Promise<StoredChat<M> | null> {
  const { fs, db } = await connect();
  try {
    const snap = await fs.getDoc(fs.doc(db, "chats", id));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { locale: data.locale, plan: data.plan ?? null, messages: data.messages ?? [] };
  } catch (err) {
    // The rules refuse a chat this browser doesn't own; that is "no chat", not an error.
    if (err instanceof Error && "code" in err && err.code === "permission-denied") return null;
    throw err;
  }
}

/** Full link for sharing a saved plan. */
export const shareLink = (id: string) => `${window.location.origin}/s/${id}`;
