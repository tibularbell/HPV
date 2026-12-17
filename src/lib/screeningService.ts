import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_CLINIC_SETTINGS,
  FIELD_LIMITS,
  type ClinicSettings,
  type LabResultStatus,
  type ScreeningFormData,
  type ScreeningRecord,
  type StaffMember,
} from '../types/screening';
import { digitsOnly } from '../utils/thaiValidation';
import { db, handleFirestoreError, OperationType } from './firebase';

const BOOTSTRAP_ADMIN_EMAIL = 'tibularbell@gmail.com';
const SCREENINGS_COLLECTION = 'screenings';
const CLINIC_SETTINGS_PATH = 'settings/clinic';
const STAFF_COLLECTION = 'staff';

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

export async function createScreeningRecord(
  data: ScreeningFormData,
  currentUser: User | null,
  isAdmin: boolean,
): Promise<string> {
  const id = generateScreeningDocId();
  const docPath = `${SCREENINGS_COLLECTION}/${id}`;
  const clean = sanitizeScreeningPayload(data);

  const payload =
    currentUser && isAdmin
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
            submittedByUid: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

  try {
    await setDoc(doc(db, SCREENINGS_COLLECTION, id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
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
    markSentToLab?: boolean;
  },
): Promise<{
  labResultStatus: LabResultStatus;
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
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

  try {
    await updateDoc(doc(db, SCREENINGS_COLLECTION, id), {
      labResultStatus,
      hpvGenotype,
      labResultDate,
      labResultNote,
      ...(labUpdate.markSentToLab ? { staffStatus: 'sent_to_lab' as const } : {}),
      updatedAt: serverTimestamp(),
    });
    return { labResultStatus, hpvGenotype, labResultDate, labResultNote };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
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

export async function fetchScreenings(
  currentUser: User | null,
  isAdmin: boolean,
): Promise<ScreeningRecord[]> {
  if (!currentUser || !currentUser.emailVerified) return [];
  try {
    const q = isAdmin
      ? query(collection(db, SCREENINGS_COLLECTION), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, SCREENINGS_COLLECTION),
          where('submittedByUid', '==', currentUser.uid),
          limit(100),
        );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => mapDocToRecord(d.id, d.data() as Record<string, unknown>));
    return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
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
