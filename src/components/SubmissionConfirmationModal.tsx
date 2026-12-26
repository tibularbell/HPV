import {
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Printer,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ScreeningFormData } from '../types/screening';
import {
  formatSubmissionRefCode,
  formatThaiDateTime,
} from '../utils/teamAlertHelpers';
import {
  calculateHpvFollowUpSchedule,
  formatThaiDateLong,
} from '../utils/thaiValidation';

export interface SubmissionConfirmationData {
  screeningId: string;
  notificationId: string;
  submittedAtMs: number;
  formData: ScreeningFormData;
  isStaffEntry: boolean;
}

interface SubmissionConfirmationModalProps {
  data: SubmissionConfirmationData | null;
  onClose: () => void;
  onPrintA4: (formData: ScreeningFormData) => void;
  onPrintAppointmentCard: (formData: ScreeningFormData, intervalYears: 1 | 5) => void;
}

export function SubmissionConfirmationModal({
  data,
  onClose,
  onPrintA4,
  onPrintAppointmentCard,
}: SubmissionConfirmationModalProps) {
  const [copied, setCopied] = useState(false);

  if (!data) return null;

  const refCode = formatSubmissionRefCode(data.screeningId);
  const schedule = calculateHpvFollowUpSchedule({
    collectionDate: data.formData.collectionDate,
    collectionMethod: data.formData.collectionMethod,
    highRiskAge15To29: data.formData.highRiskAge15To29,
  });

  function handleCopyRef() {
    navigator.clipboard?.writeText(refCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ยืนยันการบันทึกข้อมูลสำเร็จ"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl shadow-xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                บันทึกข้อมูลลงฐานข้อมูลสำเร็จ
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {data.isStaffEntry
                  ? 'บันทึกทะเบียนผู้รับบริการเรียบร้อยแล้ว'
                  : 'ข้อมูลของคุณถูกส่งเข้าสู่ระบบของสถานพยาบาลเรียบร้อยแล้ว'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Reference code banner */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div>
              <div className="text-[11px] font-medium text-slate-500">รหัสอ้างอิงการลงทะเบียน</div>
              <div className="text-lg font-bold font-mono-tabular text-slate-900 tracking-wide">
                {refCode}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>คัดลอกรหัส</span>
                </>
              )}
            </button>
          </div>

          {/* Automatic Team Alert Notice */}
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-teal-50/70 border border-teal-200 text-teal-900 text-xs leading-relaxed">
            <BellRing className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">แจ้งเตือนทีมงานอัตโนมัติเรียบร้อยแล้ว</div>
              <p className="text-teal-800/90 mt-0.5">
                ทีมเจ้าหน้าที่คลินิกได้รับแจ้งเตือนรายการนี้แบบเรียลไทม์เพื่อตรวจสอบข้อมูลและดำเนินการขั้นตอนถัดไป
              </p>
            </div>
          </div>

          {/* Summary details */}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-sm">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500">ชื่อผู้รับบริการ</span>
              <span className="font-medium text-slate-900 text-right">{data.formData.fullName}</span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500">รูปแบบการเก็บตัวอย่าง</span>
              <span className="font-medium text-slate-900 text-right">
                {data.formData.collectionMethod === 'self'
                  ? 'เก็บด้วยตนเอง (Self-sampling)'
                  : 'เก็บโดยเจ้าหน้าที่'}
              </span>
            </div>
            {data.formData.clinicName && (
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500">หน่วยบริการ</span>
                <span className="font-medium text-slate-900 text-right">
                  {data.formData.clinicName}
                </span>
              </div>
            )}
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500">วันเวลาที่บันทึก</span>
              <span className="text-xs font-medium text-slate-800 text-right tabular-nums">
                {formatThaiDateTime(data.submittedAtMs)}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-4 bg-slate-50/50">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <CalendarClock className="w-3.5 h-3.5 text-teal-700" />
                <span>วันนัดฟังผลแล็บโดยประมาณ</span>
              </span>
              <span className="text-xs font-semibold text-teal-800 text-right tabular-nums">
                {formatThaiDateLong(schedule.labResultFollowUpIso)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/70 pb-safe space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onPrintA4(data.formData)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์แบบฟอร์ม A4</span>
            </button>
            <button
              type="button"
              onClick={() => onPrintAppointmentCard(data.formData, schedule.recommendedYears)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-50 transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>พิมพ์บัตรนัด</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 min-h-[44px] text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
          >
            เสร็จสิ้นและกลับไปหน้าแบบฟอร์ม
          </button>
        </div>
      </div>
    </div>
  );
}
