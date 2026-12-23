import { CreditCard, FileText, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ClinicSettings, ScreeningFormData } from '../types/screening';
import {
  AppointmentCardView,
  type AppointmentCardConfig,
  type AppointmentCardLayout,
} from './PrintableAppointmentCard';

interface AppointmentCardModalProps {
  isOpen: boolean;
  data: ScreeningFormData | null;
  preferredIntervalYears?: 1 | 5;
  clinicSettings: ClinicSettings;
  onClose: () => void;
  onPrint: (config: AppointmentCardConfig) => void;
}

export function AppointmentCardModal({
  isOpen,
  data,
  preferredIntervalYears,
  clinicSettings,
  onClose,
  onPrint,
}: AppointmentCardModalProps) {
  const [layout, setLayout] = useState<AppointmentCardLayout>('card');
  const [intervalYears, setIntervalYears] = useState<1 | 5>(5);
  const [staffNote, setStaffNote] = useState('');

  useEffect(() => {
    if (!isOpen || !data) return;
    setIntervalYears(preferredIntervalYears ?? (data.highRiskAge15To29 ? 1 : 5));
    setStaffNote('');
  }, [isOpen, data, preferredIntervalYears]);

  if (!isOpen || !data) return null;

  const config: AppointmentCardConfig = {
    data,
    intervalYears,
    layout,
    staffNote,
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-0 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-4xl max-h-[92dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              พิมพ์บัตรนัดหมายตรวจติดตามผล HPV DNA (ขนาดพกพา / A5)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ตรวจสอบรูปแบบขนาดกระดาษ รอบนัดหมาย และหมายเหตุก่อนสั่งพิมพ์ให้ผู้รับบริการนำกลับบ้าน
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Strip */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end shrink-0">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ขนาดบัตรนัดหมาย
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setLayout('card')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  layout === 'card'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>บัตรพกพา (14.8×10.5 ซม.)</span>
              </button>
              <button
                type="button"
                onClick={() => setLayout('a5')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  layout === 'a5'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>ขนาด A5 (14.8×21 ซม.)</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              รอบนัดตรวจครั้งถัดไป
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setIntervalYears(5)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  intervalYears === 5
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                ทุก 5 ปี
              </button>
              <button
                type="button"
                onClick={() => setIntervalYears(1)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  intervalYears === 1
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                ติดตาม 1 ปี
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              หมายเหตุเพิ่มเติมบนบัตรนัด (ไม่บังคับ)
            </label>
            <input
              type="text"
              maxLength={140}
              value={staffNote}
              onChange={(e) => setStaffNote(e.target.value)}
              placeholder="เช่น ฟังผลที่คลินิกนรีเวช อาคาร 2 โทร 02-XXX-XXXX"
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
        </div>

        {/* Live Print Preview Canvas */}
        <div className="flex-1 overflow-auto bg-slate-100 p-5 sm:p-6">
          <div className="min-w-fit">
            <AppointmentCardView {...config} clinicSettings={clinicSettings} />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {layout === 'card'
              ? 'สามารถพิมพ์ลงบนกระดาษ A4 ทั่วไปแล้วตัดตามกรอบรอยประเพื่อมอบให้ผู้รับบริการพกพา'
              : 'ระบบตั้งค่าหน้ากระดาษเป็น A5 (148 × 210 มม.) สามารถเลือกกระดาษ A5 ในหน้าต่างเครื่องพิมพ์ได้ทันที'}
          </p>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              ปิด
            </button>
            <button
              type="button"
              onClick={() => onPrint(config)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>
                {layout === 'card' ? 'สั่งพิมพ์บัตรพกพา' : 'สั่งพิมพ์ขนาด A5'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
