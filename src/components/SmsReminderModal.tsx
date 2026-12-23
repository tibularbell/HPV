import { CheckCircle2, MessageSquare, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CollectionMethod } from '../types/screening';
import { calculateHpvFollowUpSchedule, formatThaiDateLong } from '../utils/thaiValidation';

export interface SmsReminderTarget {
  fullName: string;
  phone: string;
  clinicName: string;
  collectionDate: string;
  collectionMethod: CollectionMethod;
  highRiskAge15To29: boolean;
  preferredIntervalYears?: 1 | 5;
}

export interface SimulatedSmsLogItem {
  id: string;
  sentAt: string;
  phone: string;
  patientName: string;
  templateLabel: string;
  message: string;
}

interface SmsReminderModalProps {
  isOpen: boolean;
  target: SmsReminderTarget | null;
  onClose: () => void;
  onSent?: (logItem: SimulatedSmsLogItem) => void;
}

type SmsTemplateType = 'next_screening' | 'lab_result' | 'self_deadline';

export function SmsReminderModal({
  isOpen,
  target,
  onClose,
  onSent,
}: SmsReminderModalProps) {
  const [templateType, setTemplateType] = useState<SmsTemplateType>('next_screening');
  const [phoneInput, setPhoneInput] = useState('');
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [sessionLogs, setSessionLogs] = useState<SimulatedSmsLogItem[]>([]);

  const schedule = useMemo(() => {
    if (!target) return null;
    return calculateHpvFollowUpSchedule({
      collectionDate: target.collectionDate,
      collectionMethod: target.collectionMethod,
      highRiskAge15To29: target.highRiskAge15To29,
    });
  }, [target]);

  const buildMessage = (
    type: SmsTemplateType,
    t: SmsReminderTarget,
    sched: ReturnType<typeof calculateHpvFollowUpSchedule>,
  ): string => {
    const clinic = t.clinicName.trim() || 'สถานพยาบาล';
    const patient = t.fullName.trim() || 'ผู้รับบริการ';
    const years = t.preferredIntervalYears ?? sched.recommendedYears;
    const nextDateIso =
      years === 1 ? sched.nextScreening1YearIso : sched.nextScreening5YearIso;

    if (type === 'lab_result') {
      return `${clinic} แจ้งคุณ${patient} นัดฟังผลตรวจคัดกรองมะเร็งปากมดลูก (HPV DNA Test) วันที่ ${formatThaiDateLong(
        sched.labResultFollowUpIso,
      )} กรุณานำบัตรประชาชนมาติดต่อรับบริการ`;
    }
    if (type === 'self_deadline') {
      return `${clinic} แจ้งคุณ${patient} กรุณานำส่งชุดเก็บตัวอย่าง HPV Self-sampling (เก็บที่ 2-8 °C) ภายในวันที่ ${formatThaiDateLong(
        sched.specimenDeadlineIso || sched.labResultFollowUpIso,
      )}`;
    }
    return `${clinic} แจ้งคุณ${patient} กำหนดนัดตรวจคัดกรองมะเร็งปากมดลูก (HPV DNA Test) รอบถัดไป (ทุก ${years} ปี) วันที่ ${formatThaiDateLong(
      nextDateIso,
    )} เพื่อสุขภาพที่แข็งแรง`;
  };

  useEffect(() => {
    if (!isOpen || !target || !schedule) return;
    const initialType: SmsTemplateType = 'next_screening';
    setTemplateType(initialType);
    setPhoneInput(target.phone || '');
    setMessageText(buildMessage(initialType, target, schedule));
    setSentSuccess(false);
    setPhoneError('');
  }, [isOpen, target, schedule]);

  if (!isOpen || !target || !schedule) return null;

  function handleTemplateChange(nextType: SmsTemplateType) {
    if (!target || !schedule) return;
    setTemplateType(nextType);
    setMessageText(buildMessage(nextType, target, schedule));
    setSentSuccess(false);
  }

  function handleSimulateSend(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 9) {
      setPhoneError('กรุณาระบุเบอร์โทรศัพท์ผู้รับบริการอย่างน้อย 9 หลัก');
      return;
    }
    if (!messageText.trim()) {
      setPhoneError('กรุณาระบุข้อความ SMS ที่ต้องการจำลองการส่ง');
      return;
    }

    setPhoneError('');
    setIsSending(true);
    setSentSuccess(false);

    const templateLabel =
      templateType === 'next_screening'
        ? 'แจ้งวันนัดรอบถัดไป'
        : templateType === 'lab_result'
          ? 'แจ้งวันนัดฟังผลตรวจ'
          : 'เตือนส่งตัวอย่าง 7 วัน';

    setTimeout(() => {
      const logItem: SimulatedSmsLogItem = {
        id: `sms_${Date.now()}`,
        sentAt: new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        phone: phoneInput.trim(),
        patientName: target.fullName.trim() || 'ผู้รับบริการ',
        templateLabel,
        message: messageText.trim(),
      };
      setSessionLogs((prev) => [logItem, ...prev.slice(0, 4)]);
      setIsSending(false);
      setSentSuccess(true);
      onSent?.(logItem);
    }, 450);
  }

  const smsSegments = Math.max(1, Math.ceil(messageText.length / 70));

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sms-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl max-w-xl w-full max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto shadow-xl pb-safe">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-5 h-5 text-teal-700 shrink-0" />
            <div>
              <h2 id="sms-modal-title" className="text-base font-bold text-slate-900">
                จำลองการส่ง SMS แจ้งเตือนวันนัดหมาย
              </h2>
              <p className="text-xs text-slate-500">
                โหมดจำลองการส่งข้อความแจ้งเตือนผู้รับบริการ (ไม่เสียค่าบริการ SMS จริง)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSimulateSend} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ชื่อผู้รับบริการ
              </label>
              <input
                type="text"
                readOnly
                value={target.fullName || 'ไม่ระบุชื่อ'}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                เบอร์โทรศัพท์ปลายทาง <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setPhoneError('');
                }}
                placeholder="08X-XXX-XXXX"
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              รูปแบบข้อความแจ้งเตือน
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleTemplateChange('next_screening')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  templateType === 'next_screening'
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                นัดคัดกรองรอบถัดไป
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('lab_result')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  templateType === 'lab_result'
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                นัดฟังผลตรวจ (+14 วัน)
              </button>
              {target.collectionMethod === 'self' && (
                <button
                  type="button"
                  onClick={() => handleTemplateChange('self_deadline')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    templateType === 'self_deadline'
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  เตือนส่งตัวอย่าง 7 วัน
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">ข้อความ SMS</label>
              <span className="text-xs text-slate-500 tabular-nums">
                {messageText.length} ตัวอักษร · {smsSegments} ข้อความ (ภาษาไทย)
              </span>
            </div>
            <textarea
              rows={4}
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                setSentSuccess(false);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 leading-relaxed"
            />
          </div>

          {phoneError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {phoneError}
            </div>
          )}

          {sentSuccess && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">จำลองการส่ง SMS สำเร็จ</div>
                <div className="text-emerald-800 mt-0.5">
                  ระบบได้จำลองการจัดส่งข้อความไปยังเบอร์ {phoneInput} แล้ว (โหมดทดสอบในระบบ)
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'กำลังจำลองการส่ง...' : 'จำลองการส่ง SMS'}</span>
            </button>
          </div>
        </form>

        {sessionLogs.length > 0 && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              ประวัติการจำลองส่ง SMS ในเซสชันนี้
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-slate-50/50">
              {sessionLogs.map((log) => (
                <div key={log.id} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span className="font-medium text-slate-900">
                      {log.patientName} · <span className="font-mono-tabular">{log.phone}</span>
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {log.templateLabel} · {log.sentAt}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{log.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
