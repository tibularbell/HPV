import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_CLINIC_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  FIELD_LIMITS,
  type ClinicSettings,
  type FollowUpStatus,
  type LabResultStatus,
  type NotificationSettings,
  type NotificationSource,
  type ScreeningFormData,
  type ScreeningRecord,
  type StaffMember,
  type TeamNotification,
} from '../types/screening';
import { digitsOnly } from '../utils/thaiValidation';
import { db, handleFirestoreError, OperationType } from './firebase';

const BOOTSTRAP_ADMIN_EMAIL = 'tibularbell@gmail.com';
const SCREENINGS_COLLECTION = 'screenings';
const CLINIC_SETTINGS_PATH = 'settings/clinic';
const STAFF_COLLECTION = 'staff';
const NOTIFICATIONS_COLLECTION = 'notifications';
const NOTIFICATION_SETTINGS_PATH = 'adminSettings/notifications';

function clampStr(value: string, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function clampDateIso(value: string): string {
  const trimmed = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

function clampInt(value: number, min: number, max: number): number {
  const num = Math.round(Number(value) || 0);
  return Math.max(min, Math.min(max, num));
}

function sanitizeScreeningPayload(data: ScreeningFormData) {
  const neverPregnant = Boolean(data.neverPregnant);
  return {
    collectionMethod: data.collectionMethod === 'self' ? 'self' : 'staff',
    collectionDate: clampDateIso(data.collectionDate),
    authenCode: clampStr(data.authenCode, FIELD_LIMITS.authenCode),
    authenDate: clampDateIso(data.authenDate),
    clinicName: clampStr(data.clinicName, FIELD_LIMITS.clinicName),
    hn: clampStr(data.hn, FIELD_LIMITS.hn),
    staffStatus:
      data.staffStatus === 'authen_completed' || data.staffStatus === 'sent_to_lab'
        ? data.staffStatus
        : 'pending',
    nationalId: digitsOnly(data.nationalId).slice(0, 13),
    fullName: clampStr(data.fullName, FIELD_LIMITS.fullName),
    previousNameHistory: clampStr(data.previousNameHistory, FIELD_LIMITS.previousNameHistory),
    phone: clampStr(data.phone, FIELD_LIMITS.phone),
    address: clampStr(data.address, FIELD_LIMITS.address),
    neverPregnant,
    gravida: neverPregnant ? 0 : clampInt(data.gravida, 0, 30),
    para: neverPregnant ? 0 : clampInt(data.para, 0, 30),
    abortus: neverPregnant ? 0 : clampInt(data.abortus, 0, 30),
    living: neverPregnant ? 0 : clampInt(data.living, 0, 30),
    highRiskAge15To29: Boolean(data.highRiskAge15To29),
    lastChildAge: clampStr(data.lastChildAge, FIELD_LIMITS.lastChildAge),
    lmpDate: clampStr(data.lmpDate, FIELD_LIMITS.lmpDate),
    hormonalContraception: clampStr(
      data.hormonalContraception,
      FIELD_LIMITS.hormonalContraception,
    ),
    birthDate: clampDateIso(data.birthDate),
    age: clampInt(data.age, 0, 120),
    priorScreeningStatus:
      data.priorScreeningStatus === 'hpv_dna' || data.priorScreeningStatus === 'pap_smear'
        ? data.priorScreeningStatus
        : 'none',
    priorScreeningDate: clampStr(data.priorScreeningDate, FIELD_LIMITS.priorScreeningDate),
    priorScreeningDetails: clampStr(data.priorScreeningDetails, FIELD_LIMITS.priorScreeningDetails),
    patientSignatureStrokes: String(data.patientSignatureStrokes ?? '').slice(
      0,
      FIELD_LIMITS.signatureStrokes,
    ),
    staffSignatureStrokes: String(data.staffSignatureStrokes ?? '').slice(
      0,
      FIELD_LIMITS.signatureStrokes,
    ),
    patientSignedName: clampStr(data.patientSignedName, FIELD_LIMITS.signedName),
    staffSignedName: clampStr(data.staffSignedName, FIELD_LIMITS.signedName),
    labResultStatus: (
      data.labResultStatus === 'negative' ||
      data.labResultStatus === 'positive' ||
      data.labResultStatus === 'unsatisfactory'
        ? data.labResultStatus
        : 'pending'
    ) as LabResultStatus,
    hpvGenotype:
      data.labResultStatus === 'positive'
        ? clampStr(data.hpvGenotype, FIELD_LIMITS.hpvGenotype)
        : '',
    labResultDate: clampDateIso(data.labResultDate),
    labResultNote: clampStr(data.labResultNote, FIELD_LIMITS.labResultNote),
    followUpStatus: (
      data.followUpStatus === 'pending_contact' ||
      data.followUpStatus === 'contacted' ||
      data.followUpStatus === 'unreachable'
        ? data.followUpStatus
        : 'not_required'
    ) as FollowUpStatus,
    colposcopyDate: clampDateIso(data.colposcopyDate),
    followUpNote: clampStr(data.followUpNote, FIELD_LIMITS.followUpNote),
  };
}

function generateScreeningDocId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `scr_${Date.now()}_${randomPart}`;
}

function mapDocToRecord(id: string, raw: Record<string, unknown>): ScreeningRecord {
  const createdAt = raw.createdAt instanceof Timestamp ? raw.createdAt.toMillis() : Date.now();
  const updatedAt = raw.updatedAt instanceof Timestamp ? raw.updatedAt.toMillis() : createdAt;
  return {
    id,
    collectionMethod: raw.collectionMethod === 'self' ? 'self' : 'staff',
    collectionDate: String(raw.collectionDate ?? ''),
    authenCode: String(raw.authenCode ?? ''),
    authenDate: String(raw.authenDate ?? ''),
    clinicName: String(raw.clinicName ?? ''),
    hn: String(raw.hn ?? ''),
    staffStatus:
      raw.staffStatus === 'authen_completed' || raw.staffStatus === 'sent_to_lab'
        ? raw.staffStatus
        : 'pending',
    nationalId: String(raw.nationalId ?? ''),
    fullName: String(raw.fullName ?? ''),
    previousNameHistory: String(raw.previousNameHistory ?? ''),
    phone: String(raw.phone ?? ''),
    address: String(raw.address ?? ''),
    neverPregnant: Boolean(raw.neverPregnant),
    gravida: Number(raw.gravida ?? 0),
    para: Number(raw.para ?? 0),
    abortus: Number(raw.abortus ?? 0),
    living: Number(raw.living ?? 0),
    highRiskAge15To29: Boolean(raw.highRiskAge15To29),
    lastChildAge: String(raw.lastChildAge ?? ''),
    lmpDate: String(raw.lmpDate ?? ''),
    hormonalContraception: String(raw.hormonalContraception ?? ''),
    birthDate: String(raw.birthDate ?? ''),
    age: Number(raw.age ?? 0),
    priorScreeningStatus:
      raw.priorScreeningStatus === 'hpv_dna' || raw.priorScreeningStatus === 'pap_smear'
        ? raw.priorScreeningStatus
        : 'none',
    priorScreeningDate: String(raw.priorScreeningDate ?? ''),
    priorScreeningDetails: String(raw.priorScreeningDetails ?? ''),
    patientSignatureStrokes: String(raw.patientSignatureStrokes ?? ''),
    staffSignatureStrokes: String(raw.staffSignatureStrokes ?? ''),
    patientSignedName: String(raw.patientSignedName ?? ''),
    staffSignedName: String(raw.staffSignedName ?? ''),
    labResultStatus:
      raw.labResultStatus === 'negative' ||
      raw.labResultStatus === 'positive' ||
      raw.labResultStatus === 'unsatisfactory'
        ? raw.labResultStatus
        : 'pending',
    hpvGenotype: String(raw.hpvGenotype ?? ''),
    labResultDate: String(raw.labResultDate ?? ''),
    labResultNote: String(raw.labResultNote ?? ''),
    followUpStatus:
      raw.followUpStatus === 'pending_contact' ||
      raw.followUpStatus === 'contacted' ||
      raw.followUpStatus === 'unreachable'
        ? raw.followUpStatus
        : 'not_required',
    colposcopyDate: String(raw.colposcopyDate ?? ''),
    followUpNote: String(raw.followUpNote ?? ''),
    submittedByUid: String(raw.submittedByUid ?? ''),
    createdAtMs: createdAt,
    updatedAtMs: updatedAt,
  };
}

export async function checkIsStaffAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return true;
  const staffPath = `${STAFF_COLLECTION}/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, STAFF_COLLECTION, user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, staffPath);
  }
}

function generateNotificationDocId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `ntf_${Date.now()}_${randomPart}`;
}

function buildNotificationMessage(clean: {
  fullName: string;
  collectionMethod: string;
  highRiskAge15To29: boolean;
  clinicName: string;
}, source: NotificationSource): string {
  const methodText = clean.collectionMethod === 'self' ? 'เก็บด้วยตนเอง' : 'โดยเจ้าหน้าที่';
  const sourcePrefix = source === 'public_form' ? 'ลงทะเบียนใหม่' : 'เจ้าหน้าที่บันทึก';
  const riskText = clean.highRiskAge15To29 ? ' (กลุ่มเสี่ยง 15–29 ปี)' : '';
  const clinicText = clean.clinicName ? ` · ${clean.clinicName}` : '';
  return clampStr(
    `${sourcePrefix}: ${clean.fullName} · ${methodText}${riskText}${clinicText}`,
    FIELD_LIMITS.notificationMessage,
  );
}

export async function createScreeningRecord(
  data: ScreeningFormData,
  currentUser: User | null,
  isAdmin: boolean,
): Promise<{ id: string; notificationId: string }> {
  const id = generateScreeningDocId();
  const notificationId = generateNotificationDocId();
  const docPath = `${SCREENINGS_COLLECTION}/${id}`;
  const clean = sanitizeScreeningPayload(data);

  const isStaffEntry = Boolean(currentUser && isAdmin);
  const notificationSource: NotificationSource = isStaffEntry ? 'staff_entry' : 'public_form';

  const payload = isStaffEntry && currentUser
    ? {
        ...clean,
        submittedByUid: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    : currentUser
      ? {
          ...clean,
          staffStatus: 'pending' as const,
          labResultStatus: 'pending' as const,
          hpvGenotype: '',
          labResultDate: '',
          labResultNote: '',
          followUpStatus: 'not_required' as const,
          colposcopyDate: '',
          followUpNote: '',
          submittedByUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      : {
          ...clean,
          collectionDate: '',
          authenCode: '',
          authenDate: '',
          staffStatus: 'pending' as const,
          staffSignatureStrokes: '',
          staffSignedName: '',
          labResultStatus: 'pending' as const,
          hpvGenotype: '',
          labResultDate: '',
          labResultNote: '',
          followUpStatus: 'not_required' as const,
          colposcopyDate: '',
          followUpNote: '',
          submittedByUid: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

  const notificationPayload = {
    screeningId: id,
    type: 'new_submission' as const,
    source: notificationSource,
    customerName: clean.fullName,
    clinicName: clean.clinicName,
    collectionMethod: clean.collectionMethod,
    highRiskFlag: clean.highRiskAge15To29,
    message: buildNotificationMessage(clean, notificationSource),
    isRead: false,
    readBy: '',
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, SCREENINGS_COLLECTION, id), payload);
    batch.set(doc(db, NOTIFICATIONS_COLLECTION, notificationId), notificationPayload);
    await batch.commit();
    return { id, notificationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchScreeningById(id: string): Promise<ScreeningRecord | null> {
  const cleanId = id.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) return null;
  const docPath = `${SCREENINGS_COLLECTION}/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, SCREENINGS_COLLECTION, cleanId));
    if (!snap.exists()) return null;
    return mapDocToRecord(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function updateScreeningRecord(
  id: string,
  data: ScreeningFormData,
  isAdmin: boolean,
): Promise<void> {
  const docPath = `${SCREENINGS_COLLECTION}/${id}`;
  const clean = sanitizeScreeningPayload(data);

  try {
    if (isAdmin) {
      await updateDoc(doc(db, SCREENINGS_COLLECTION, id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, SCREENINGS_COLLECTION, id), {
        phone: clean.phone,
        address: clean.address,
        previousNameHistory: clean.previousNameHistory,
        lmpDate: clean.lmpDate,
        hormonalContraception: clean.hormonalContraception,
        priorScreeningStatus: clean.priorScreeningStatus,
        priorScreeningDate: clean.priorScreeningDate,
        priorScreeningDetails: clean.priorScreeningDetails,
        patientSignatureStrokes: clean.patientSignatureStrokes,
        patientSignedName: clean.patientSignedName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateScreeningLabResult(
  id: string,
  labUpdate: {
    labResultStatus: LabResultStatus;
    hpvGenotype: string;
    labResultDate: string;
    labResultNote: string;
    followUpStatus: FollowUpStatus;
    colposcopyDate: string;
    followUpNote: string;
    markSentToLab?: boolean;
  },
): Promise<{
  labResultStatus: LabResultStatus;
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
  followUpStatus: FollowUpStatus;
  colposcopyDate: string;
  followUpNote: string;
}> {
  const docPath = `${SCREENINGS_COLLECTION}/${id}`;
  const labResultStatus: LabResultStatus =
    labUpdate.labResultStatus === 'negative' ||
    labUpdate.labResultStatus === 'positive' ||
    labUpdate.labResultStatus === 'unsatisfactory'
      ? labUpdate.labResultStatus
      : 'pending';
  const hpvGenotype =
    labResultStatus === 'positive'
      ? clampStr(labUpdate.hpvGenotype, FIELD_LIMITS.hpvGenotype)
      : '';
  const labResultDate = clampDateIso(labUpdate.labResultDate);
  const labResultNote = clampStr(labUpdate.labResultNote, FIELD_LIMITS.labResultNote);
  const rawFollowUp: FollowUpStatus =
    labUpdate.followUpStatus === 'pending_contact' ||
    labUpdate.followUpStatus === 'contacted' ||
    labUpdate.followUpStatus === 'unreachable'
      ? labUpdate.followUpStatus
      : 'not_required';
  const followUpStatus: FollowUpStatus =
    labResultStatus === 'positive' || labResultStatus === 'unsatisfactory'
      ? rawFollowUp
      : 'not_required';
  const colposcopyDate =
    labResultStatus === 'positive' ? clampDateIso(labUpdate.colposcopyDate) : '';
  const followUpNote = clampStr(labUpdate.followUpNote, FIELD_LIMITS.followUpNote);

  try {
    await updateDoc(doc(db, SCREENINGS_COLLECTION, id), {
      labResultStatus,
      hpvGenotype,
      labResultDate,
      labResultNote,
      followUpStatus,
      colposcopyDate,
      followUpNote,
      ...(labUpdate.markSentToLab ? { staffStatus: 'sent_to_lab' as const } : {}),
      updatedAt: serverTimestamp(),
    });
    return {
      labResultStatus,
      hpvGenotype,
      labResultDate,
      labResultNote,
      followUpStatus,
      colposcopyDate,
      followUpNote,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export interface BatchLabResultInput {
  id: string;
  labResultStatus: LabResultStatus;
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
  followUpStatus: FollowUpStatus;
  colposcopyDate: string;
  followUpNote: string;
  markSentToLab: boolean;
}

export async function batchUpdateScreeningLabResults(
  items: BatchLabResultInput[],
  onProgress?: (done: number, total: number) => void,
): Promise<Array<{ id: string } & Omit<BatchLabResultInput, 'id'>>> {
  const CHUNK_SIZE = 400;
  const sanitized = items.map((item) => {
    const labResultStatus: LabResultStatus =
      item.labResultStatus === 'negative' ||
      item.labResultStatus === 'positive' ||
      item.labResultStatus === 'unsatisfactory'
        ? item.labResultStatus
        : 'pending';
    const hpvGenotype =
      labResultStatus === 'positive'
        ? clampStr(item.hpvGenotype, FIELD_LIMITS.hpvGenotype)
        : '';
    const labResultDate = clampDateIso(item.labResultDate);
    const labResultNote = clampStr(item.labResultNote, FIELD_LIMITS.labResultNote);
    const rawFollowUp: FollowUpStatus =
      item.followUpStatus === 'pending_contact' ||
      item.followUpStatus === 'contacted' ||
      item.followUpStatus === 'unreachable'
        ? item.followUpStatus
        : 'not_required';
    const followUpStatus: FollowUpStatus =
      labResultStatus === 'positive' || labResultStatus === 'unsatisfactory'
        ? rawFollowUp
        : 'not_required';
    const colposcopyDate =
      labResultStatus === 'positive' ? clampDateIso(item.colposcopyDate) : '';
    const followUpNote = clampStr(item.followUpNote, FIELD_LIMITS.followUpNote);
    return {
      id: item.id,
      labResultStatus,
      hpvGenotype,
      labResultDate,
      labResultNote,
      followUpStatus,
      colposcopyDate,
      followUpNote,
      markSentToLab: item.markSentToLab,
    };
  });

  try {
    for (let start = 0; start < sanitized.length; start += CHUNK_SIZE) {
      const slice = sanitized.slice(start, start + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of slice) {
        batch.update(doc(db, SCREENINGS_COLLECTION, entry.id), {
          labResultStatus: entry.labResultStatus,
          hpvGenotype: entry.hpvGenotype,
          labResultDate: entry.labResultDate,
          labResultNote: entry.labResultNote,
          followUpStatus: entry.followUpStatus,
          colposcopyDate: entry.colposcopyDate,
          followUpNote: entry.followUpNote,
          ...(entry.markSentToLab ? { staffStatus: 'sent_to_lab' as const } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onProgress?.(Math.min(start + slice.length, sanitized.length), sanitized.length);
    }
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SCREENINGS_COLLECTION);
  }
}

export async function deleteScreeningRecord(id: string): Promise<void> {
  const docPath = `${SCREENINGS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, SCREENINGS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function restoreScreeningRecord(
  record: ScreeningRecord,
  currentUser: User,
  overwriteExisting: boolean,
): Promise<'created' | 'updated' | 'skipped'> {
  const docId = /^[a-zA-Z0-9_-]{1,128}$/.test(record.id)
    ? record.id
    : generateScreeningDocId();
  const docPath = `${SCREENINGS_COLLECTION}/${docId}`;
  const clean = sanitizeScreeningPayload(record);

  try {
    const existingSnap = await getDoc(doc(db, SCREENINGS_COLLECTION, docId));
    if (existingSnap.exists()) {
      if (!overwriteExisting) {
        return 'skipped';
      }
      await updateDoc(doc(db, SCREENINGS_COLLECTION, docId), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      return 'updated';
    }

    await setDoc(doc(db, SCREENINGS_COLLECTION, docId), {
      ...clean,
      submittedByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'created';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export const SCREENINGS_PAGE_SIZE = 100;
export type ScreeningsPageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface ScreeningsPageResult {
  records: ScreeningRecord[];
  lastDoc: ScreeningsPageCursor;
  hasMore: boolean;
  totalCount: number | null;
}

export async function fetchScreeningsPage(params: {
  currentUser: User | null;
  isAdmin: boolean;
  pageSize?: number;
  cursorDoc?: ScreeningsPageCursor;
  includeTotalCount?: boolean;
}): Promise<ScreeningsPageResult> {
  const {
    currentUser,
    isAdmin,
    pageSize = SCREENINGS_PAGE_SIZE,
    cursorDoc = null,
    includeTotalCount = false,
  } = params;
  if (!currentUser || !currentUser.emailVerified) {
    return { records: [], lastDoc: null, hasMore: false, totalCount: 0 };
  }

  try {
    const baseQuery = isAdmin
      ? query(collection(db, SCREENINGS_COLLECTION), orderBy('createdAt', 'desc'))
      : query(
          collection(db, SCREENINGS_COLLECTION),
          where('submittedByUid', '==', currentUser.uid),
        );

    const pagedQuery = cursorDoc && isAdmin
      ? query(baseQuery, startAfter(cursorDoc), limit(pageSize))
      : query(baseQuery, limit(pageSize));

    const [snap, countSnap] = await Promise.all([
      getDocs(pagedQuery),
      includeTotalCount
        ? getCountFromServer(
            isAdmin
              ? collection(db, SCREENINGS_COLLECTION)
              : query(
                  collection(db, SCREENINGS_COLLECTION),
                  where('submittedByUid', '==', currentUser.uid),
                ),
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const rows = snap.docs
      .map((d) => mapDocToRecord(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    const totalCount = countSnap ? countSnap.data().count : null;
    const hasMore = isAdmin && snap.docs.length === pageSize;

    return { records: rows, lastDoc, hasMore, totalCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SCREENINGS_COLLECTION);
  }
}

export async function fetchScreenings(
  currentUser: User | null,
  isAdmin: boolean,
): Promise<ScreeningRecord[]> {
  const result = await fetchScreeningsPage({
    currentUser,
    isAdmin,
    pageSize: SCREENINGS_PAGE_SIZE,
    includeTotalCount: false,
  });
  return result.records;
}

export async function findPriorScreeningsByNationalId(
  nationalId: string,
  excludeId?: string | null,
): Promise<ScreeningRecord[]> {
  const cleanId = digitsOnly(nationalId);
  if (cleanId.length !== 13) return [];
  try {
    const q = query(
      collection(db, SCREENINGS_COLLECTION),
      where('nationalId', '==', cleanId),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToRecord(d.id, d.data() as Record<string, unknown>))
      .filter((rec) => !excludeId || rec.id !== excludeId)
      .sort((a, b) => {
        const dateA = a.collectionDate || '';
        const dateB = b.collectionDate || '';
        if (dateA && dateB && dateA !== dateB) return dateB.localeCompare(dateA);
        return b.createdAtMs - a.createdAtMs;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SCREENINGS_COLLECTION);
  }
}

export async function fetchClinicSettings(): Promise<ClinicSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'clinic'));
    if (!snap.exists()) {
      return DEFAULT_CLINIC_SETTINGS;
    }
    const raw = snap.data() as Record<string, unknown>;
    return {
      clinicName: String(raw.clinicName ?? ''),
      qrVideoTitle: String(raw.qrVideoTitle ?? DEFAULT_CLINIC_SETTINGS.qrVideoTitle),
      qrVideoUrl: String(raw.qrVideoUrl ?? DEFAULT_CLINIC_SETTINGS.qrVideoUrl),
      qrGuideTitle: String(raw.qrGuideTitle ?? DEFAULT_CLINIC_SETTINGS.qrGuideTitle),
      qrGuideUrl: String(raw.qrGuideUrl ?? DEFAULT_CLINIC_SETTINGS.qrGuideUrl),
      updatedBy: String(raw.updatedBy ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, CLINIC_SETTINGS_PATH);
  }
}

export async function saveClinicSettings(
  settings: ClinicSettings,
  userEmail: string,
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'clinic'), {
      clinicName: clampStr(settings.clinicName, FIELD_LIMITS.clinicName),
      qrVideoTitle: clampStr(settings.qrVideoTitle, FIELD_LIMITS.qrTitle),
      qrVideoUrl: clampStr(settings.qrVideoUrl, FIELD_LIMITS.qrUrl),
      qrGuideTitle: clampStr(settings.qrGuideTitle, FIELD_LIMITS.qrTitle),
      qrGuideUrl: clampStr(settings.qrGuideUrl, FIELD_LIMITS.qrUrl),
      updatedAt: serverTimestamp(),
      updatedBy: clampStr(userEmail, 150),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CLINIC_SETTINGS_PATH);
  }
}

export async function fetchStaffMembers(): Promise<StaffMember[]> {
  try {
    const q = query(collection(db, STAFF_COLLECTION), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        uid: String(raw.uid ?? d.id),
        email: String(raw.email ?? ''),
        displayName: String(raw.displayName ?? ''),
        role: raw.role === 'admin' ? 'admin' : 'staff',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STAFF_COLLECTION);
  }
}

export async function addStaffMember(member: StaffMember): Promise<void> {
  const cleanUid = member.uid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('รหัส UID ต้องประกอบด้วยตัวอักษรภาษาอังกฤษ ตัวเลข _ หรือ - เท่านั้น');
  }
  const docPath = `${STAFF_COLLECTION}/${cleanUid}`;
  try {
    await setDoc(doc(db, STAFF_COLLECTION, cleanUid), {
      uid: cleanUid,
      email: clampStr(member.email, 150),
      displayName: clampStr(member.displayName, 150),
      role: member.role === 'admin' ? 'admin' : 'staff',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeStaffMember(uid: string): Promise<void> {
  const docPath = `${STAFF_COLLECTION}/${uid}`;
  try {
    await deleteDoc(doc(db, STAFF_COLLECTION, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function mapDocToNotification(id: string, raw: Record<string, unknown>): TeamNotification {
  const createdAt = raw.createdAt instanceof Timestamp ? raw.createdAt.toMillis() : Date.now();
  return {
    id,
    screeningId: String(raw.screeningId ?? ''),
    type: 'new_submission',
    source: raw.source === 'staff_entry' ? 'staff_entry' : 'public_form',
    customerName: String(raw.customerName ?? ''),
    clinicName: String(raw.clinicName ?? ''),
    collectionMethod: raw.collectionMethod === 'self' ? 'self' : 'staff',
    highRiskFlag: Boolean(raw.highRiskFlag),
    message: String(raw.message ?? ''),
    isRead: Boolean(raw.isRead),
    readBy: String(raw.readBy ?? ''),
    createdAtMs: createdAt,
  };
}

export function subscribeTeamNotifications(
  onData: (items: TeamNotification[], addedLiveItems: TeamNotification[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  let isInitialLoad = true;
  const q = query(
    collection(db, NOTIFICATIONS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapDocToNotification(d.id, d.data() as Record<string, unknown>),
      );
      const addedLiveItems = isInitialLoad
        ? []
        : snapshot
            .docChanges()
            .filter((change) => change.type === 'added')
            .map((change) =>
              mapDocToNotification(change.doc.id, change.doc.data() as Record<string, unknown>),
            );
      isInitialLoad = false;
      onData(items, addedLiveItems);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, NOTIFICATIONS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function markNotificationAsRead(
  notificationId: string,
  readerEmail: string,
): Promise<void> {
  const docPath = `${NOTIFICATIONS_COLLECTION}/${notificationId}`;
  try {
    await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), {
      isRead: true,
      readBy: clampStr(readerEmail, 150),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function markAllNotificationsAsRead(
  notificationIds: string[],
  readerEmail: string,
): Promise<void> {
  if (notificationIds.length === 0) return;
  const safeEmail = clampStr(readerEmail, 150);
  try {
    const chunkSize = 400;
    for (let i = 0; i < notificationIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      notificationIds.slice(i, i + chunkSize).forEach((id) => {
        batch.update(doc(db, NOTIFICATIONS_COLLECTION, id), {
          isRead: true,
          readBy: safeEmail,
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, NOTIFICATIONS_COLLECTION);
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  const docPath = `${NOTIFICATIONS_COLLECTION}/${notificationId}`;
  try {
    await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchNotificationSettings(): Promise<NotificationSettings> {
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'notifications'));
    if (!snap.exists()) {
      return DEFAULT_NOTIFICATION_SETTINGS;
    }
    const raw = snap.data() as Record<string, unknown>;
    return {
      notifyOnPublicSubmit:
        typeof raw.notifyOnPublicSubmit === 'boolean' ? raw.notifyOnPublicSubmit : true,
      notifyOnStaffEntry:
        typeof raw.notifyOnStaffEntry === 'boolean' ? raw.notifyOnStaffEntry : true,
      highlightHighRisk:
        typeof raw.highlightHighRisk === 'boolean' ? raw.highlightHighRisk : true,
      teamNotifyEmails: String(raw.teamNotifyEmails ?? ''),
      lineContactNote: String(raw.lineContactNote ?? ''),
      updatedBy: String(raw.updatedBy ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, NOTIFICATION_SETTINGS_PATH);
  }
}

export async function saveNotificationSettings(
  settings: NotificationSettings,
  userEmail: string,
): Promise<void> {
  try {
    await setDoc(doc(db, 'adminSettings', 'notifications'), {
      notifyOnPublicSubmit: Boolean(settings.notifyOnPublicSubmit),
      notifyOnStaffEntry: Boolean(settings.notifyOnStaffEntry),
      highlightHighRisk: Boolean(settings.highlightHighRisk),
      teamNotifyEmails: clampStr(settings.teamNotifyEmails, FIELD_LIMITS.teamNotifyEmails),
      lineContactNote: clampStr(settings.lineContactNote, FIELD_LIMITS.lineContactNote),
      updatedAt: serverTimestamp(),
      updatedBy: clampStr(userEmail, 150),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, NOTIFICATION_SETTINGS_PATH);
  }
}
