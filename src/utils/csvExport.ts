import * as XLSX from 'xlsx';
import type { ScreeningRecord } from '../types/screening';
import {
  calculateHpvFollowUpSchedule,
  formatThaiDate,
  getDaysSinceIsoDate,
  getLocalTodayIsoDate,
} from './thaiValidation';

const EXPORT_HEADERS = [
  'รหัสระเบียน',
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
  'ระยะเวลารอผล (วัน)',
  'กำหนดนัดคัดกรองรอบถัดไป',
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

function getRecordFollowUpFields(r: ScreeningRecord) {
  const baseDate = r.collectionDate || getLocalTodayIsoDate();
  const pendingDays =
    r.labResultStatus === 'pending' && r.collectionDate
      ? getDaysSinceIsoDate(r.collectionDate)
      : '';
  const schedule = calculateHpvFollowUpSchedule({
    collectionDate: baseDate,
    collectionMethod: r.collectionMethod,
    highRiskAge15To29: r.highRiskAge15To29 || r.labResultStatus === 'positive',
  });
  const nextDateText =
    r.labResultStatus === 'unsatisfactory'
      ? 'นัดเก็บตัวอย่างใหม่'
      : r.labResultStatus === 'positive' && /(16|18)/.test(r.hpvGenotype)
        ? 'ส่งต่อส่องกล้อง Colposcopy'
        : `${formatThaiDate(schedule.recommendedNextIso)} (รอบ ${schedule.recommendedYears} ปี)`;
  return { pendingDays, nextDateText };
}

export function exportScreeningsToCsv(records: ScreeningRecord[]): void {
  const rows = records.map((r) => {
    const { pendingDays, nextDateText } = getRecordFollowUpFields(r);
    return [
      escapeCsvText(r.id),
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
      escapeCsvText(pendingDays),
      escapeCsvText(nextDateText),
      escapeCsvText(r.labResultNote),
    ];
  });

  const csvContent =
    '\uFEFF' +
    [EXPORT_HEADERS.map(escapeCsvText).join(','), ...rows.map((row) => row.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayStr = getLocalTodayIsoDate();
  link.href = url;
  link.setAttribute('download', `hpv-dna-screenings-${todayStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportScreeningsToExcel(records: ScreeningRecord[]): void {
  const dataRows = records.map((r) => {
    const { pendingDays, nextDateText } = getRecordFollowUpFields(r);
    return [
      r.id,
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
      pendingDays === '' ? '' : Number(pendingDays),
      nextDateText,
      r.labResultNote,
    ];
  });

  const wsData = XLSX.utils.aoa_to_sheet([EXPORT_HEADERS, ...dataRows]);
  wsData['!cols'] = [
    { wch: 22 },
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
    { wch: 16 },
    { wch: 24 },
    { wch: 28 },
  ];

  const total = records.length;
  const staffCount = records.filter((r) => r.collectionMethod === 'staff').length;
  const selfCount = records.filter((r) => r.collectionMethod === 'self').length;
  const highRiskCount = records.filter((r) => r.highRiskAge15To29).length;
  const coreTarget30To59Count = records.filter((r) => r.age >= 30 && r.age <= 59).length;
  const firstTimeCount = records.filter((r) => r.priorScreeningStatus === 'none').length;
  const pendingCount = records.filter((r) => r.staffStatus === 'pending').length;
  const authenCount = records.filter((r) => r.staffStatus === 'authen_completed').length;
  const labCount = records.filter((r) => r.staffStatus === 'sent_to_lab').length;
  const labNegativeCount = records.filter((r) => r.labResultStatus === 'negative').length;
  const labPositiveRows = records.filter((r) => r.labResultStatus === 'positive');
  const labPositiveCount = labPositiveRows.length;
  const labPositive16Or18 = labPositiveRows.filter((r) => /(16|18)/.test(r.hpvGenotype)).length;
  const labPositiveOther = labPositiveCount - labPositive16Or18;
  const labUnsatCount = records.filter((r) => r.labResultStatus === 'unsatisfactory').length;
  const labPendingCount = records.filter((r) => r.labResultStatus === 'pending').length;
  const labOverdue14Count = records.filter(
    (r) =>
      r.labResultStatus === 'pending' &&
      r.collectionDate &&
      getDaysSinceIsoDate(r.collectionDate) > 14,
  ).length;

  const pct = (count: number) =>
    total > 0 ? `${((count / total) * 100).toFixed(1)}%` : '0.0%';

  const completedLabCount = labNegativeCount + labPositiveCount;
  const positivityRate =
    completedLabCount > 0 ? `${((labPositiveCount / completedLabCount) * 100).toFixed(1)}%` : '0.0%';

  const ageBrackets = [
    { label: 'ต่ำกว่า 25 ปี', min: 0, max: 24 },
    { label: '25–29 ปี', min: 25, max: 29 },
    { label: '30–39 ปี', min: 30, max: 39 },
    { label: '40–49 ปี', min: 40, max: 49 },
    { label: '50–59 ปี', min: 50, max: 59 },
    { label: '60 ปีขึ้นไป', min: 60, max: 200 },
  ];

  const summaryRows: Array<Array<string | number>> = [
    ['รายงานสรุปผลการคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test', '', ''],
    ['วันที่ส่งออกรายงาน', new Date().toLocaleString('th-TH'), ''],
    ['', '', ''],
    ['ตัวชี้วัดหลัก (สำหรับรายงานกระทรวงสาธารณสุข / สปสช.)', 'จำนวน (ราย)', 'สัดส่วน'],
    ['ผู้รับบริการทั้งหมด', total, '100.0%'],
    ['กลุ่มเป้าหมายหลัก (อายุ 30–59 ปี)', coreTarget30To59Count, pct(coreTarget30To59Count)],
    ['เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่', staffCount, pct(staffCount)],
    ['เก็บสิ่งส่งตรวจด้วยตนเอง (Self-sampling)', selfCount, pct(selfCount)],
    ['กลุ่มเสี่ยงสูง (อายุ 15–29 ปี)', highRiskCount, pct(highRiskCount)],
    ['ไม่เคยคัดกรองในรอบ 5 ปีที่ผ่านมา', firstTimeCount, pct(firstTimeCount)],
    ['สถานะ: รอตรวจสอบ / รอ Authen', pendingCount, pct(pendingCount)],
    ['สถานะ: Authen แล้ว', authenCount, pct(authenCount)],
    ['สถานะ: ส่งตรวจห้องปฏิบัติการแล้ว', labCount, pct(labCount)],
    ['', '', ''],
    ['สรุปผลการตรวจแล็บ HPV DNA Test', 'จำนวน (ราย)', 'สัดส่วน'],
    ['Negative (ไม่พบเชื้อ)', labNegativeCount, pct(labNegativeCount)],
    ['Positive (พบเชื้อ HPV ทั้งหมด)', labPositiveCount, pct(labPositiveCount)],
    ['  - พบสายพันธุ์ 16 / 18', labPositive16Or18, pct(labPositive16Or18)],
    ['  - พบสายพันธุ์อื่นๆ (Non-16/18)', labPositiveOther, pct(labPositiveOther)],
    ['สิ่งส่งตรวจไม่เหมาะสม (เก็บใหม่)', labUnsatCount, pct(labUnsatCount)],
    ['Pending (รอผลตรวจแล็บ)', labPendingCount, pct(labPendingCount)],
    ['รอผลตรวจเกิน 14 วัน (ต้องติดตาม)', labOverdue14Count, pct(labOverdue14Count)],
    ['อัตราพบเชื้อ (Positivity Rate ของผลที่ออกแล้ว)', `${labPositiveCount}/${completedLabCount}`, positivityRate],
    ['', '', ''],
    ['จำแนกตามช่วงอายุ (6 กลุ่มเป้าหมาย)', 'จำนวน (ราย)', 'สัดส่วน'],
    ...ageBrackets.map((b) => {
      const count = records.filter((r) => r.age >= b.min && r.age <= b.max).length;
      return [b.label, count, pct(count)];
    }),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 16 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsData, 'ทะเบียนผู้รับบริการ');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปรายงาน_สธ');

  const todayStr = getLocalTodayIsoDate();
  XLSX.writeFile(wb, `hpv-dna-screenings-${todayStr}.xlsx`);
}
