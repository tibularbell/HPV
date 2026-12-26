import { Scissors } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { ClinicSettings, ScreeningFormData } from '../types/screening';
import {
  calculateHpvFollowUpSchedule,
  formatThaiDate,
  formatThaiDateLong,
  formatThaiNationalId,
} from '../utils/thaiValidation';

export type AppointmentCardLayout = 'card' | 'a5';

export interface AppointmentCardConfig {
  data: ScreeningFormData;
  intervalYears: 1 | 5;
  layout: AppointmentCardLayout;
  staffNote: string;
}

interface AppointmentCardViewProps extends AppointmentCardConfig {
  clinicSettings: ClinicSettings;
  isPrintMode?: boolean;
}

export function AppointmentCardView({
  data,
  intervalYears,
  layout,
  staffNote,
  clinicSettings,
  isPrintMode = false,
}: AppointmentCardViewProps) {
  const clinicDisplay = data.clinicName || clinicSettings.clinicName || 'สถานพยาบาลคัดกรอง HPV DNA';
  const schedule = calculateHpvFollowUpSchedule({
    collectionDate: data.collectionDate,
    collectionMethod: data.collectionMethod,
    highRiskAge15To29: data.highRiskAge15To29,
  });

  const nextScreeningIso =
    intervalYears === 1 ? schedule.nextScreening1YearIso : schedule.nextScreening5YearIso;

  const qrValue = clinicSettings.qrGuideUrl || clinicSettings.qrVideoUrl || 'https://www.nhso.go.th';

  if (layout === 'card') {
    return (
      <div className={isPrintMode ? 'inline-block' : 'mx-auto w-fit'}>
        <div className="flex items-center justify-between text-[9px] text-slate-500 mb-1 px-0.5">
          <span className="inline-flex items-center gap-1">
            <Scissors className="w-3 h-3" />
            <span>ตัดตามรอยประ (บัตรพกพา 14.8 × 10.5 ซม.)</span>
          </span>
          <span className="font-mono">HPV DNA Card</span>
        </div>

        <div className="w-[148mm] min-h-[105mm] border border-dashed border-slate-500 p-[2.5mm] bg-white text-black box-border">
          <div className="h-full border-2 border-slate-900 rounded-md p-3 flex flex-col justify-between gap-2">
            {/* Top Clinic & Title Header */}
            <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-slate-900">
              <div className="min-w-0">
                <div className="text-[11pt] font-bold leading-tight truncate">{clinicDisplay}</div>
                <div className="text-[8.5pt] font-semibold text-slate-800 mt-0.5">
                  บัตรนัดหมายติดตามผลตรวจคัดกรองมะเร็งปากมดลูก (HPV DNA Test)
                </div>
              </div>
              <div className="text-right shrink-0 text-[8pt] font-mono leading-tight">
                <div>HN: {data.hn || '-'}</div>
                <div>ตรวจ: {formatThaiDate(schedule.baseDateIso)}</div>
              </div>
            </div>

            {/* Patient Details */}
            <div className="grid grid-cols-12 gap-x-2 gap-y-0.5 text-[8.5pt] leading-snug">
              <div className="col-span-7 truncate">
                <span className="font-semibold">ชื่อ-สกุล: </span>
                <span>{data.fullName || '................................................'}</span>
              </div>
              <div className="col-span-5 text-right font-mono truncate">
                <span className="font-semibold font-sans">เลขบัตร: </span>
                <span>{data.nationalId ? formatThaiNationalId(data.nationalId) : '-'}</span>
              </div>
              <div className="col-span-7 truncate">
                <span className="font-semibold">วิธีเก็บตัวอย่าง: </span>
                <span>
                  {data.collectionMethod === 'self'
                    ? 'เก็บด้วยตนเอง (Self-sampling)'
                    : 'เก็บโดยเจ้าหน้าที่'}
                </span>
              </div>
              <div className="col-span-5 text-right truncate">
                <span className="font-semibold">โทร: </span>
                <span className="font-mono">{data.phone || '-'}</span>
              </div>
            </div>

            {/* Appointment Boxes */}
            <div className="grid grid-cols-2 gap-2">
              <div className="border border-slate-900 rounded p-2 bg-slate-50">
                <div className="text-[7.5pt] font-semibold text-slate-700">
                  1. นัดฟังผลตรวจ Lab (+14 วัน)
                </div>
                <div className="text-[10.5pt] font-bold leading-tight mt-0.5">
                  {formatThaiDateLong(schedule.labResultFollowUpIso)}
                </div>
                <div className="text-[7.5pt] font-mono text-slate-700 mt-0.5">
                  ({formatThaiDate(schedule.labResultFollowUpIso)})
                </div>
              </div>

              <div className="border-2 border-slate-900 rounded p-2 bg-teal-50/50">
                <div className="text-[7.5pt] font-semibold text-slate-900">
                  2. นัดคัดกรองรอบถัดไป (+{intervalYears} ปี)
                </div>
                <div className="text-[10.5pt] font-bold leading-tight mt-0.5">
                  {formatThaiDateLong(nextScreeningIso)}
                </div>
                <div className="text-[7.5pt] text-slate-800 mt-0.5">
                  <span className="font-mono">({formatThaiDate(nextScreeningIso)})</span>
                  {' · '}
                  <span>{intervalYears === 1 ? 'ติดตามใกล้ชิด 1 ปี' : 'ผลปกติตรวจซ้ำ 5 ปี'}</span>
                </div>
              </div>
            </div>

            {/* Self-sampling 7-day specimen notice */}
            {data.collectionMethod === 'self' && (
              <div className="border border-slate-800 rounded px-2 py-1 text-[7.5pt] leading-tight bg-sky-50/60">
                <strong>Self-sampling:</strong> ส่งตัวอย่างคืนภายใน{' '}
                <strong>{formatThaiDateLong(schedule.specimenDeadlineIso)}</strong>{' '}
                (เก็บที่อุณหภูมิ 2–8 °C ห้ามแช่แข็ง)
              </div>
            )}

            {/* Footer Notes + QR + Staff Signer */}
            <div className="flex items-end justify-between gap-2.5 pt-1 border-t border-slate-300">
              <div className="flex-1 text-[7.2pt] leading-snug text-slate-800 space-y-0.5">
                {staffNote.trim() ? (
                  <div>
                    <span className="font-bold">หมายเหตุ: </span>
                    <span>{staffNote.trim()}</span>
                  </div>
                ) : (
                  <div>
                    <strong>คำแนะนำ:</strong> นำบัตรประชาชนและบัตรนัดนี้มาด้วยทุกครั้ง
                    หากมีเลือดออกผิดปกติทางช่องคลอดให้รีบพบแพทย์ก่อนวันนัด
                  </div>
                )}
                <div className="pt-1 flex items-center justify-between text-[7.5pt]">
                  <span>
                    ผู้นัด: {data.staffSignedName ? data.staffSignedName : '................................'}
                  </span>
                  <span className="font-mono text-[7pt] text-slate-600">V.160923</span>
                </div>
              </div>

              <div className="shrink-0 text-center border border-slate-400 rounded p-1 bg-white">
                <QRCodeSVG value={qrValue} size={46} level="M" />
                <div className="text-[6pt] leading-none mt-0.5 font-medium">คำแนะนำตรวจ</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // A5 Full Sheet Layout (148mm x 210mm)
  return (
    <div
      className={`${
        isPrintMode ? 'w-full' : 'w-[148mm] mx-auto border border-slate-300 shadow-sm p-[8mm]'
      } bg-white text-black box-border`}
    >
      <div className="border-2 border-slate-900 rounded-lg p-4 space-y-3.5">
        {/* Header */}
        <div className="text-center pb-2.5 border-b-2 border-slate-900">
          <div className="text-[13pt] font-bold leading-tight">{clinicDisplay}</div>
          <div className="text-[11pt] font-bold mt-1">
            บัตรนัดหมายติดตามผลตรวจคัดกรองมะเร็งปากมดลูก (HPV DNA Test)
          </div>
          <div className="text-[8.5pt] text-slate-700 mt-0.5">
            เอกสารสำหรับผู้รับบริการนำกลับบ้าน · กรุณานำมาแสดงในวันฟังผลและวันนัดตรวจรอบถัดไป
          </div>
        </div>

        {/* Patient Info Box */}
        <div className="border border-slate-400 rounded-md p-3 space-y-1.5 text-[9.5pt]">
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-8">
              <span className="font-bold">ชื่อ-นามสกุล: </span>
              <span>{data.fullName || '............................................................'}</span>
            </div>
            <div className="col-span-4 text-right font-mono">
              <span className="font-bold font-sans">HN: </span>
              <span>{data.hn || '-'}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-7 font-mono">
              <span className="font-bold font-sans">เลขบัตรประชาชน: </span>
              <span>{data.nationalId ? formatThaiNationalId(data.nationalId) : '-'}</span>
            </div>
            <div className="col-span-5 text-right">
              <span className="font-bold">อายุ: </span>
              <span>{data.age > 0 ? `${data.age} ปี` : '-'}</span>
              {' · '}
              <span className="font-bold">โทร: </span>
              <span className="font-mono">{data.phone || '-'}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 pt-0.5 border-t border-slate-200">
            <div className="col-span-6">
              <span className="font-bold">วันที่เก็บตัวอย่าง: </span>
              <span>{formatThaiDateLong(schedule.baseDateIso)}</span>
            </div>
            <div className="col-span-6 text-right">
              <span className="font-bold">วิธีเก็บ: </span>
              <span>
                {data.collectionMethod === 'self'
                  ? 'เก็บด้วยตนเอง (Self-sampling)'
                  : 'เก็บโดยเจ้าหน้าที่'}
              </span>
            </div>
          </div>
        </div>

        {/* Highlighted Schedule Cards */}
        <div className="space-y-2.5">
          <div className="border border-slate-900 rounded-md p-3 bg-slate-50">
            <div className="flex items-center justify-between">
              <span className="text-[9pt] font-bold text-slate-800">
                1. วันนัดฟังผลตรวจทางห้องปฏิบัติการ (+14 วัน)
              </span>
              <span className="text-[8.5pt] font-mono text-slate-600">
                {formatThaiDate(schedule.labResultFollowUpIso)}
              </span>
            </div>
            <div className="text-[13pt] font-bold mt-1">
              {formatThaiDateLong(schedule.labResultFollowUpIso)}
            </div>
            <div className="text-[8pt] text-slate-700 mt-0.5">
              ติดต่อสอบถามผลตรวจหรือเข้ารับคำปรึกษาจากเจ้าหน้าที่ตามวันเวลาทำการของสถานพยาบาล
            </div>
          </div>

          <div className="border-2 border-slate-900 rounded-md p-3 bg-teal-50/40">
            <div className="flex items-center justify-between">
              <span className="text-[9.5pt] font-bold text-slate-900">
                2. วันนัดตรวจคัดกรอง HPV DNA รอบถัดไป (+{intervalYears} ปี)
              </span>
              <span className="text-[8.5pt] font-mono text-slate-800">
                {formatThaiDate(nextScreeningIso)}
              </span>
            </div>
            <div className="text-[13.5pt] font-bold mt-1">
              {formatThaiDateLong(nextScreeningIso)}
            </div>
            <div className="text-[8pt] text-slate-800 mt-0.5">
              {intervalYears === 1
                ? 'แนวทางติดตามใกล้ชิด 1 ปี (กรณีกลุ่มเสี่ยงสูง หรือรอประเมินซ้ำตามดุลยพินิจแพทย์)'
                : 'แนวทางมาตรฐานกรณีผลตรวจไม่พบเชื้อ HPV ความเสี่ยงสูง (ตรวจคัดกรองซ้ำทุก 5 ปี)'}
            </div>
          </div>

          {data.collectionMethod === 'self' && (
            <div className="border border-slate-900 rounded-md p-2.5 bg-sky-50/50">
              <div className="flex items-center justify-between">
                <span className="text-[9pt] font-bold">
                  3. กำหนดนำส่งสิ่งส่งตรวจ Self-sampling (+7 วัน)
                </span>
                <span className="text-[8.5pt] font-mono">
                  {formatThaiDate(schedule.specimenDeadlineIso)}
                </span>
              </div>
              <div className="text-[11pt] font-bold mt-0.5">
                ภายในวันที่ {formatThaiDateLong(schedule.specimenDeadlineIso)}
              </div>
              <div className="text-[8pt] text-slate-800 mt-0.5">
                หากไม่สามารถนำส่งทันที ให้เก็บรักษาในตู้เย็นช่องธรรมดา (2–8 °C) ห้ามแช่ช่องแข็ง
              </div>
            </div>
          )}
        </div>

        {/* Staff Note */}
        {staffNote.trim() && (
          <div className="border border-slate-500 rounded-md p-2.5 text-[8.5pt]">
            <span className="font-bold">หมายเหตุเพิ่มเติมจากเจ้าหน้าที่: </span>
            <span>{staffNote.trim()}</span>
          </div>
        )}

        {/* Preparation Instructions */}
        <div className="border border-slate-300 rounded-md p-2.5 text-[8pt] leading-relaxed space-y-1">
          <div className="font-bold text-[8.5pt]">คำแนะนำสำหรับผู้รับบริการ:</div>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>นำบัตรประจำตัวประชาชนและบัตรนัดหมายฉบับนี้มาด้วยทุกครั้งที่มารับบริการ</li>
            <li>สำหรับวันนัดตรวจครั้งถัดไป ควรงดมีเพศสัมพันธ์ งดใช้ยาเหน็บหรือสวนล้างช่องคลอด 24–48 ชั่วโมง</li>
            <li>ควรเข้ารับการตรวจในช่วงที่ไม่มีประจำเดือน (หลังประจำเดือนหมดสนิทอย่างน้อย 5–7 วัน)</li>
            <li>หากมีเลือดออกผิดปกติทางช่องคลอด ตกขาวมีกลิ่นผิดปกติ หรือปวดท้องน้อย ให้รีบพบแพทย์ทันที</li>
          </ul>
        </div>

        {/* QR Codes & Staff Signature */}
        <div className="grid grid-cols-12 gap-3 items-end pt-2 border-t border-slate-300">
          <div className="col-span-7 flex items-center gap-3">
            <div className="border border-slate-400 rounded p-1.5 text-center w-[76px] bg-white">
              <QRCodeSVG
                value={clinicSettings.qrVideoUrl || 'https://www.nci.go.th'}
                size={54}
                level="M"
              />
              <div className="text-[6.5pt] font-semibold leading-tight mt-1">วิดีโอแนะนำ</div>
            </div>
            <div className="border border-slate-400 rounded p-1.5 text-center w-[76px] bg-white">
              <QRCodeSVG
                value={clinicSettings.qrGuideUrl || 'https://www.nhso.go.th'}
                size={54}
                level="M"
              />
              <div className="text-[6.5pt] font-semibold leading-tight mt-1">คู่มือการตรวจ</div>
            </div>
          </div>

          <div className="col-span-5 text-right text-[8.5pt] space-y-2">
            <div>
              <div>ลงชื่อ ........................................... ผู้นัด</div>
              <div className="mt-0.5">
                ({data.staffSignedName || 'เจ้าหน้าที่คัดกรอง'})
              </div>
            </div>
            <div className="text-[7.5pt] font-mono text-slate-600">
              เอกสารประกอบแบบฟอร์ม V.160923
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PrintableAppointmentCardProps {
  config: AppointmentCardConfig;
  clinicSettings: ClinicSettings;
}

export function PrintableAppointmentCard({
  config,
  clinicSettings,
}: PrintableAppointmentCardProps) {
  return (
    <div
      className={`print-only-sheet text-black ${
        config.layout === 'a5' ? 'print-a5-sheet' : 'print-a4-form'
      }`}
    >
      <AppointmentCardView {...config} clinicSettings={clinicSettings} isPrintMode />
    </div>
  );
}
