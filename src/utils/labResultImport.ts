import * as XLSX from 'xlsx';
import {
  FIELD_LIMITS,
  type FollowUpStatus,
  type LabResultStatus,
  type ScreeningRecord,
} from '../types/screening';
import { digitsOnly } from './thaiValidation';

export type ImportMatchStatus =
  | 'matched'
  | 'not_found'
  | 'ambiguous_hn'
  | 'invalid_result'
  | 'missing_key'
  | 'duplicate_in_file';

export type ImportMatchBy = 'national_id' | 'hn' | null;

export interface ParsedLabImportRow {
  rowNumber: number; // 1-based Excel row (including header)
  rawNationalId: string;
  cleanNationalId: string;
  rawHn: string;
  rawFullName: string;
  rawResult: string;
  rawGenotype: string;
  rawDate: string;
  rawNote: string;
  rawColposcopyDate: string;
  labResultStatus: LabResultStatus | null;
  hpvGenotype: string;
  labResultDate: string; // ISO YYYY-MM-DD or ''
  labResultNote: string;
  colposcopyDate: string; // ISO YYYY-MM-DD or ''
  matchStatus: ImportMatchStatus;
  matchBy: ImportMatchBy;
  matchedRecord: ScreeningRecord | null;
  message: string;
}

export interface LabImportPreviewResult {
  fileName: string;
  sheetName: string;
  detectedColumns: {
    nationalId?: string;
    hn?: string;
    fullName?: string;
    result?: string;
    genotype?: string;
    date?: string;
    note?: string;
    colposcopyDate?: string;
  };
  rows: ParsedLabImportRow[];
  counts: {
    total: number;
    matched: number;
    positive: number;
    negative: number;
    unsatisfactory: number;
    notFound: number;
    ambiguous: number;
    invalid: number;
    duplicateInFile: number;
  };
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_.\-()[\]/:]/g, '');
}

const COLUMN_ALIASES = {
  nationalId: [
    'เลขบัตรประชาชน',
    'หมายเลขบัตรประชาชน',
    'เลขประจำตัวประชาชน',
    'บัตรประชาชน',
    'cid',
    'pid',
    'nationalid',
    'idcard',
    'citizenid',
  ],
  hn: ['hn', 'เลขhn', 'รหัสhn', 'hospitalnumber', 'patientid'],
  fullName: ['ชื่อนามสกุล', 'ชื่อสกุล', 'ชื่อ', 'name', 'fullname', 'patientname', 'ชื่อผู้รับบริการ'],
  result: [
    'ผลตรวจ',
    'ผลการตรวจ',
    'ผลการตรวจhpvdna',
    'ผลแล็บ',
    'ผลlab',
    'hpvresult',
    'labresult',
    'labresultstatus',
    'result',
    'status',
  ],
  genotype: [
    'สายพันธุ์',
    'สายพันธุ์hpv',
    'สายพันธุ์hpvgenotype',
    'genotype',
    'hpvgenotype',
    'type',
    'subtype',
  ],
  date: [
    'วันที่ออกผล',
    'วันที่รายงานผล',
    'วันที่รายงานผลแล็บ',
    'วันที่ผลออก',
    'วันที่ตรวจผล',
    'labresultdate',
    'reportdate',
    'resultdate',
    'date',
  ],
  note: [
    'หมายเหตุ',
    'หมายเหตุผลแล็บ',
    'คำแนะนำ',
    'comment',
    'note',
    'notes',
    'labresultnote',
    'remark',
  ],
  colposcopyDate: [
    'วันนัดส่องกล้อง',
    'วันที่นัดส่องกล้อง',
    'นัดส่องกล้อง',
    'colposcopy',
    'colposcopydate',
  ],
} as const;

type ColumnKey = keyof typeof COLUMN_ALIASES;

function detectColumnMapping(headers: string[]): Partial<Record<ColumnKey, string>> {
  const mapping: Partial<Record<ColumnKey, string>> = {};
  const usedHeaders = new Set<string>();

  for (const key of Object.keys(COLUMN_ALIASES) as ColumnKey[]) {
    const aliases = COLUMN_ALIASES[key].map((a) => normalizeHeader(a));
    // Exact normalized match first
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const norm = normalizeHeader(h);
      if (aliases.includes(norm)) {
        mapping[key] = h;
        usedHeaders.add(h);
        break;
      }
    }
    if (mapping[key]) continue;
    // Partial contains match fallback
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const norm = normalizeHeader(h);
      if (!norm) continue;
      if (aliases.some((a) => a.length >= 3 && (norm.includes(a) || a.includes(norm)))) {
        mapping[key] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }

  return mapping;
}

function normalizeHn(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

function excelSerialToIso(serial: number): string {
  if (!Number.isFinite(serial) || serial < 1 || serial > 100000) return '';
  const parsed = XLSX.SSF.parse_date_code(serial);
  if (!parsed || !parsed.y || !parsed.m || !parsed.d) return '';
  let year = parsed.y;
  if (year >= 2400) year -= 543;
  const mm = String(parsed.m).padStart(2, '0');
  const dd = String(parsed.d).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function parseFlexibleDateToIso(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    let y = raw.getFullYear();
    if (y >= 2400) y -= 543;
    return `${y}-${String(raw.getMonth() + 1).padStart(2, '0')}-${String(raw.getDate()).padStart(2, '0')}`;
  }
  if (typeof raw === 'number') {
    return excelSerialToIso(raw);
  }
  const text = String(raw).trim();
  if (!text) return '';

  // YYYY-MM-DD or YYYY/MM/DD (CE or BE)
  const ymd = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (ymd) {
    let y = Number(ymd[1]);
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (y >= 2400) y -= 543;
    if (y >= 1900 && y <= 2150 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (CE or BE)
  const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y >= 2400) y -= 543;
    if (y >= 1900 && y <= 2150 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return '';
}

function parseLabStatusAndGenotype(
  rawResult: string,
  rawGenotype: string,
): { status: LabResultStatus | null; genotype: string } {
  const resText = rawResult.trim();
  const resLower = resText.toLowerCase();
  let genotype = rawGenotype.trim();

  if (!resText) {
    return { status: null, genotype: '' };
  }

  // Extract inline genotype hints if genotype column is blank
  if (!genotype && /(16|18|non[-\s]?16|other|high[-\s]?risk)/i.test(resText)) {
    const has16 = /\b16\b/.test(resText);
    const has18 = /\b18\b/.test(resText);
    const hasOther = /(other|non[-\s]?16|สายพันธุ์อื่น|อื่นๆ)/i.test(resText);
    if (has16 && has18) genotype = 'HPV 16, 18';
    else if (has16) genotype = 'HPV 16';
    else if (has18) genotype = 'HPV 18';
    else if (hasOther) genotype = 'Non-16/18 High-Risk HPV';
  }

  if (
    resLower.includes('unsatisfactory') ||
    resLower.includes('unsat') ||
    resLower.includes('invalid') ||
    resLower.includes('ไม่เหมาะสม') ||
    resLower.includes('เก็บใหม่') ||
    resLower.includes('ไม่เพียงพอ') ||
    resLower.includes('rejected')
  ) {
    return { status: 'unsatisfactory', genotype: '' };
  }

  if (
    resLower.includes('negative') ||
    resLower === 'neg' ||
    resLower.startsWith('neg ') ||
    resLower.startsWith('neg(') ||
    resLower.includes('ไม่พบเชื้อ') ||
    resLower.includes('ไม่พบ') ||
    resLower.includes('ปกติ') ||
    resLower === 'normal' ||
    resLower === 'not detected' ||
    resLower.includes('undetected')
  ) {
    return { status: 'negative', genotype: '' };
  }

  if (
    resLower.includes('positive') ||
    resLower === 'pos' ||
    resLower.startsWith('pos ') ||
    resLower.startsWith('pos(') ||
    resLower.includes('พบเชื้อ') ||
    resLower.includes('ผิดปกติ') ||
    resLower.includes('abnormal') ||
    resLower.includes('detected') ||
    resLower.includes('hpv 16') ||
    resLower.includes('hpv 18') ||
    resLower.includes('hpv16') ||
    resLower.includes('hpv18')
  ) {
    return { status: 'positive', genotype: genotype.slice(0, FIELD_LIMITS.hpvGenotype) };
  }

  if (resLower.includes('pending') || resLower.includes('รอผล') || resLower.includes('รอตรวจ')) {
    return { status: 'pending', genotype: '' };
  }

  return { status: null, genotype: '' };
}

export async function parseLabResultImportFile(
  file: File,
  records: ScreeningRecord[],
): Promise<LabImportPreviewResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('ไม่พบแผ่นงาน (Sheet) ในไฟล์ที่อัปโหลด');
  }
  const sheet = workbook.Sheets[sheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rawObjects.length === 0) {
    throw new Error('ไม่พบแถวข้อมูลในไฟล์ที่อัปโหลด');
  }

  const headers = Object.keys(rawObjects[0]);
  const mapping = detectColumnMapping(headers);

  if (!mapping.nationalId && !mapping.hn) {
    throw new Error(
      'ไม่พบคอลัมน์จับคู่ผู้รับบริการ กรุณาให้ไฟล์มีคอลัมน์ "เลขบัตรประชาชน" หรือ "HN"',
    );
  }
  if (!mapping.result) {
    throw new Error('ไม่พบคอลัมน์ผลการตรวจ กรุณาให้ไฟล์มีคอลัมน์ "ผลตรวจ" หรือ "Result"');
  }

  // Build fast lookup maps against loaded screening records
  const byNationalId = new Map<string, ScreeningRecord[]>();
  const byHn = new Map<string, ScreeningRecord[]>();

  for (const rec of records) {
    const cid = digitsOnly(rec.nationalId);
    if (cid.length === 13) {
      const list = byNationalId.get(cid) ?? [];
      list.push(rec);
      byNationalId.set(cid, list);
    }
    const hnKey = normalizeHn(rec.hn);
    if (hnKey) {
      const list = byHn.get(hnKey) ?? [];
      list.push(rec);
      byHn.set(hnKey, list);
    }
  }

  // Keep latest record first if multiple exist for same National ID
  for (const list of byNationalId.values()) {
    list.sort((a, b) => {
      const dateA = a.collectionDate || '';
      const dateB = b.collectionDate || '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return b.createdAtMs - a.createdAtMs;
    });
  }

  const seenRecordIds = new Set<string>();
  const rows: ParsedLabImportRow[] = [];

  for (let idx = 0; idx < rawObjects.length; idx++) {
    const obj = rawObjects[idx];
    const rowNumber = idx + 2; // Header is row 1
    const rawNationalId = mapping.nationalId ? String(obj[mapping.nationalId] ?? '').trim() : '';
    const cleanNationalId = digitsOnly(rawNationalId);
    const rawHn = mapping.hn ? String(obj[mapping.hn] ?? '').trim() : '';
    const hnKey = normalizeHn(rawHn);
    const rawFullName = mapping.fullName ? String(obj[mapping.fullName] ?? '').trim() : '';
    const rawResult = mapping.result ? String(obj[mapping.result] ?? '').trim() : '';
    const rawGenotype = mapping.genotype ? String(obj[mapping.genotype] ?? '').trim() : '';
    const rawDateVal = mapping.date ? obj[mapping.date] : '';
    const rawDate = rawDateVal === null || rawDateVal === undefined ? '' : String(rawDateVal).trim();
    const rawNote = mapping.note ? String(obj[mapping.note] ?? '').trim() : '';
    const rawColposcopyVal = mapping.colposcopyDate ? obj[mapping.colposcopyDate] : '';
    const rawColposcopyDate =
      rawColposcopyVal === null || rawColposcopyVal === undefined
        ? ''
        : String(rawColposcopyVal).trim();

    // Skip completely blank trailing rows
    if (!rawNationalId && !rawHn && !rawFullName && !rawResult) {
      continue;
    }

    const { status: labResultStatus, genotype: hpvGenotype } = parseLabStatusAndGenotype(
      rawResult,
      rawGenotype,
    );
    const labResultDate = parseFlexibleDateToIso(rawDateVal);
    const colposcopyDate = parseFlexibleDateToIso(rawColposcopyVal);
    const labResultNote = rawNote.slice(0, FIELD_LIMITS.labResultNote);

    let matchStatus: ImportMatchStatus = 'not_found';
    let matchBy: ImportMatchBy = null;
    let matchedRecord: ScreeningRecord | null = null;
    let message = '';

    if (!cleanNationalId && !hnKey) {
      matchStatus = 'missing_key';
      message = 'ไม่มีทั้งเลขบัตรประชาชนและ HN';
    } else {
      // Match by 13-digit National ID first
      if (cleanNationalId.length === 13) {
        const candidates = byNationalId.get(cleanNationalId);
        if (candidates && candidates.length > 0) {
          matchedRecord = candidates[0];
          matchBy = 'national_id';
        }
      }

      // Fallback match by HN if National ID didn't match
      if (!matchedRecord && hnKey) {
        const candidates = byHn.get(hnKey);
        if (candidates && candidates.length === 1) {
          matchedRecord = candidates[0];
          matchBy = 'hn';
        } else if (candidates && candidates.length > 1) {
          matchStatus = 'ambiguous_hn';
          message = `พบ HN "${rawHn}" ซ้ำ ${candidates.length} รายการ กรุณาระบุเลขบัตรประชาชนเพื่อความแม่นยำ`;
        }
      }

      if (matchStatus !== 'ambiguous_hn') {
        if (!matchedRecord) {
          matchStatus = 'not_found';
          message = 'ไม่พบผู้รับบริการในรายการที่โหลดอยู่';
        } else if (!labResultStatus) {
          matchStatus = 'invalid_result';
          message = `ไม่สามารถแปลผลตรวจ "${rawResult || '(ว่าง)'}" ได้`;
        } else if (seenRecordIds.has(matchedRecord.id)) {
          matchStatus = 'duplicate_in_file';
          message = 'ซ้ำกับแถวก่อนหน้าในไฟล์เดียวกัน';
        } else {
          seenRecordIds.add(matchedRecord.id);
          matchStatus = 'matched';
          message =
            matchBy === 'national_id'
              ? 'จับคู่ด้วยเลขบัตรประชาชน'
              : 'จับคู่ด้วย HN';
        }
      }
    }

    rows.push({
      rowNumber,
      rawNationalId,
      cleanNationalId,
      rawHn,
      rawFullName,
      rawResult,
      rawGenotype,
      rawDate,
      rawNote,
      rawColposcopyDate,
      labResultStatus,
      hpvGenotype,
      labResultDate,
      labResultNote,
      colposcopyDate,
      matchStatus,
      matchBy,
      matchedRecord,
      message,
    });
  }

  const counts = {
    total: rows.length,
    matched: rows.filter((r) => r.matchStatus === 'matched').length,
    positive: rows.filter((r) => r.matchStatus === 'matched' && r.labResultStatus === 'positive')
      .length,
    negative: rows.filter((r) => r.matchStatus === 'matched' && r.labResultStatus === 'negative')
      .length,
    unsatisfactory: rows.filter(
      (r) => r.matchStatus === 'matched' && r.labResultStatus === 'unsatisfactory',
    ).length,
    notFound: rows.filter((r) => r.matchStatus === 'not_found').length,
    ambiguous: rows.filter((r) => r.matchStatus === 'ambiguous_hn').length,
    invalid: rows.filter(
      (r) => r.matchStatus === 'invalid_result' || r.matchStatus === 'missing_key',
    ).length,
    duplicateInFile: rows.filter((r) => r.matchStatus === 'duplicate_in_file').length,
  };

  return {
    fileName: file.name,
    sheetName,
    detectedColumns: mapping,
    rows,
    counts,
  };
}

export function buildLabImportUpdatePayload(
  row: ParsedLabImportRow,
  options: { markSentToLab: boolean; autoPendingContact: boolean },
): {
  id: string;
  labResultStatus: LabResultStatus;
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
  followUpStatus: FollowUpStatus;
  colposcopyDate: string;
  followUpNote: string;
  markSentToLab: boolean;
} | null {
  if (!row.matchedRecord || !row.labResultStatus) return null;

  const existing = row.matchedRecord;
  const needsFollowUp =
    row.labResultStatus === 'positive' || row.labResultStatus === 'unsatisfactory';

  let followUpStatus: FollowUpStatus = 'not_required';
  if (needsFollowUp) {
    if (existing.followUpStatus === 'contacted' || existing.followUpStatus === 'unreachable') {
      followUpStatus = existing.followUpStatus;
    } else {
      followUpStatus = options.autoPendingContact ? 'pending_contact' : existing.followUpStatus;
    }
  }

  return {
    id: existing.id,
    labResultStatus: row.labResultStatus,
    hpvGenotype: row.labResultStatus === 'positive' ? row.hpvGenotype : '',
    labResultDate: row.labResultDate || existing.labResultDate,
    labResultNote: row.labResultNote || existing.labResultNote,
    followUpStatus,
    colposcopyDate:
      row.labResultStatus === 'positive'
        ? row.colposcopyDate || existing.colposcopyDate
        : '',
    followUpNote: existing.followUpNote,
    markSentToLab: options.markSentToLab,
  };
}

export function downloadLabResultImportTemplate(sampleRecords: ScreeningRecord[] = []): void {
  const headers = [
    'เลขบัตรประชาชน',
    'HN',
    'ชื่อ-นามสกุล (อ้างอิง)',
    'ผลตรวจ',
    'สายพันธุ์ HPV',
    'วันที่ออกผล',
    'หมายเหตุ',
    'วันนัดส่องกล้อง',
  ];

  const today = new Date();
  const thaiYear = today.getFullYear() + 543;
  const sampleDateThai = `${String(today.getDate()).padStart(2, '0')}/${String(
    today.getMonth() + 1,
  ).padStart(2, '0')}/${thaiYear}`;

  const sampleRows =
    sampleRecords.length > 0
      ? sampleRecords.slice(0, 3).map((r, idx) => [
          r.nationalId,
          r.hn || '',
          r.fullName,
          idx === 1 ? 'Positive' : 'Negative',
          idx === 1 ? 'HPV 16' : '',
          sampleDateThai,
          idx === 1 ? 'นัดติดตามผล' : '',
          '',
        ])
      : [
          ['1100100100101', '0001234', 'นางสาวตัวอย่าง หนึ่ง', 'Negative', '', sampleDateThai, '', ''],
          [
            '1100100100102',
            '0001235',
            'นางสาวตัวอย่าง สอง',
            'Positive',
            'HPV 16',
            sampleDateThai,
            'แนะนำส่งต่อส่องกล้อง Colposcopy',
            '',
          ],
          [
            '1100100100103',
            '0001236',
            'นางสาวตัวอย่าง สาม',
            'Unsatisfactory',
            '',
            sampleDateThai,
            'สิ่งส่งตรวจไม่เพียงพอ นัดเก็บใหม่',
            '',
          ],
        ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 30 },
    { wch: 16 },
  ];

  const guideWs = XLSX.utils.aoa_to_sheet([
    ['คำแนะนำการกรอกไฟล์นำเข้าผลแล็บ HPV DNA Test'],
    ['1. ระบบจับคู่ผู้รับบริการด้วย "เลขบัตรประชาชน" (13 หลัก) ก่อน หากไม่พบจะจับคู่ด้วย "HN"'],
    ['2. ค่า "ผลตรวจ" ที่รองรับ: Negative (ไม่พบเชื้อ), Positive (พบเชื้อ HPV), Unsatisfactory (เก็บใหม่), Pending (รอผล)'],
    ['3. รองรับรูปแบบวันที่ทั้ง พ.ศ. (DD/MM/2569) และ ค.ศ. (YYYY-MM-DD หรือ DD/MM/2026)'],
    ['4. หากมีชื่อคอลัมน์จากระบบแล็บอื่น สามารถอัปโหลดได้โดยตรง ระบบจะพยายามจับคู่อัตโนมัติและแสดงตัวอย่างก่อนบันทึก'],
  ]);
  guideWs['!cols'] = [{ wch: 90 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'LabResults');
  XLSX.utils.book_append_sheet(wb, guideWs, 'วิธีใช้งาน');
  XLSX.writeFile(wb, 'hpv-lab-result-template.xlsx');
}
