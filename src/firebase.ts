/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, getDocFromServer, collection, addDoc, onSnapshot } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. The client is offline.');
    }
    return false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export async function signInWithGooglePopup() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithFirebaseEmail(email: string, password: string) {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function registerOrSignInStudentFirebase(email: string, password: string) {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
  } catch {
    const created = await createUserWithEmailAndPassword(auth, email, password);
    return created.user;
  }
}

export async function updateCurrentStudentFirebasePassword(newPassword: string) {
  if (auth.currentUser) {
    await updatePassword(auth.currentUser, newPassword);
  }
}

export async function sendFirebasePasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email);
}

export async function signOutFirebase() {
  try {
    await signOut(auth);
  } catch (e) {
    console.warn('Sign out error:', e);
  }
}

export async function writeAuditLogToFirestore(entry: {
  id: string;
  timestamp: string;
  actor_name: string;
  actor_role: string;
  actor_id: string;
  action_type?: string;
  action: string;
  module: string;
  target_collection?: string;
  target_id: string;
  target_reference?: string;
  details?: string;
  severity: 'info' | 'warning' | 'critical';
  reason?: string;
  old_value?: string;
  new_value?: string;
  field_diffs?: { field: string; old_value: string; new_value: string }[];
  integrity_hash?: string;
}) {
  if (!auth.currentUser) return;
  try {
    const cleanPayload = Object.fromEntries(
      Object.entries(entry).filter(([, v]) => v !== undefined)
    );
    await setDoc(doc(db, 'audit_logs', entry.id), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `audit_logs/${entry.id}`);
  }
}

export async function persistEntityMutationToFirestore(
  collectionName: string,
  docId: string,
  payload: Record<string, any>
) {
  if (!auth.currentUser || !docId) return;
  try {
    const cleanPayload = Object.fromEntries(
      Object.entries(payload).filter(([, v]) => v !== undefined)
    );
    await setDoc(doc(db, collectionName, docId), cleanPayload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${collectionName}/${docId}`);
  }
}

export async function writeFeatureConfigToFirestore(
  flags: Record<string, any>,
  auditEntry?: Record<string, any>
) {
  if (!auth.currentUser) return;
  try {
    await setDoc(
      doc(db, 'feature_control_config', 'global_matrix'),
      {
        updatedAt: new Date().toISOString(),
        updatedBy: auth.currentUser.email || auth.currentUser.uid,
        flags,
      },
      { merge: true }
    );
    if (auditEntry && auditEntry.id) {
      await setDoc(doc(db, 'feature_audit_logs', auditEntry.id), auditEntry);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'feature_control_config/global_matrix');
  }
}

export { doc, setDoc, getDoc, collection, addDoc, onSnapshot };
