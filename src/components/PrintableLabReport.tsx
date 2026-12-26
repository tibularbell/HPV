import { QRCodeSVG } from 'qrcode.react';
import type { ClinicSettings, ScreeningRecord } from '../types/screening';
import {
  calculateHpvFollowUpSchedule,
  formatThaiDate,
  formatThaiDateLong,
  formatThaiNationalId,
  getDaysSinceIsoDate,
} from '../utils/thaiValidation';
import { buildDefaultSpecimenId } from './PrintableSpecimenLabel';

export type LabReportMode = 'individual' | 'batch_individual' | 'weekly';

export interface LabReportConfig {
  mode: LabReportMode;
  record: ScreeningRecord | null;
  records: ScreeningRecord[];
  selectedWeekKey: string; // 'all' or 'YYYY-MM-DD' (Monday of week)
  includeAllPatientsInWeekly: boolean;
  printedBy: string;
}

export interface WeekBucket {
  weekStartIso: string;
  weekEndIso: string;
  label: string;
  records: ScreeningRecord[];
  total: number;
  negative: number;
  positive: number;
  hpv16Or18: number;
  hpvOther: number;
  unsatisfactory: number;
  pending: number;
  overdue14: number;
}

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfIsoDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay(); // 0 (Sun) .. 6 (Sat)
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setDate(dt.getDate() + diffToMonday);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

export function getRecordServiceIso(rec: ScreeningRecord): string {
  return rec.labResultDate || rec.collectionDate || toLocalIsoDate(rec.createdAtMs);
}

export function groupRecordsByWeek(records: ScreeningRecord[]): WeekBucket[] {
  const map = new Map<string, ScreeningRecord[]>();

  for (const rec of records) {
    const iso = getRecordServiceIso(rec);
    const monday = getMondayOfIsoDate(iso) || toLocalIsoDate(rec.createdAtMs);
    const existing = map.get(monday);
    if (existing) {
      existing.push(rec);
    } else {
      map.set(monday, [rec]);
    }
  }

  const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));

  return keys.map((weekStartIso) => {
    const weekEndIso = addDaysIso(weekStartIso, 6);
    const bucketRecords = map.get(weekStartIso) ?? [];
    const negative = bucketRecords.filter((r) => r.labResultStatus === 'negative').length;
    const positiveRows = bucketRecords.filter((r) => r.labResultStatus === 'positive');
    const positive = positiveRows.length;
    const hpv16Or18 = positiveRows.filter((r) => /(16|18)/.test(r.hpvGenotype)).length;
    const hpvOther = positive - hpv16Or18;
    const unsatisfactory = bucketRecords.filter(
      (r) => r.labResultStatus === 'unsatisfactory',
    ).length;
    const pendingRows = bucketRecords.filter((r) => r.labResultStatus === 'pending');
    const pending = pendingRows.length;
    const overdue14 = pendingRows.filter((r) => {
      const base = r.collectionDate || toLocalIsoDate(r.createdAtMs);
      return getDaysSinceIsoDate(base) > 14;
    }).length;

    return {
      weekStartIso,
      weekEndIso,
      label: `${formatThaiDate(weekStartIso)} – ${formatThaiDate(weekEndIso)}`,
      records: bucketRecords,
      total: bucketRecords.length,
      negative,
      positive,
      hpv16Or18,
      hpvOther,
      unsatisfactory,
      pending,
      overdue14,
    };
  });
}

function getLabStatusText(rec: ScreeningRecord): string {
  if (rec.labResultStatus === 'positive') {
    return rec.hpvGenotype ? `Positive (${rec.hpvGenotype})` : 'Positive (พบเชื้อ HPV)';
  }
  if (rec.labResultStatus === 'negative') {
    return 'Negative (ไม่พบเชื้อ)';
  }
  if (rec.labResultStatus === 'unsatisfactory') {
    return 'สิ่งส่งตรวจไม่เหมาะสม (เก็บใหม่)';
  }
  return 'รอผลตรวจแล็บ';
}

function getClinicalFollowUpGuidance(rec: ScreeningRecord): string {
  if (rec.labResultNote.trim()) return rec.labResultNote.trim();
  if (rec.labResultStatus === 'positive') {
    if (/(16|18)/.test(rec.hpvGenotype)) {
      return 'ตรวจพบเชื้อ HPV สายพันธุ์ความเสี่ยงสูง (16/18) แนะนำส่งต่อพบสูตินรีแพทย์เพื่อส่องกล้องปากมดลูก (Colposcopy)';
    }
    return 'ตรวจพบเชื้อ High-Risk HPV (Non-16/18) แนะนำตรวจเซลล์วิทยา (Liquid-based Cytology) หรือติดตามใกล้ชิดภายใน 1 ปี ตามแนวทางเวชปฏิบัติ';
  }
  if (rec.labResultStatus === 'negative') {
    return 'ไม่พบเชื้อ HPV ชนิดความเสี่ยงสูง (14 High-Risk Genotypes) แนะนำตรวจคัดกรองมะเร็งปากมดลูกซ้ำตามรอบปกติทุก 5 ปี';
  }
  if (rec.labResultStatus === 'unsatisfactory') {
    return 'สิ่งส่งตรวจไม่เพียงพอหรือมีข้อจำกัดต่อการวิเคราะห์ กรุณาติดต่อสถานพยาบาลเพื่อนัดเก็บสิ่งส่งตรวจใหม่อีกครั้ง';
  }
  return 'อยู่ระหว่างรอผลการตรวจวิเคราะห์จากห้องปฏิบัติการ กรุณาติดตามผลกับเจ้าหน้าที่ตามวันนัดแจ้งผล';
}

function OfficialPatientLabReportSheet({
  rec,
  clinicSettings,
  printedBy,
  pageIndex,
  totalPages,
}: {
  rec: ScreeningRecord;
  clinicSettings: ClinicSettings;
  printedBy: string;
  pageIndex?: number;
  totalPages?: number;
}) {
  const clinicDisplay =
    rec.clinicName || clinicSettings.clinicName || 'สถานพยาบาลคัดกรอง HPV DNA';
  const specimenId = buildDefaultSpecimenId(rec);

  const schedule = calculateHpvFollowUpSchedule({
    collectionDate: rec.collectionDate || toLocalIsoDate(rec.createdAtMs),
    collectionMethod: rec.collectionMethod,
    highRiskAge15To29: rec.highRiskAge15To29,
  });
  const recommendedYears: 1 | 5 =
    rec.labResultStatus === 'positive' || rec.highRiskAge15To29 ? 1 : 5;
  const nextIso =
    recommendedYears === 1 ? schedule.nextScreening1YearIso : schedule.nextScreening5YearIso;

  const resultBorderClass =
    rec.labResultStatus === 'positive'
      ? 'border-2 border-rose-800 bg-rose-50/40'
      : rec.labResultStatus === 'negative'
        ? 'border-2 border-emerald-800 bg-emerald-50/40'
        : rec.labResultStatus === 'unsatisfactory'
          ? 'border-2 border-amber-800 bg-amber-50/40'
          : 'border-2 border-slate-800 bg-slate-50';

  const resultBadgeText =
    rec.labResultStatus === 'negative'
      ? 'NORMAL / NEGATIVE'
      : rec.labResultStatus === 'positive'
        ? 'ABNORMAL / POSITIVE'
        : rec.labResultStatus === 'unsatisfactory'
          ? 'UNSATISFACTORY'
          : 'PENDING';

  const qrVerifyPayload = JSON.stringify({
    doc: 'HPV-DNA-LAB-REPORT',
    clinic: clinicDisplay,
    specimenId,
    hn: rec.hn || '-',
    authen: rec.authenCode || '-',
    patient: rec.fullName,
    result: rec.labResultStatus,
    genotype: rec.hpvGenotype || '',
    reportDate: rec.labResultDate || '',
  });

  const printedAtLabel = new Date().toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="bg-white text-black space-y-3.5">
      {/* Official Header */}
      <div className="border-b-2 border-black pb-2.5 flex items-start justify-between gap-4">
        <div>
          <div className="text-[8.5pt] font-semibold tracking-wide text-slate-700">
            เอกสารรายงานผลการตรวจทางห้องปฏิบัติการอย่างเป็นทางการ · สำหรับผู้รับบริการ
          </div>
          <div className="text-[13.5pt] font-bold mt-0.5">{clinicDisplay}</div>
          <h1 className="text-[14pt] font-bold leading-snug">
            ใบรายงานผลการตรวจคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test
          </h1>
          <p className="text-[8.5pt] text-slate-700 mt-0.5">
            Official Cervical Cancer Screening Laboratory Report (V.160923)
          </p>
        </div>

        <div className="text-right text-[8pt] font-mono border border-black rounded px-2.5 py-1.5 shrink-0 bg-slate-50/70 space-y-0.5">
          <div>
            <span className="font-sans font-bold">เลขสิ่งส่งตรวจ: </span>
            <span>{specimenId}</span>
          </div>
          <div>
            <span className="font-sans font-bold">HN: </span>
            <span>{rec.hn || '-'}</span>
          </div>
          <div>
            <span className="font-sans font-bold">Authen: </span>
            <span>{rec.authenCode || '-'}</span>
          </div>
          {typeof pageIndex === 'number' && typeof totalPages === 'number' && totalPages > 1 && (
            <div className="font-sans text-[7.5pt] text-slate-600 pt-0.5 border-t border-slate-300">
              ชุดที่ {pageIndex + 1} / {totalPages}
            </div>
          )}
        </div>
      </div>

      {/* Patient & Specimen Information */}
      <div className="border border-black rounded overflow-hidden text-[9.5pt]">
        <div className="bg-slate-100 border-b border-black px-3 py-1 font-bold text-[9pt]">
          1. ข้อมูลผู้รับบริการและรายละเอียดสิ่งส่งตรวจ (Patient &amp; Specimen Information)
        </div>
        <div className="p-3 space-y-1.5">
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-7">
              <span className="font-bold">ชื่อ-นามสกุล: </span>
              <span className="font-semibold">{rec.fullName}</span>
            </div>
            <div className="col-span-5 text-right font-mono">
              <span className="font-bold font-sans">เลขประจำตัวประชาชน: </span>
              <span>{formatThaiNationalId(rec.nationalId)}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-4">
              <span className="font-bold">วันเดือนปีเกิด: </span>
              <span>{rec.birthDate ? formatThaiDate(rec.birthDate) : '-'}</span>
            </div>
            <div className="col-span-3">
              <span className="font-bold">อายุ: </span>
              <span>{rec.age} ปี</span>
            </div>
            <div className="col-span-5 text-right font-mono">
              <span className="font-bold font-sans">เบอร์โทรศัพท์: </span>
              <span>{rec.phone || '-'}</span>
            </div>
          </div>

          {rec.address && (
            <div>
              <span className="font-bold">ที่อยู่: </span>
              <span>{rec.address}</span>
            </div>
          )}

          <div className="grid grid-cols-12 gap-2 pt-1.5 border-t border-slate-300">
            <div className="col-span-6">
              <span className="font-bold">วันที่เก็บตัวอย่าง: </span>
              <span>{formatThaiDateLong(schedule.baseDateIso)}</span>
            </div>
            <div className="col-span-6 text-right">
              <span className="font-bold">วิธีการเก็บสิ่งส่งตรวจ: </span>
              <span>
                {rec.collectionMethod === 'self'
                  ? 'เก็บด้วยตนเอง (HPV Self-sampling)'
                  : 'เก็บโดยเจ้าหน้าที่'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-8">
              <span className="font-bold">วิธีวิเคราะห์ทางห้องปฏิบัติการ: </span>
              <span>HPV DNA Test (High-Risk 14 Genotypes: 16, 18 &amp; Non-16/18)</span>
            </div>
            <div className="col-span-4 text-right">
              <span className="font-bold">วันที่รายงานผล: </span>
              <span className="font-mono">
                {rec.labResultDate ? formatThaiDate(rec.labResultDate) : 'รอระบุ'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Highlighted Official Lab Result Box */}
      <div className={`rounded p-3.5 space-y-2.5 ${resultBorderClass}`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-400 pb-1.5">
          <span className="text-[10pt] font-bold">
            2. ผลการตรวจวิเคราะห์ทางห้องปฏิบัติการ (Laboratory Examination Result)
          </span>
          <span className="text-[8.5pt] font-mono font-bold px-2 py-0.5 border border-black rounded bg-white">
            {resultBadgeText}
          </span>
        </div>

        <div className="text-[14pt] font-bold tracking-tight">
          {rec.labResultStatus === 'negative' && 'NEGATIVE — ไม่พบเชื้อ HPV ชนิดความเสี่ยงสูง'}
          {rec.labResultStatus === 'positive' && 'POSITIVE — ตรวจพบเชื้อ HPV ชนิดความเสี่ยงสูง'}
          {rec.labResultStatus === 'unsatisfactory' &&
            'UNSATISFACTORY — สิ่งส่งตรวจไม่เหมาะสมต่อการวิเคราะห์'}
          {rec.labResultStatus === 'pending' && 'PENDING — อยู่ระหว่างรอผลการตรวจจากห้องปฏิบัติการ'}
        </div>

        {rec.labResultStatus === 'positive' && (
          <div className="text-[10.5pt] font-bold border border-rose-800 bg-white rounded px-3 py-1.5 inline-block">
            สายพันธุ์ที่ตรวจพบ (Genotype): {rec.hpvGenotype || 'High-Risk HPV (ไม่ระบุสายพันธุ์)'}
          </div>
        )}

        <div className="text-[9.5pt] leading-relaxed bg-white/80 border border-slate-300 rounded p-2.5">
          <span className="font-bold">คำแปลผลและคำแนะนำสำหรับผู้รับบริการ: </span>
          <span>{getClinicalFollowUpGuidance(rec)}</span>
        </div>
      </div>

      {/* Follow-up Summary */}
      {rec.labResultStatus !== 'unsatisfactory' && (
        <div className="border border-black rounded p-2.5 text-[9.5pt] flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold">กำหนดนัดตรวจคัดกรอง / ติดตามครั้งถัดไป: </span>
            <span className="font-semibold">
              {rec.labResultStatus === 'positive' && /(16|18)/.test(rec.hpvGenotype)
                ? 'นัดส่งต่อพบสูตินรีแพทย์เพื่อส่องกล้อง Colposcopy โดยเร็ว'
                : `${formatThaiDateLong(nextIso)} (${formatThaiDate(nextIso)} · รอบ ${recommendedYears} ปี)`}
            </span>
          </div>
          <div className="text-[8.5pt] text-slate-700 font-medium">
            {rec.highRiskAge15To29 ? 'กลุ่มเสี่ยงสูง 15–29 ปี' : 'เกณฑ์คัดกรองมาตรฐาน'}
          </div>
        </div>
      )}

      {/* Signatures & Verification QR */}
      <div className="pt-4 grid grid-cols-12 gap-4 items-end text-[9pt]">
        <div className="col-span-2 flex flex-col items-center justify-center">
          <div className="p-1.5 border border-slate-400 rounded bg-white">
            <QRCodeSVG value={qrVerifyPayload} size={62} level="M" />
          </div>
          <span className="text-[7pt] font-mono text-slate-600 mt-1">Verify Result</span>
        </div>

        <div className="col-span-5 text-center space-y-1">
          <div>ลงชื่อ .......................................................</div>
          <div>({rec.staffSignedName || 'เจ้าหน้าที่คัดกรอง / ผู้รายงานผล'})</div>
          <div className="text-[7.5pt] text-slate-600">ผู้ตรวจสอบและรายงานผล · วันที่ ....../....../......</div>
        </div>

        <div className="col-span-5 text-center space-y-1">
          <div>ลงชื่อ .......................................................</div>
          <div>({rec.fullName})</div>
          <div className="text-[7.5pt] text-slate-600">ผู้รับบริการ / ผู้รับทราบผล · วันที่ ....../....../......</div>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-300 flex flex-wrap justify-between gap-2 text-[7.5pt] text-slate-600">
        <span>
          ผู้จัดทำเอกสาร: {printedBy} · กรุณานำใบรายงานผลฉบับนี้มาแสดงเมื่อมารับการตรวจติดตามครั้งถัดไป
        </span>
        <span>พิมพ์เมื่อ {printedAtLabel}</span>
      </div>
    </div>
  );
}

export function LabReportView({
  config,
  clinicSettings,
  previewOnly = false,
}: {
  config: LabReportConfig;
  clinicSettings: ClinicSettings;
  previewOnly?: boolean;
}) {
  const clinicDisplay =
    config.record?.clinicName || clinicSettings.clinicName || 'สถานพยาบาลคัดกรอง HPV DNA';

  if (config.mode === 'individual' && config.record) {
    return (
      <OfficialPatientLabReportSheet
        rec={config.record}
        clinicSettings={clinicSettings}
        printedBy={config.printedBy}
      />
    );
  }

  if (config.mode === 'batch_individual') {
    const batch = config.records;
    if (batch.length === 0) {
      return (
        <div className="p-6 text-center text-sm text-slate-600">
          ไม่มีรายชื่อผู้รับบริการที่เลือกสำหรับพิมพ์ใบรายงานผลแบบกลุ่ม
        </div>
      );
    }

    if (previewOnly) {
      return (
        <div className="space-y-6">
          {batch.map((rec, idx) => (
            <div key={rec.id} className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 px-1">
                <span>
                  ใบรายงานผลที่ {idx + 1} / {batch.length} · {rec.fullName}
                  {rec.hn ? ` (HN: ${rec.hn})` : ''}
                </span>
                <span className="font-mono">{getLabStatusText(rec)}</span>
              </div>
              <div className="bg-white border border-slate-300 shadow-sm p-6 sm:p-8">
                <OfficialPatientLabReportSheet
                  rec={rec}
                  clinicSettings={clinicSettings}
                  printedBy={config.printedBy}
                  pageIndex={idx}
                  totalPages={batch.length}
                />
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div>
        {batch.map((rec, idx) => (
          <div
            key={rec.id}
            className={idx < batch.length - 1 ? 'print-page-break' : undefined}
          >
            <OfficialPatientLabReportSheet
              rec={rec}
              clinicSettings={clinicSettings}
              printedBy={config.printedBy}
              pageIndex={idx}
              totalPages={batch.length}
            />
          </div>
        ))}
      </div>
    );
  }

  // Weekly Lab Result Summary Report
  const allBuckets = groupRecordsByWeek(config.records);
  const selectedBuckets =
    config.selectedWeekKey === 'all'
      ? allBuckets
      : allBuckets.filter((b) => b.weekStartIso === config.selectedWeekKey);

  const flatRecords = selectedBuckets.flatMap((b) => b.records);
  const totalCount = flatRecords.length;
  const negCount = flatRecords.filter((r) => r.labResultStatus === 'negative').length;
  const posCount = flatRecords.filter((r) => r.labResultStatus === 'positive').length;
  const unsatCount = flatRecords.filter((r) => r.labResultStatus === 'unsatisfactory').length;
  const pendingCount = flatRecords.filter((r) => r.labResultStatus === 'pending').length;
  const overdueCount = flatRecords.filter((r) => {
    if (r.labResultStatus !== 'pending') return false;
    return getDaysSinceIsoDate(r.collectionDate || toLocalIsoDate(r.createdAtMs)) > 14;
  }).length;

  const detailRecords =
    config.selectedWeekKey !== 'all' || config.includeAllPatientsInWeekly
      ? flatRecords
      : flatRecords.filter(
          (r) =>
            r.labResultStatus === 'positive' ||
            r.labResultStatus === 'unsatisfactory' ||
            (r.labResultStatus === 'pending' &&
              getDaysSinceIsoDate(r.collectionDate || toLocalIsoDate(r.createdAtMs)) > 14),
        );

  const weekHeading =
    config.selectedWeekKey === 'all'
      ? `ทุกสัปดาห์ (${selectedBuckets.length} สัปดาห์)`
      : `สัปดาห์ ${selectedBuckets[0]?.label ?? formatThaiDate(config.selectedWeekKey)}`;

  return (
    <div className="bg-white text-black space-y-4">
      {/* Header */}
      <div className="border-b-2 border-black pb-2.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12pt] font-bold">{clinicDisplay}</div>
            <h1 className="text-[13.5pt] font-bold mt-0.5">
              รายงานสรุปผลการตรวจแล็บ HPV DNA Test ประจำสัปดาห์
            </h1>
            <p className="text-[9pt] text-slate-700 mt-0.5">
              ช่วงเวลาที่รายงาน: {weekHeading} · จำนวนทั้งหมด {totalCount} ราย
            </p>
          </div>
          <div className="text-right text-[8pt] font-mono shrink-0">
            <div>V.160923</div>
            <div>
              {new Date().toLocaleDateString('th-TH', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-5 border border-black rounded overflow-hidden text-center text-[9pt] divide-x divide-black">
        <div className="p-2">
          <div className="text-[7.5pt] text-slate-700">ทั้งหมด</div>
          <div className="text-[12pt] font-bold tabular-nums">{totalCount}</div>
        </div>
        <div className="p-2 bg-emerald-50/40">
          <div className="text-[7.5pt] text-emerald-900">Negative</div>
          <div className="text-[12pt] font-bold text-emerald-900 tabular-nums">{negCount}</div>
        </div>
        <div className="p-2 bg-rose-50/40">
          <div className="text-[7.5pt] text-rose-900">Positive</div>
          <div className="text-[12pt] font-bold text-rose-900 tabular-nums">{posCount}</div>
        </div>
        <div className="p-2 bg-amber-50/40">
          <div className="text-[7.5pt] text-amber-900">เก็บใหม่</div>
          <div className="text-[12pt] font-bold text-amber-900 tabular-nums">{unsatCount}</div>
        </div>
        <div className="p-2">
          <div className="text-[7.5pt] text-slate-700">รอผล (เกิน 14 วัน)</div>
          <div className="text-[12pt] font-bold tabular-nums">
            {pendingCount} <span className="text-[8pt] font-normal">({overdueCount})</span>
          </div>
        </div>
      </div>

      {/* Weekly Breakdown Table */}
      <div className="print-avoid-break">
        <h2 className="text-[10pt] font-bold mb-1.5">1. ตารางสรุปยอดผลการตรวจแล็บรายสัปดาห์</h2>
        <table className="w-full border-collapse border border-black text-[8.5pt]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black px-2 py-1.5 text-left">สัปดาห์ (จันทร์–อาทิตย์)</th>
              <th className="border border-black px-2 py-1.5 text-right">รวม</th>
              <th className="border border-black px-2 py-1.5 text-right">Negative</th>
              <th className="border border-black px-2 py-1.5 text-right">Positive</th>
              <th className="border border-black px-2 py-1.5 text-right">HPV 16/18</th>
              <th className="border border-black px-2 py-1.5 text-right">Non-16/18</th>
              <th className="border border-black px-2 py-1.5 text-right">เก็บใหม่</th>
              <th className="border border-black px-2 py-1.5 text-right">รอผล (&gt;14ว.)</th>
            </tr>
          </thead>
          <tbody>
            {selectedBuckets.map((b) => (
              <tr key={b.weekStartIso}>
                <td className="border border-black px-2 py-1 font-mono">{b.label}</td>
                <td className="border border-black px-2 py-1 text-right font-bold tabular-nums">
                  {b.total}
                </td>
                <td className="border border-black px-2 py-1 text-right tabular-nums">
                  {b.negative}
                </td>
                <td className="border border-black px-2 py-1 text-right font-bold tabular-nums">
                  {b.positive}
                </td>
                <td className="border border-black px-2 py-1 text-right tabular-nums">
                  {b.hpv16Or18}
                </td>
                <td className="border border-black px-2 py-1 text-right tabular-nums">
                  {b.hpvOther}
                </td>
                <td className="border border-black px-2 py-1 text-right tabular-nums">
                  {b.unsatisfactory}
                </td>
                <td className="border border-black px-2 py-1 text-right tabular-nums">
                  {b.pending} ({b.overdue14})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Patient Detail List */}
      <div>
        <h2 className="text-[10pt] font-bold mb-1.5">
          {config.selectedWeekKey !== 'all' || config.includeAllPatientsInWeekly
            ? `2. รายชื่อผู้รับบริการและผลการตรวจแล็บ (${detailRecords.length} ราย)`
            : `2. รายชื่อเคสที่ต้องติดตามดูแล (Positive / เก็บใหม่ / รอผลเกิน 14 วัน · ${detailRecords.length} ราย)`}
        </h2>
        {detailRecords.length === 0 ? (
          <div className="border border-slate-400 rounded p-3 text-[8.5pt] text-slate-700">
            ไม่พบรายการที่ต้องติดตามเพิ่มเติมในช่วงเวลานี้
          </div>
        ) : (
          <table className="w-full border-collapse border border-black text-[8pt]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black px-1.5 py-1 text-center w-8">#</th>
                <th className="border border-black px-1.5 py-1 text-left">HN / ชื่อ-นามสกุล</th>
                <th className="border border-black px-1.5 py-1 text-left">โทรติดต่อ</th>
                <th className="border border-black px-1.5 py-1 text-center">วันที่เก็บ</th>
                <th className="border border-black px-1.5 py-1 text-left">ผลการตรวจ / สายพันธุ์</th>
                <th className="border border-black px-1.5 py-1 text-left">หมายเหตุ / การติดตาม</th>
              </tr>
            </thead>
            <tbody>
              {detailRecords.map((rec, idx) => {
                const pendingDays =
                  rec.labResultStatus === 'pending'
                    ? getDaysSinceIsoDate(rec.collectionDate || toLocalIsoDate(rec.createdAtMs))
                    : 0;
                return (
                  <tr key={rec.id} className="print-avoid-break">
                    <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      <div className="font-bold">{rec.fullName}</div>
                      <div className="font-mono text-[7pt] text-slate-700">
                        HN: {rec.hn || '-'} · อายุ {rec.age} ปี
                      </div>
                    </td>
                    <td className="border border-black px-1.5 py-1 font-mono whitespace-nowrap">
                      {rec.phone}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-center font-mono whitespace-nowrap">
                      {formatThaiDate(rec.collectionDate || toLocalIsoDate(rec.createdAtMs))}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      <div className="font-semibold">{getLabStatusText(rec)}</div>
                      {rec.labResultStatus === 'pending' && pendingDays > 14 && (
                        <div className="text-[7pt] font-bold">รอผลมาแล้ว {pendingDays} วัน</div>
                      )}
                      {rec.labResultDate && (
                        <div className="text-[7pt] font-mono">
                          ออกผล: {formatThaiDate(rec.labResultDate)}
                        </div>
                      )}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      {rec.labResultNote ||
                        (rec.labResultStatus === 'positive'
                          ? 'ติดต่อแจ้งผลและนัดติดตาม'
                          : rec.labResultStatus === 'unsatisfactory'
                            ? 'นัดเก็บตัวอย่างใหม่'
                            : '-')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-slate-400 flex justify-between text-[8pt] text-slate-700">
        <span>ผู้จัดทำรายงาน: {config.printedBy}</span>
        <span>
          พิมพ์เมื่อ{' '}
          {new Date().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
      </div>
    </div>
  );
}

export function PrintableLabReport({
  config,
  clinicSettings,
}: {
  config: LabReportConfig;
  clinicSettings: ClinicSettings;
}) {
  return (
    <div className="print-only-sheet print-a4-form text-black">
      <LabReportView config={config} clinicSettings={clinicSettings} />
    </div>
  );
}
