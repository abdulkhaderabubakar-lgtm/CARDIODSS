import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  CaseProgressNote,
  CloudPatientCase,
  NoteCategory,
  PatientFeatures,
  RiskTier,
} from './types/clinical.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutClinician(): Promise<void> {
  await signOut(auth);
}

function clamp(val: number, min: number, max: number): number {
  const n = Number(val);
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizePatientMap(p: PatientFeatures): PatientFeatures {
  return {
    male: p.male === 1 ? 1 : 0,
    age: clamp(Math.round(p.age), 18, 120),
    education: clamp(Math.round(p.education), 1, 4),
    currentSmoker: p.currentSmoker === 1 ? 1 : 0,
    cigsPerDay: clamp(Math.round(p.cigsPerDay), 0, 100),
    BPMeds: p.BPMeds === 1 ? 1 : 0,
    prevalentStroke: p.prevalentStroke === 1 ? 1 : 0,
    prevalentHyp: p.prevalentHyp === 1 ? 1 : 0,
    diabetes: p.diabetes === 1 ? 1 : 0,
    totChol: clamp(Math.round(p.totChol), 50, 800),
    sysBP: clamp(Math.round(p.sysBP), 60, 300),
    diaBP: clamp(Math.round(p.diaBP), 30, 200),
    BMI: Number(clamp(p.BMI, 10, 80).toFixed(1)),
    heartRate: clamp(Math.round(p.heartRate), 30, 220),
    glucose: clamp(Math.round(p.glucose), 20, 800),
  };
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export async function savePatientCaseToCloud(input: {
  label: string;
  patient: PatientFeatures;
  probability: number;
  riskTier: RiskTier;
  topDriverSummary: string;
  clinicianNote: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google to save cases to cloud history.');
  }
  const caseId = `case_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `patientCases/${caseId}`;
  try {
    await setDoc(doc(db, 'patientCases', caseId), {
      ownerId: uid,
      label: input.label.trim().slice(0, 100) || 'Patient Case',
      patient: sanitizePatientMap(input.patient),
      probability: clamp(input.probability, 0, 1),
      riskTier: input.riskTier,
      topDriverSummary: input.topDriverSummary.trim().slice(0, 240),
      clinicianNote: input.clinicianNote.trim().slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return caseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCaseClinicianNote(
  caseId: string,
  clinicianNote: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `patientCases/${caseId}`;
  try {
    await updateDoc(doc(db, 'patientCases', caseId), {
      clinicianNote: clinicianNote.trim().slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPatientCase(caseId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const notesPath = `patientCases/${caseId}/notes`;
  try {
    // Delete child progress notes first so no orphaned records remain
    const notesQuery = query(
      collection(db, notesPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const notesSnap = await getDocs(notesQuery);
    await Promise.all(
      notesSnap.docs.map((d) => deleteDoc(doc(db, notesPath, d.id)))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, notesPath);
  }

  const casePath = `patientCases/${caseId}`;
  try {
    await deleteDoc(doc(db, 'patientCases', caseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, casePath);
  }
}

export function subscribeToCloudCases(
  uid: string,
  onCases: (cases: CloudPatientCase[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'patientCases';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: CloudPatientCase[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          label: String(data.label ?? 'Patient Case'),
          patient: data.patient as PatientFeatures,
          probability: Number(data.probability ?? 0),
          riskTier: data.riskTier as RiskTier,
          topDriverSummary: String(data.topDriverSummary ?? ''),
          clinicianNote: String(data.clinicianNote ?? ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onCases(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addCaseProgressNote(input: {
  caseId: string;
  category: NoteCategory;
  content: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google to add clinical notes.');
  }
  const cleanContent = input.content.trim().slice(0, 1500);
  if (!cleanContent) {
    throw new Error('Progress note cannot be empty.');
  }
  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `patientCases/${input.caseId}/notes/${noteId}`;
  try {
    await setDoc(doc(db, 'patientCases', input.caseId, 'notes', noteId), {
      ownerId: uid,
      caseId: input.caseId,
      category: input.category,
      content: cleanContent,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCaseProgressNote(
  caseId: string,
  noteId: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `patientCases/${caseId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'patientCases', caseId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToCaseNotes(
  uid: string,
  caseId: string,
  onNotes: (notes: CaseProgressNote[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `patientCases/${caseId}/notes`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: CaseProgressNote[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          caseId: String(data.caseId ?? caseId),
          category: data.category as NoteCategory,
          content: String(data.content ?? ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onNotes(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
