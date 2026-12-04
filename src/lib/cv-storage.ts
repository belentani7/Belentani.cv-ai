import { cvDraftSchema, MAX_CV_FILE_BYTES } from '@/lib/cv-file';
import {
  cifrarTextoAes256Gcm,
  decifrarEnvelopeAes256Gcm,
  ITERACOES_PBKDF2_PADRAO,
  validarEstruturaEnvelopeAes256,
} from '@/lib/cv-crypto-aes256';

export const CV_STORAGE_KEY = 'belentani-cv-studio:cv:v1';
export const CV_ENCRYPTED_STORAGE_KEY = 'belentani-cv-studio:cv:aes256:v1';
export const LEGACY_CV_STORAGE_KEY = 'manos-abiertas-cv';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // In restricted/private browser contexts even accessing localStorage may throw.
    return null;
  }
}

export function readCvDraft<T = Record<string, unknown>>(storage: StorageLike | null = browserStorage()): T | null {
  if (!storage) return null;

  try {
    const stored = storage.getItem(CV_STORAGE_KEY) ?? storage.getItem(LEGACY_CV_STORAGE_KEY);
    if (!stored || new TextEncoder().encode(stored).byteLength > MAX_CV_FILE_BYTES) return null;
    const result = cvDraftSchema.safeParse(JSON.parse(stored));
    return result.success ? result.data as T : null;
  } catch {
    return null;
  }
}

export function saveCvDraft(
  data: Record<string, unknown>,
  storage: StorageLike | null = browserStorage(),
  savedAt = new Date(),
): Date | null {
  if (!storage) return null;

  try {
    // Never persist a draft that the same reader will later reject.
    const validated = cvDraftSchema.safeParse({ ...data, savedAt: savedAt.toISOString() });
    if (!validated.success) return null;
    const serialized = JSON.stringify(validated.data);
    if (new TextEncoder().encode(serialized).byteLength > MAX_CV_FILE_BYTES) return null;
    storage.setItem(CV_STORAGE_KEY, serialized);
    return savedAt;
  } catch {
    return null;
  }
}

/**
 * Persiste o rascunho validado em cofre local cifrado com AES-256-GCM (PBKDF2-SHA-256)
 * e neutraliza qualquer cópia em texto claro no namespace ativo.
 */
export async function saveEncryptedCvDraft(
  data: Record<string, unknown>,
  passphrase: string,
  storage: StorageLike | null = browserStorage(),
  savedAt = new Date(),
  iterations = ITERACOES_PBKDF2_PADRAO,
): Promise<Date | null> {
  if (!storage) return null;
  try {
    const validated = cvDraftSchema.safeParse({ ...data, savedAt: savedAt.toISOString() });
    if (!validated.success) return null;
    const serialized = JSON.stringify(validated.data);
    if (new TextEncoder().encode(serialized).byteLength > MAX_CV_FILE_BYTES) return null;
    const envelope = await cifrarTextoAes256Gcm(serialized, passphrase, iterations);
    storage.setItem(CV_ENCRYPTED_STORAGE_KEY, JSON.stringify(envelope));
    storage.setItem(CV_STORAGE_KEY, 'null');
    return savedAt;
  } catch {
    return null;
  }
}

/**
 * Lê e autentica o rascunho cifrado com AES-256-GCM a partir do armazenamento local.
 */
export async function readEncryptedCvDraft<T = Record<string, unknown>>(
  passphrase: string,
  storage: StorageLike | null = browserStorage(),
): Promise<T | null> {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CV_ENCRYPTED_STORAGE_KEY);
    if (!raw || new TextEncoder().encode(raw).byteLength > MAX_CV_FILE_BYTES * 2) return null;
    const parsedEnvelope = JSON.parse(raw);
    if (!validarEstruturaEnvelopeAes256(parsedEnvelope)) return null;
    const decryptedJson = await decifrarEnvelopeAes256Gcm(parsedEnvelope, passphrase);
    const validated = cvDraftSchema.safeParse(JSON.parse(decryptedJson));
    return validated.success ? (validated.data as T) : null;
  } catch {
    return null;
  }
}

export function clearCvDraft(storage: StorageLike | null = browserStorage()): boolean {
  if (!storage) return false;
  try {
    // A tombstone prevents an old Manos Abiertas draft from reappearing after deletion.
    // It contains no personal data and can be replaced by the next save.
    storage.setItem(CV_STORAGE_KEY, 'null');
    storage.removeItem(CV_ENCRYPTED_STORAGE_KEY);
    return true;
  } catch {
    // Storage may be unavailable or restricted by the browser.
    return false;
  }
}
