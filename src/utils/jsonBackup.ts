import {
  DEFAULT_CLINIC_SETTINGS,
  FIELD_LIMITS,
  type ClinicSettings,
  type ScreeningRecord,
} from '../types/screening';
import { digitsOnly } from './thaiValidation';

export interface JsonBackupPayload {
  app: 'hpv-dna-screening';
  schemaVersion: 1;
  exportedAt: string;
  exportedBy: string;
  clinicSettings: ClinicSettings;
  records: ScreeningRecord[];
}

export interface ParsedBackupPreview {
  exportedAt: string;
  exportedBy: string;
  clinicSettings: ClinicSettings | null;
  validRecords: ScreeningRecord[];
  invalidCount: number;
}

export function exportBackupToJson(
  records: ScreeningRecord[],
  clinicSettings: ClinicSettings,
  exportedBy: string,
): void {
  const payload: JsonBackupPayload = {
    app: 'hpv-dna-screening',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    exportedBy,
    clinicSettings: {
      clinicName: clinicSettings.clinicName,
      qrVideoTitle: clinicSettings.qrVideoTitle,
      qrVideoUrl: clinicSettings.qrVideoUrl,
      qrGuideTitle: clinicSettings.qrGuideTitle,
      qrGuideUrl: clinicSettings.qrGuideUrl,
    },
    records,
  };

  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `hpv-dna-backup-${todayStr}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function asStr(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function asInt(value: unknown, min: number, max: number): number {
  const num = Math.round(Number(value) || 0);
  return Math.max(min, Math.min(max, num));
}

function normalizeRecord(raw: unknown): ScreeningRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const nationalId = digitsOnly(String(obj.nationalId ?? '')).slice(0, 13);
  const fullName = asStr(obj.fullName, FIELD_LIMITS.fullName);
  const phone = asStr(obj.phone, FIELD_LIMITS.phone);
  const address = asStr(obj.address, FIELD_LIMITS.address);
  const birthDate = asStr(obj.birthDate, FIELD_LIMITS.birthDate);

  if (
    nationalId.length !== 13 ||
    !fullName ||
    phone.length < 9 ||
    !address ||
    !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)
  ) {
    return null;
  }

  const rawId = String(obj.id ?? '').trim();
  const safeId = /^[a-zA-Z0-9_-]{1,128}$/.test(rawId)
    ? rawId
    : `scr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const neverPregnant = Boolean(obj.neverPregnant);
  const collectionDate = asStr(obj.collectionDate, FIELD_LIMITS.collectionDate);
  const authenDate = asStr(obj.authenDate, FIELD_LIMITS.authenDate);

  return {
    id: safeId,
    collectionMethod: obj.collectionMethod === 'self' ? 'self' : 'staff',
    collectionDate: /^\d{4}-\d{2}-\d{2}$/.test(collectionDate) ? collectionDate : '',
    authenCode: asStr(obj.authenCode, FIELD_LIMITS.authenCode),
    authenDate: /^\d{4}-\d{2}-\d{2}$/.test(authenDate) ? authenDate : '',
    clinicName: asStr(obj.clinicName, FIELD_LIMITS.clinicName),
    hn: asStr(obj.hn, FIELD_LIMITS.hn),
    staffStatus:
      obj.staffStatus === 'authen_completed' || obj.staffStatus === 'sent_to_lab'
        ? obj.staffStatus
        : 'pending',
    nationalId,
    fullName,
    previousNameHistory: asStr(obj.previousNameHistory, FIELD_LIMITS.previousNameHistory),
    phone,
    address,
    neverPregnant,
    gravida: neverPregnant ? 0 : asInt(obj.gravida, 0, 30),
    para: neverPregnant ? 0 : asInt(obj.para, 0, 30),
    abortus: neverPregnant ? 0 : asInt(obj.abortus, 0, 30),
    living: neverPregnant ? 0 : asInt(obj.living, 0, 30),
    highRiskAge15To29: Boolean(obj.highRiskAge15To29),
    lastChildAge: asStr(obj.lastChildAge, FIELD_LIMITS.lastChildAge),
    lmpDate: asStr(obj.lmpDate, FIELD_LIMITS.lmpDate),
    hormonalContraception: asStr(obj.hormonalContraception, FIELD_LIMITS.hormonalContraception),
    birthDate,
    age: asInt(obj.age, 0, 120),
    priorScreeningStatus:
      obj.priorScreeningStatus === 'hpv_dna' || obj.priorScreeningStatus === 'pap_smear'
        ? obj.priorScreeningStatus
        : 'none',
    priorScreeningDate: asStr(obj.priorScreeningDate, FIELD_LIMITS.priorScreeningDate),
    priorScreeningDetails: asStr(obj.priorScreeningDetails, FIELD_LIMITS.priorScreeningDetails),
    patientSignatureStrokes: String(obj.patientSignatureStrokes ?? '').slice(
      0,
      FIELD_LIMITS.signatureStrokes,
    ),
    staffSignatureStrokes: String(obj.staffSignatureStrokes ?? '').slice(
      0,
      FIELD_LIMITS.signatureStrokes,
    ),
    patientSignedName: asStr(obj.patientSignedName, FIELD_LIMITS.signedName),
    staffSignedName: asStr(obj.staffSignedName, FIELD_LIMITS.signedName),
    labResultStatus:
      obj.labResultStatus === 'negative' ||
      obj.labResultStatus === 'positive' ||
      obj.labResultStatus === 'unsatisfactory'
        ? obj.labResultStatus
        : 'pending',
    hpvGenotype:
      obj.labResultStatus === 'positive' ? asStr(obj.hpvGenotype, FIELD_LIMITS.hpvGenotype) : '',
    labResultDate: /^\d{4}-\d{2}-\d{2}$/.test(asStr(obj.labResultDate, FIELD_LIMITS.labResultDate))
      ? asStr(obj.labResultDate, FIELD_LIMITS.labResultDate)
      : '',
    labResultNote: asStr(obj.labResultNote, FIELD_LIMITS.labResultNote),
    followUpStatus:
      obj.followUpStatus === 'pending_contact' ||
      obj.followUpStatus === 'contacted' ||
      obj.followUpStatus === 'unreachable'
        ? obj.followUpStatus
        : 'not_required',
    colposcopyDate: /^\d{4}-\d{2}-\d{2}$/.test(asStr(obj.colposcopyDate, FIELD_LIMITS.colposcopyDate))
      ? asStr(obj.colposcopyDate, FIELD_LIMITS.colposcopyDate)
      : '',
    followUpNote: asStr(obj.followUpNote, FIELD_LIMITS.followUpNote),
    submittedByUid: asStr(obj.submittedByUid, 128),
    createdAtMs: Number(obj.createdAtMs) || Date.now(),
    updatedAtMs: Number(obj.updatedAtMs) || Date.now(),
  };
}

export function parseAndValidateJsonBackup(rawText: string): ParsedBackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('ไฟล์ที่เลือกไม่ใช่รูปแบบ JSON ที่ถูกต้อง');
  }

  let rawRecords: unknown[] = [];
  let exportedAt = '';
  let exportedBy = '';
  let clinicSettings: ClinicSettings | null = null;

  if (Array.isArray(parsed)) {
    rawRecords = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.records)) {
      throw new Error('ไม่พบรายการข้อมูล (records) ในไฟล์สำรอง JSON');
    }
    rawRecords = obj.records;
    exportedAt = String(obj.exportedAt ?? '');
    exportedBy = String(obj.exportedBy ?? '');
    if (obj.clinicSettings && typeof obj.clinicSettings === 'object') {
      const cs = obj.clinicSettings as Record<string, unknown>;
      clinicSettings = {
        clinicName: asStr(cs.clinicName, FIELD_LIMITS.clinicName),
        qrVideoTitle:
          asStr(cs.qrVideoTitle, FIELD_LIMITS.qrTitle) || DEFAULT_CLINIC_SETTINGS.qrVideoTitle,
        qrVideoUrl: asStr(cs.qrVideoUrl, FIELD_LIMITS.qrUrl) || DEFAULT_CLINIC_SETTINGS.qrVideoUrl,
        qrGuideTitle:
          asStr(cs.qrGuideTitle, FIELD_LIMITS.qrTitle) || DEFAULT_CLINIC_SETTINGS.qrGuideTitle,
        qrGuideUrl: asStr(cs.qrGuideUrl, FIELD_LIMITS.qrUrl) || DEFAULT_CLINIC_SETTINGS.qrGuideUrl,
      };
    }
  } else {
    throw new Error('โครงสร้างไฟล์สำรอง JSON ไม่ถูกต้อง');
  }

  const validRecords: ScreeningRecord[] = [];
  let invalidCount = 0;

  for (const item of rawRecords) {
    const rec = normalizeRecord(item);
    if (rec) {
      validRecords.push(rec);
    } else {
      invalidCount += 1;
    }
  }

  if (validRecords.length === 0 && !clinicSettings) {
    throw new Error('ไม่พบข้อมูลที่ถูกต้องสำหรับกู้คืนในไฟล์นี้');
  }

  return {
    exportedAt,
    exportedBy,
    clinicSettings,
    validRecords,
    invalidCount,
  };
}
