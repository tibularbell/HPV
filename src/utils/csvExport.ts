import * as XLSX from 'xlsx';
import type { ScreeningRecord } from '../types/screening';
import { formatThaiDate } from './thaiValidation';

const EXPORT_HEADERS = [
  'วันที่บันทึก',
  'ลักษณะการเก็บตัวอย่าง',
  'สถานะเจ้าหน้าที่',
  'วันที่เก็บตัวอย่าง',
  'Authen Code',
  'วันที่ Authen',
  'ชื่อ รพ./คลินิก',
  'HN',
  'หมายเลขบัตรประชาชน',
  'ชื่อ-นามสกุล',
  'ประวัติเปลี่ยนชื่อ-นามสกุล',
  'เบอร์โทรศัพท์',
  'ที่อยู่',
  'วันเดือนปีเกิด',
  'อายุ (ปี)',
  'ไม่เคยตั้งครรภ์',
  'G (ตั้งครรภ์)',
  'P (คลอด)',
  'A (แท้ง)',
  'L (บุตรมีชีวิต)',
  'เสี่ยงสูงอายุ 15-29 ปี',
  'อายุบุตรคนสุดท้าย',
  'LMP',
  'วิธีคุมกำเนิด (Hormonal)',
  'ประวัติคัดกรอง 5 ปี',
  'วันที่ตรวจครั้งก่อน',
  'รายละเอียดตรวจครั้งก่อน',
  'ผู้ลงนาม (ผู้รับบริการ)',
  'ผู้ลงนาม (เจ้าหน้าที่)',
  'ผลการตรวจ HPV DNA',
  'สายพันธุ์ HPV (Genotype)',
  'วันที่รายงานผลแล็บ',
  'หมายเหตุผลแล็บ',
];

const STATUS_MAP = {
  pending: 'รอตรวจสอบ',
  authen_completed: 'Authen แล้ว',
  sent_to_lab: 'ส่งตรวจแล้ว',
} as const;

const LAB_RESULT_MAP = {
  pending: 'รอผลตรวจ',
  negative: 'Negative (ไม่พบเชื้อ)',
  positive: 'Positive (พบเชื้อ HPV)',
  unsatisfactory: 'สิ่งส่งตรวจไม่เหมาะสม',
} as const;

const PRIOR_MAP = {
  none: 'ไม่เคยตรวจในรอบ 5 ปี',
  hpv_dna: 'เคยตรวจ HPV DNA Test',
  pap_smear: 'เคยตรวจ PAP smear',
} as const;

function escapeCsvText(value: string | number | boolean): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

function escapeExcelNumericId(value: string): string {
  if (!value) return '""';
  return `"=""${value.replace(/"/g, '""')}"""`;
}

export function exportScreeningsToCsv(records: ScreeningRecord[]): void {
  const rows = records.map((r) => [
    escapeCsvText(new Date(r.createdAtMs).toLocaleString('th-TH')),
    escapeCsvText(
      r.collectionMethod === 'staff' ? 'เก็บโดยเจ้าหน้าที่' : 'เก็บด้วยตนเอง (Self-collection)',
    ),
    escapeCsvText(STATUS_MAP[r.staffStatus]),
    escapeCsvText(formatThaiDate(r.collectionDate)),
    escapeExcelNumericId(r.authenCode),
    escapeCsvText(formatThaiDate(r.authenDate)),
    escapeCsvText(r.clinicName),
    escapeExcelNumericId(r.hn),
    escapeExcelNumericId(r.nationalId),
    escapeCsvText(r.fullName),
    escapeCsvText(r.previousNameHistory),
    escapeExcelNumericId(r.phone),
    escapeCsvText(r.address),
    escapeCsvText(formatThaiDate(r.birthDate)),
    escapeCsvText(r.age),
    escapeCsvText(r.neverPregnant ? 'ไม่เคยตั้งครรภ์' : 'เคยตั้งครรภ์'),
    escapeCsvText(r.gravida),
    escapeCsvText(r.para),
    escapeCsvText(r.abortus),
    escapeCsvText(r.living),
    escapeCsvText(r.highRiskAge15To29 ? 'ใช่' : 'ไม่ใช่'),
    escapeCsvText(r.lastChildAge),
    escapeCsvText(r.lmpDate),
    escapeCsvText(r.hormonalContraception),
    escapeCsvText(PRIOR_MAP[r.priorScreeningStatus]),
    escapeCsvText(r.priorScreeningDate),
    escapeCsvText(r.priorScreeningDetails),
    escapeCsvText(r.patientSignedName || (r.patientSignatureStrokes ? 'ลงนามแล้ว' : '')),
    escapeCsvText(r.staffSignedName || (r.staffSignatureStrokes ? 'ลงนามแล้ว' : '')),
    escapeCsvText(LAB_RESULT_MAP[r.labResultStatus]),
    escapeCsvText(r.hpvGenotype),
    escapeCsvText(formatThaiDate(r.labResultDate)),
    escapeCsvText(r.labResultNote),
  ]);

  const csvContent =
    '\uFEFF' +
    [EXPORT_HEADERS.map(escapeCsvText).join(','), ...rows.map((row) => row.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `hpv-dna-screenings-${todayStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportScreeningsToExcel(records: ScreeningRecord[]): void {
  const dataRows = records.map((r) => [
    new Date(r.createdAtMs).toLocaleString('th-TH'),
    r.collectionMethod === 'staff' ? 'เก็บโดยเจ้าหน้าที่' : 'เก็บด้วยตนเอง (Self-collection)',
    STATUS_MAP[r.staffStatus],
    formatThaiDate(r.collectionDate),
    String(r.authenCode || ''),
    formatThaiDate(r.authenDate),
    r.clinicName,
    String(r.hn || ''),
    String(r.nationalId || ''),
    r.fullName,
    r.previousNameHistory,
    String(r.phone || ''),
    r.address,
    formatThaiDate(r.birthDate),
    Number(r.age || 0),
    r.neverPregnant ? 'ไม่เคยตั้งครรภ์' : 'เคยตั้งครรภ์',
    Number(r.gravida || 0),
    Number(r.para || 0),
    Number(r.abortus || 0),
    Number(r.living || 0),
    r.highRiskAge15To29 ? 'ใช่' : 'ไม่ใช่',
    r.lastChildAge,
    r.lmpDate,
    r.hormonalContraception,
    PRIOR_MAP[r.priorScreeningStatus],
    r.priorScreeningDate,
    r.priorScreeningDetails,
    r.patientSignedName || (r.patientSignatureStrokes ? 'ลงนามแล้ว' : ''),
    r.staffSignedName || (r.staffSignatureStrokes ? 'ลงนามแล้ว' : ''),
    LAB_RESULT_MAP[r.labResultStatus],
    r.hpvGenotype,
    formatThaiDate(r.labResultDate),
    r.labResultNote,
  ]);

  const wsData = XLSX.utils.aoa_to_sheet([EXPORT_HEADERS, ...dataRows]);
  wsData['!cols'] = [
    { wch: 20 },
    { wch: 26 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 14 },
    { wch: 18 },
    { wch: 26 },
    { wch: 22 },
    { wch: 15 },
    { wch: 36 },
    { wch: 14 },
    { wch: 10 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 28 },
  ];

  const total = records.length;
  const staffCount = records.filter((r) => r.collectionMethod === 'staff').length;
  const selfCount = records.filter((r) => r.collectionMethod === 'self').length;
  const highRiskCount = records.filter((r) => r.highRiskAge15To29).length;
  const firstTimeCount = records.filter((r) => r.priorScreeningStatus === 'none').length;
  const pendingCount = records.filter((r) => r.staffStatus === 'pending').length;
  const authenCount = records.filter((r) => r.staffStatus === 'authen_completed').length;
  const labCount = records.filter((r) => r.staffStatus === 'sent_to_lab').length;
  const labNegativeCount = records.filter((r) => r.labResultStatus === 'negative').length;
  const labPositiveCount = records.filter((r) => r.labResultStatus === 'positive').length;
  const labUnsatCount = records.filter((r) => r.labResultStatus === 'unsatisfactory').length;

  const pct = (count: number) =>
    total > 0 ? `${((count / total) * 100).toFixed(1)}%` : '0.0%';

  const ageBrackets = [
    { label: 'ต่ำกว่า 20 ปี', min: 0, max: 19 },
    { label: '20–29 ปี', min: 20, max: 29 },
    { label: '30–39 ปี', min: 30, max: 39 },
    { label: '40–49 ปี', min: 40, max: 49 },
    { label: '50–59 ปี', min: 50, max: 59 },
    { label: '60 ปีขึ้นไป', min: 60, max: 200 },
  ];

  const summaryRows: Array<Array<string | number>> = [
    ['รายงานสรุปผลการคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test', '', ''],
    ['วันที่ส่งออกรายงาน', new Date().toLocaleString('th-TH'), ''],
    ['', '', ''],
    ['ตัวชี้วัดหลัก (สำหรับรายงาน สธ.)', 'จำนวน (ราย)', 'สัดส่วน'],
    ['ผู้รับบริการทั้งหมด', total, '100.0%'],
    ['เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่', staffCount, pct(staffCount)],
    ['เก็บสิ่งส่งตรวจด้วยตนเอง (Self-sampling)', selfCount, pct(selfCount)],
    ['กลุ่มเสี่ยงสูง (อายุ 15–29 ปี)', highRiskCount, pct(highRiskCount)],
    ['ไม่เคยคัดกรองในรอบ 5 ปีที่ผ่านมา', firstTimeCount, pct(firstTimeCount)],
    ['สถานะ: รอตรวจสอบ / รอ Authen', pendingCount, pct(pendingCount)],
    ['สถานะ: Authen แล้ว', authenCount, pct(authenCount)],
    ['สถานะ: ส่งตรวจห้องปฏิบัติการแล้ว', labCount, pct(labCount)],
    ['ผลแล็บ: Negative (ไม่พบเชื้อ)', labNegativeCount, pct(labNegativeCount)],
    ['ผลแล็บ: Positive (พบเชื้อ HPV)', labPositiveCount, pct(labPositiveCount)],
    ['ผลแล็บ: สิ่งส่งตรวจไม่เหมาะสม', labUnsatCount, pct(labUnsatCount)],
    ['', '', ''],
    ['จำแนกตามช่วงอายุ', 'จำนวน (ราย)', 'สัดส่วน'],
    ...ageBrackets.map((b) => {
      const count = records.filter((r) => r.age >= b.min && r.age <= b.max).length;
      return [b.label, count, pct(count)];
    }),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 16 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsData, 'ทะเบียนผู้รับบริการ');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปรายงาน_สธ');

  const todayStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `hpv-dna-screenings-${todayStr}.xlsx`);
}
