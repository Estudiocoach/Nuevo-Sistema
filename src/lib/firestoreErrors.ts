import { toast } from 'sonner';
import { auth } from '../services/firebase';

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

let hasShownQuotaError = false;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errMessage = error instanceof Error ? error.message : String(error);
  const isQuotaExceeded =
    errMessage.includes('quota') ||
    errMessage.includes('Quota') ||
    errMessage.includes('resource-exhausted') ||
    errMessage.includes('8 RESOURCE_EXHAUSTED') ||
    errMessage.includes('Quota limit exceeded');

  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };

  if (isQuotaExceeded) {
    if (operationType === OperationType.GET) {
      console.warn(`Firestore GET quota reached for [${path}]. Using local storage fallback.`);
      return;
    }
    if (!hasShownQuotaError) {
      toast.error('Límite de cuota diaria de base de datos alcanzado. Usando modo local.', {
        duration: 8000,
      });
      hasShownQuotaError = true;
    }
    return;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));

  if (
    operationType === OperationType.WRITE ||
    operationType === OperationType.UPDATE ||
    operationType === OperationType.CREATE ||
    operationType === OperationType.DELETE
  ) {
    toast.error('Error al guardar datos. Revisa tu conexión.');
  }
}

export const cleanObject = (obj: Record<string, unknown> | unknown[] | unknown): any => {
  if (Array.isArray(obj)) return obj.map((item) => cleanObject(item));
  if (obj !== null && typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    Object.keys(obj as Record<string, unknown>).forEach((key) => {
      const value = (obj as Record<string, unknown>)[key];
      if (value !== undefined) {
        cleaned[key] = cleanObject(value);
      }
    });
    return cleaned;
  }
  return obj;
};
