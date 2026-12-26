import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Barcode,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FlaskConical,
  MessageSquare,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  ThermometerSnowflake,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useState } from 'react';
import { findPriorScreeningsByNationalId } from '../lib/screeningService';
import {
  FIELD_LIMITS,
  type ClinicSettings,
  type LabResultStatus,
  type PriorScreeningStatus,
  type ScreeningFormData,
  type ScreeningRecord,
  type StaffStatus,
} from '../types/screening';
import {
  calculateAgeFromBirthDate,
  calculateHpvFollowUpSchedule,
  digitsOnly,
  formatThaiDate,
  formatThaiDateLong,
  formatThaiNationalId,
  getLocalTodayIsoDate,
  validateThaiNationalIdChecksum,
} from '../utils/thaiValidation';
import { SignaturePad } from './SignaturePad';
import { SmsReminderModal } from './SmsReminderModal';
import { ThaiDateInput } from './ThaiDateInput';

interface ScreeningFormProps {
  formData: ScreeningFormData;
  onChange: (next: ScreeningFormData) => void;
  editingId: string | null;
  clinicSettings: ClinicSettings;
  currentUser: User | null;
  isAdmin: boolean;
  isSaving: boolean;
  onSubmit: (printAfterSave: boolean) => Promise<void>;
  onReset: () => void;
  onPrintPreview: () => void;
  onPrintAppointmentCard: (intervalYears: 1 | 5) => void;
  onPrintSpecimenLabel: (preferredSize?: 'thermal_50x30' | 'sheet_860x1400') => void;
  onRequestStaffSignIn: () => void;
  onOpenExistingRecord?: (record: ScreeningRecord) => void;
}

const CONTRACEPTION_PRESETS = [
  'ไม่คุมกำเนิด',
  'ยาเม็ดคุมกำเนิด',
  'ยาฉีดคุมกำเนิด',
  'ยาฝังคุมกำเนิด',
  'ห่วงอนามัย',
  'ถุงยางอนามัย',
  'ทำหมันแล้ว',
];

const LAB_GENOTYPE_PRESETS = [
  'HPV 16',
  'HPV 18',
  'HPV 16, 18',
  'HPV อื่นๆ (Non-16/18)',
  'HPV 16 + Non-16/18',
  'HPV 18 + Non-16/18',
];

export function ScreeningForm({
  formData,
  onChange,
  editingId,
  clinicSettings,
  currentUser,
  isAdmin,
  isSaving,
  onSubmit,
  onReset,
  onPrintPreview,
  onPrintAppointmentCard,
  onPrintSpecimenLabel,
  onRequestStaffSignIn,
  onOpenExistingRecord,
}: ScreeningFormProps) {
  const [validationError, setValidationError] = useState<string>('');
  const [idChecksumWarning, setIdChecksumWarning] = useState<boolean>(false);
  const [duplicateRecords, setDuplicateRecords] = useState<ScreeningRecord[]>([]);
  const [checkingDuplicate, setCheckingDuplicate] = useState<boolean>(false);
  const [followUpMode, setFollowUpMode] = useState<'auto' | '5y' | '1y'>('auto');
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [lastSmsNotice, setLastSmsNotice] = useState('');

  const staffFieldsLocked = !currentUser || !isAdmin;
  const ageInHighRiskRange = formData.age >= 15 && formData.age <= 29;

  const schedule = useMemo(
    () =>
      calculateHpvFollowUpSchedule({
        collectionDate: formData.collectionDate,
        collectionMethod: formData.collectionMethod,
        highRiskAge15To29: formData.highRiskAge15To29,
      }),
    [formData.collectionDate, formData.collectionMethod, formData.highRiskAge15To29],
  );

  const activeIntervalYears: 1 | 5 =
    followUpMode === 'auto' ? schedule.recommendedYears : followUpMode === '1y' ? 1 : 5;
  const activeNextScreeningIso =
    activeIntervalYears === 1 ? schedule.nextScreening1YearIso : schedule.nextScreening5YearIso;

  useEffect(() => {
    const clean = digitsOnly(formData.nationalId);
    if (clean.length === 13) {
      setIdChecksumWarning(!validateThaiNationalIdChecksum(clean));
    } else {
      setIdChecksumWarning(false);
    }
  }, [formData.nationalId]);

  // Duplicate & 5-year prior screening alert (strictly staff/admin only to protect PII)
  useEffect(() => {
    const clean = digitsOnly(formData.nationalId);
    if (!currentUser || !isAdmin || clean.length !== 13) {
      setDuplicateRecords([]);
      setCheckingDuplicate(false);
      return;
    }

    let cancelled = false;
    setCheckingDuplicate(true);
    const timer = setTimeout(() => {
      findPriorScreeningsByNationalId(clean, editingId)
        .then((matches) => {
          if (!cancelled) setDuplicateRecords(matches);
        })
        .catch(() => {
          if (!cancelled) setDuplicateRecords([]);
        })
        .finally(() => {
          if (!cancelled) setCheckingDuplicate(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [formData.nationalId, currentUser, isAdmin, editingId]);

  function updateField<K extends keyof ScreeningFormData>(key: K, value: ScreeningFormData[K]) {
    setValidationError('');
    onChange({ ...formData, [key]: value });
  }

  function handleBirthDateChange(isoDate: string) {
    setValidationError('');
    const computedAge = calculateAgeFromBirthDate(isoDate);
    onChange({
      ...formData,
      birthDate: isoDate,
      age: computedAge,
    });
  }

  function handleNeverPregnantToggle(checked: boolean) {
    setValidationError('');
    if (checked) {
      onChange({
        ...formData,
        neverPregnant: true,
        gravida: 0,
        para: 0,
        abortus: 0,
        living: 0,
      });
    } else {
      onChange({
        ...formData,
        neverPregnant: false,
      });
    }
  }

  function validateBeforeSubmit(): string | null {
    const cleanId = digitsOnly(formData.nationalId);
    if (cleanId.length !== 13) {
      return 'กรุณากรอกหมายเลขบัตรประชาชนให้ครบ 13 หลัก';
    }
    if (!formData.fullName.trim()) {
      return 'กรุณากรอกชื่อ-นามสกุลของผู้รับบริการ';
    }
    const cleanPhone = formData.phone.trim();
    if (cleanPhone.length < 9) {
      return 'กรุณากรอกเบอร์โทรศัพท์ติดต่อให้ถูกต้อง (อย่างน้อย 9 หลัก)';
    }
    if (!formData.address.trim()) {
      return 'กรุณากรอกที่อยู่ปัจจุบันของผู้รับบริการ';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(formData.birthDate)) {
      return 'กรุณาระบุวัน/เดือน/ปีเกิดของผู้รับบริการ';
    }
    if (formData.labResultStatus === 'positive' && !formData.hpvGenotype.trim()) {
      return 'กรุณาระบุสายพันธุ์ HPV ที่ตรวจพบ (เช่น HPV 16, HPV 18 หรือ HPV อื่นๆ)';
    }
    return null;
  }

  async function handleFormSubmit(printAfter: boolean) {
    const err = validateBeforeSubmit();
    if (err) {
      setValidationError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    await onSubmit(printAfter);
  }

  return (
    <div className="no-print max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {/* Form Title Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-700 mb-1">
              {editingId ? 'กำลังแก้ไขระเบียนผู้รับบริการ' : 'แบบฟอร์มลงทะเบียนรับบริการอัตโนมัติ · V.160923'}
            </p>
            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 text-balance leading-snug">
              แบบฟอร์มคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test
            </h1>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPrintSpecimenLabel('thermal_50x30')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="truncate">สติกเกอร์หลอดตรวจ</span>
            </button>
            <button
              type="button"
              onClick={() => onPrintSpecimenLabel('sheet_860x1400')}
              title="พิมพ์สติ๊กเกอร์สิ่งส่งตรวจ Barcode/QR บนกระดาษ 860×1400 mm."
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Barcode className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="truncate">สติ๊กเกอร์ 860×1400</span>
            </button>
            <button
              type="button"
              onClick={onPrintPreview}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>พิมพ์ตัวอย่าง A4</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{editingId ? 'สร้างฟอร์มใหม่' : 'ล้างข้อมูล'}</span>
            </button>
          </div>
        </div>

        {validationError && (
          <div className="mt-4 flex items-center gap-2.5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{validationError}</span>
          </div>
        )}
      </div>

      {/* Section 0: Collection Method */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">ลักษณะการเก็บตัวอย่าง</h2>
          <span className="text-xs text-slate-500">เลือกวิธีการเก็บสิ่งส่งตรวจ 1 รายการ</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updateField('collectionMethod', 'staff')}
            className={`text-left p-4 rounded-lg border transition-colors ${
              formData.collectionMethod === 'staff'
                ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่
              </span>
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  formData.collectionMethod === 'staff'
                    ? 'border-teal-600 bg-teal-600'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {formData.collectionMethod === 'staff' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              เจ้าหน้าที่สาธารณสุขเป็นผู้ดำเนินการเก็บตัวอย่างส่งตรวจที่สถานพยาบาล
            </p>
          </button>

          <button
            type="button"
            onClick={() => updateField('collectionMethod', 'self')}
            className={`text-left p-4 rounded-lg border transition-colors ${
              formData.collectionMethod === 'self'
                ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                เก็บสิ่งส่งตรวจด้วยตนเอง (Self-sampling)
              </span>
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  formData.collectionMethod === 'self'
                    ? 'border-teal-600 bg-teal-600'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {formData.collectionMethod === 'self' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              ผู้รับบริการเก็บสิ่งส่งตรวจด้วยตนเองตามคู่มือหรือวิดีโอแนะนำ
            </p>
          </button>
        </div>

        <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-sky-200 bg-sky-50/70 text-sky-900 text-xs sm:text-sm">
          <ThermometerSnowflake className="w-4 h-4 shrink-0 mt-0.5 text-sky-700" />
          <span>
            <strong>HPV Self-collection:</strong> หากไม่สามารถนำส่งตัวอย่างได้ทันที
            ให้เก็บที่อุณหภูมิ 2–8 °C ได้นาน 7 วัน
          </span>
        </div>
      </section>

      {/* Section 1: Staff-Only Fields */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                ส่วนสำหรับเจ้าหน้าที่คัดกรอง (ข้อ 1 และข้อมูลสถานพยาบาล)
              </h2>
              <p className="text-xs text-slate-500">
                แยกส่วนบันทึก Authen Code, HN และสถานะดำเนินการออกจากข้อมูลผู้รับบริการ
              </p>
            </div>
          </div>

          {staffFieldsLocked && (
            <button
              type="button"
              onClick={onRequestStaffSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>เข้าสู่ระบบเจ้าหน้าที่เพื่อกรอกส่วนนี้</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              1. วันที่เก็บตัวอย่าง (วัน เดือน ปี พ.ศ.)
            </label>
            <ThaiDateInput
              value={formData.collectionDate}
              disabled={staffFieldsLocked}
              showTodayButton
              onChange={(iso) => updateField('collectionDate', iso)}
              ariaLabel="วันที่เก็บตัวอย่าง"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Authen Code
            </label>
            <input
              type="text"
              value={formData.authenCode}
              disabled={staffFieldsLocked}
              maxLength={FIELD_LIMITS.authenCode}
              onChange={(e) => updateField('authenCode', e.target.value)}
              placeholder={staffFieldsLocked ? 'เฉพาะเจ้าหน้าที่ลงชื่อเข้าใช้' : 'ระบุรหัส Authen'}
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              วันที่ Authen (วัน เดือน ปี พ.ศ.)
            </label>
            <ThaiDateInput
              value={formData.authenDate}
              disabled={staffFieldsLocked}
              showTodayButton
              onChange={(iso) => updateField('authenDate', iso)}
              ariaLabel="วันที่ Authen"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ชื่อ รพ./คลินิก
            </label>
            <input
              type="text"
              value={formData.clinicName}
              maxLength={FIELD_LIMITS.clinicName}
              onChange={(e) => updateField('clinicName', e.target.value)}
              placeholder="ระบุชื่อโรงพยาบาล / คลินิก"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              HN. (เลขประจำตัวผู้ป่วย)
            </label>
            <input
              type="text"
              value={formData.hn}
              maxLength={FIELD_LIMITS.hn}
              onChange={(e) => updateField('hn', e.target.value)}
              placeholder="เช่น 67001234"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              สถานะดำเนินการ
            </label>
            <select
              value={formData.staffStatus}
              disabled={staffFieldsLocked}
              onChange={(e) => updateField('staffStatus', e.target.value as StaffStatus)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            >
              <option value="pending">รอตรวจสอบ / รอ Authen</option>
              <option value="authen_completed">Authen เรียบร้อยแล้ว</option>
              <option value="sent_to_lab">ส่งตรวจห้องปฏิบัติการแล้ว</option>
            </select>
          </div>
        </div>

        {/* HPV DNA Lab Result Sub-section (Staff Only) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900">
                ผลการตรวจทางห้องปฏิบัติการ (HPV DNA Test Result)
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              บันทึกผล Negative / Positive พร้อมระบุสายพันธุ์ HPV 16, 18 หรือสายพันธุ์อื่นๆ
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                {
                  id: 'pending',
                  label: 'รอผลตรวจแล็บ',
                  activeCls: 'border-slate-700 bg-slate-100 text-slate-900',
                },
                {
                  id: 'negative',
                  label: 'Negative (ไม่พบเชื้อ)',
                  activeCls: 'border-emerald-600 bg-emerald-50 text-emerald-900',
                },
                {
                  id: 'positive',
                  label: 'Positive (พบเชื้อ HPV)',
                  activeCls: 'border-rose-600 bg-rose-50 text-rose-900',
                },
                {
                  id: 'unsatisfactory',
                  label: 'สิ่งส่งตรวจไม่เหมาะสม',
                  activeCls: 'border-amber-600 bg-amber-50 text-amber-900',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={staffFieldsLocked}
                onClick={() => {
                  setValidationError('');
                  onChange({
                    ...formData,
                    labResultStatus: opt.id as LabResultStatus,
                    hpvGenotype: opt.id === 'positive' ? formData.hpvGenotype : '',
                    labResultDate:
                      opt.id === 'pending'
                        ? ''
                        : formData.labResultDate || getLocalTodayIsoDate(),
                  });
                }}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border text-left transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                  formData.labResultStatus === opt.id
                    ? opt.activeCls
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {formData.labResultStatus === 'positive' && (
            <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50/40 space-y-2">
              <label className="block text-xs font-semibold text-rose-950">
                ระบุสายพันธุ์ HPV ที่ตรวจพบ <span className="text-red-600">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {LAB_GENOTYPE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={staffFieldsLocked}
                    onClick={() => updateField('hpvGenotype', preset)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      formData.hpvGenotype === preset
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-rose-200 bg-white text-rose-900 hover:bg-rose-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                disabled={staffFieldsLocked}
                maxLength={FIELD_LIMITS.hpvGenotype}
                value={formData.hpvGenotype}
                onChange={(e) => updateField('hpvGenotype', e.target.value)}
                placeholder="เลือกด้านบน หรือระบุสายพันธุ์เพิ่มเติม เช่น HPV 52, 58"
                className="w-full px-3 py-2 text-sm bg-white border border-rose-200 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
              />
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วันที่รายงานผลแล็บ (วัน เดือน ปี พ.ศ.)
              </label>
              <ThaiDateInput
                disabled={staffFieldsLocked || formData.labResultStatus === 'pending'}
                value={formData.labResultDate}
                showTodayButton
                onChange={(iso) => updateField('labResultDate', iso)}
                ariaLabel="วันที่รายงานผลแล็บ"
              />
            </div>
            <div className="lg:col-span-7">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หมายเหตุผลแล็บ / แนวทางส่งต่อ
              </label>
              <input
                type="text"
                disabled={staffFieldsLocked}
                maxLength={FIELD_LIMITS.labResultNote}
                value={formData.labResultNote}
                onChange={(e) => updateField('labResultNote', e.target.value)}
                placeholder={
                  staffFieldsLocked
                    ? 'เฉพาะเจ้าหน้าที่ลงชื่อเข้าใช้'
                    : 'เช่น ส่งต่อส่องกล้อง Colposcopy หรือ นัดตรวจซ้ำ 5 ปี'
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Patient Registration */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h2 className="text-base font-semibold text-slate-900">
            ส่วนที่ 2 · ลงทะเบียนผู้รับบริการ (ข้อ 2–11)
          </h2>
          <span className="text-xs text-slate-500">ช่องที่มีเครื่องหมาย * จำเป็นต้องกรอก</span>
        </div>

        {/* 2, 3, 3a, 4 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              2. หมายเลขบัตรประชาชน (13 หลัก) <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={formatThaiNationalId(formData.nationalId)}
              onChange={(e) => updateField('nationalId', digitsOnly(e.target.value).slice(0, 13))}
              placeholder="X-XXXX-XXXXX-XX-X"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
            {idChecksumWarning && (
              <p className="text-xs text-amber-700 mt-1">
                เลขบัตร 13 หลักนี้ไม่ตรงตามหลักตรวจสอบมาตรฐาน กรุณาทบทวนอีกครั้ง
              </p>
            )}
            {checkingDuplicate && (
              <p className="text-xs text-slate-500 mt-1">
                กำลังตรวจสอบประวัติคัดกรองในรอบ 5 ปี...
              </p>
            )}
            {!checkingDuplicate && duplicateRecords.length > 0 && (() => {
              const latest = duplicateRecords[0];
              const latestIso =
                latest.collectionDate ||
                new Date(latest.createdAtMs).toISOString().slice(0, 10);
              const yearsAgo =
                (Date.now() - new Date(`${latestIso}T00:00:00`).getTime()) /
                (365.25 * 86_400_000);
              const within5Years = Number.isFinite(yearsAgo) && yearsAgo <= 5;
              const resultLabel =
                latest.labResultStatus === 'positive'
                  ? `Positive (${latest.hpvGenotype || 'พบเชื้อ'})`
                  : latest.labResultStatus === 'negative'
                    ? 'Negative (ไม่พบเชื้อ)'
                    : latest.labResultStatus === 'unsatisfactory'
                      ? 'สิ่งส่งตรวจไม่เหมาะสม'
                      : 'รอผลแล็บ';
              return (
                <div
                  className={`mt-2 p-3 rounded-lg border text-xs space-y-1.5 ${
                    within5Years
                      ? 'bg-rose-50 border-rose-200 text-rose-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 font-semibold">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          within5Years ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      />
                      <span>
                        {within5Years
                          ? `พบประวัติซ้ำในรอบ 5 ปี (${duplicateRecords.length} รายการ)`
                          : `พบเลขบัตรนี้เคยลงทะเบียนแล้ว (${duplicateRecords.length} รายการ)`}
                      </span>
                    </div>
                    {onOpenExistingRecord && (
                      <button
                        type="button"
                        onClick={() => onOpenExistingRecord(latest)}
                        className="underline font-semibold whitespace-nowrap shrink-0 hover:opacity-80"
                      >
                        เปิดประวัติเดิม
                      </button>
                    )}
                  </div>
                  <div className="opacity-90 leading-relaxed">
                    ล่าสุด: {latest.fullName} · วันที่{' '}
                    <span className="font-mono-tabular">{formatThaiDate(latestIso)}</span> · ผล:{' '}
                    <span className="font-medium">{resultLabel}</span>
                    {latest.hn ? ` · HN ${latest.hn}` : ''}
                  </div>
                </div>
              );
            })()}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              4. เบอร์โทรศัพท์ <span className="text-red-600">*</span>
            </label>
            <input
              type="tel"
              inputMode="tel"
              maxLength={FIELD_LIMITS.phone}
              value={formData.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="08X-XXX-XXXX"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              3. ชื่อ-นามสกุล <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.fullName}
              value={formData.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              placeholder="เช่น นางสาวสมหญิง รักสุขภาพ"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              3.a หากเคยมีประวัติการเปลี่ยน ชื่อ-นามสกุล โปรดระบุ
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.previousNameHistory}
              value={formData.previousNameHistory}
              onChange={(e) => updateField('previousNameHistory', e.target.value)}
              placeholder="ระบุชื่อ-นามสกุลเดิม (ถ้ามี)"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
        </div>

        {/* 5. Address */}
        <div>
          <label className="block text-sm font-medium text-slate-800 mb-1">
            5. ที่อยู่ <span className="text-red-600">*</span>
          </label>
          <textarea
            rows={2}
            maxLength={FIELD_LIMITS.address}
            value={formData.address}
            onChange={(e) => updateField('address', e.target.value)}
            placeholder="บ้านเลขที่ หมู่ ถนน ตำบล/แขวง อำเภอ/เขต จังหวัด รหัสไปรษณีย์"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>

        {/* 10. Birth Date & Age (placed visibly or paired nicely; keeping exact numbering 10 clearly labeled) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              10. วัน/เดือน/ปี เกิด (พ.ศ.) <span className="text-red-600">*</span>
            </label>
            <ThaiDateInput
              value={formData.birthDate}
              onChange={handleBirthDateChange}
              maxYearBE={new Date().getFullYear() + 543}
              ariaLabel="วันเดือนปีเกิด"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              10. อายุปัจจุบัน (ปี) — คำนวณอัตโนมัติ
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={120}
                value={formData.age || ''}
                onChange={(e) =>
                  updateField('age', Math.max(0, Math.min(120, Number(e.target.value) || 0)))
                }
                placeholder="0"
                className="w-28 px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
              <span className="text-sm text-slate-600">ปี</span>
              {ageInHighRiskRange && (
                <span className="text-xs font-medium text-amber-700">
                  อยู่ในช่วงอายุ 15–29 ปี (กรุณาประเมินกล่องความเสี่ยงสูงด้านล่าง)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 6. Pregnancy History + High Risk Box */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-slate-800">
                6. ประวัติการตั้งครรภ์ (PaRa) = G-P-A-L
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formData.neverPregnant}
                  onChange={(e) => handleNeverPregnantToggle(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>ไม่เคยตั้งครรภ์</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">a. ตั้งครรภ์ (G)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={formData.neverPregnant}
                  value={formData.neverPregnant ? 0 : formData.gravida}
                  onChange={(e) =>
                    updateField('gravida', Math.max(0, Math.min(30, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">b. คลอด (P)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={formData.neverPregnant}
                  value={formData.neverPregnant ? 0 : formData.para}
                  onChange={(e) =>
                    updateField('para', Math.max(0, Math.min(30, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">c. แท้ง (A)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={formData.neverPregnant}
                  value={formData.neverPregnant ? 0 : formData.abortus}
                  onChange={(e) =>
                    updateField('abortus', Math.max(0, Math.min(30, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">d. บุตรมีชีวิต (L)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={formData.neverPregnant}
                  value={formData.neverPregnant ? 0 : formData.living}
                  onChange={(e) =>
                    updateField('living', Math.max(0, Math.min(30, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <label
              className={`block h-full p-4 rounded-lg border cursor-pointer transition-colors ${
                formData.highRiskAge15To29 || ageInHighRiskRange
                  ? 'border-amber-300 bg-amber-50/70'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={formData.highRiskAge15To29}
                  onChange={(e) => updateField('highRiskAge15To29', e.target.checked)}
                  className="w-4 h-4 mt-1 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <div className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                  <div className="font-semibold text-slate-900">
                    คนไข้อายุ 15–29 ปี มีความเสี่ยงสูง
                  </div>
                  <p className="text-slate-600 mt-0.5">
                    ได้แก่ มีเพศสัมพันธ์ตั้งแต่อายุน้อย มีคู่นอนหลายคน ไม่ใช้ถุงยางอนามัย
                  </p>
                  <p className="text-xs text-slate-500 underline mt-1">
                    (กรุณาทำเครื่องหมายถูกในกล่องข้อความข้างหน้าหากเข้าเกณฑ์)
                  </p>
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* 7, 8, 9 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              7. อายุปัจจุบันของบุตรคนสุดท้าย (Last)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.lastChildAge}
              value={formData.lastChildAge}
              onChange={(e) => updateField('lastChildAge', e.target.value)}
              placeholder="เช่น 5 ปี หรือ ไม่มีบุตร"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1">
              8. วันแรกของประจำเดือนรอบสุดท้าย (LMP)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.lmpDate}
              value={formData.lmpDate}
              onChange={(e) => updateField('lmpDate', e.target.value)}
              placeholder="เช่น 01/12/2569 หรือ หมดประจำเดือนแล้ว"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
        </div>

        {/* 9. Contraception */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-800">
            9. วิธีคุมกำเนิด (Hormonal)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CONTRACEPTION_PRESETS.map((preset) => {
              const active = formData.hormonalContraception === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateField('hormonalContraception', preset)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            maxLength={FIELD_LIMITS.hormonalContraception}
            value={formData.hormonalContraception}
            onChange={(e) => updateField('hormonalContraception', e.target.value)}
            placeholder="เลือกจากด้านบน หรือพิมพ์วิธีคุมกำเนิดเพิ่มเติม"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>

        {/* 11. Prior Screening 5 Years */}
        <div className="space-y-3 pt-1">
          <label className="block text-sm font-medium text-slate-800">
            11. ประวัติเคยคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test / PAP smear ในรอบ 5 ปีหรือไม่
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { value: 'none', label: 'ไม่เคยตรวจในรอบ 5 ปี' },
                { value: 'hpv_dna', label: 'เคยตรวจ HPV DNA Test' },
                { value: 'pap_smear', label: 'เคยตรวจ PAP smear' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChange({
                    ...formData,
                    priorScreeningStatus: opt.value as PriorScreeningStatus,
                    priorScreeningDate: opt.value === 'none' ? '' : formData.priorScreeningDate,
                    priorScreeningDetails:
                      opt.value === 'none' ? '' : formData.priorScreeningDetails,
                  })
                }
                className={`px-3.5 py-2.5 text-sm font-medium rounded-lg border text-left transition-colors ${
                  formData.priorScreeningStatus === opt.value
                    ? 'border-teal-600 bg-teal-50/70 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {formData.priorScreeningStatus !== 'none' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  วันที่ตรวจครั้งก่อน (โดยประมาณ)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.priorScreeningDate}
                  value={formData.priorScreeningDate}
                  onChange={(e) => updateField('priorScreeningDate', e.target.value)}
                  placeholder="เช่น ม.ค. 2566"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  รายละเอียดเพิ่มเติม / ผลการตรวจเดิม
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.priorScreeningDetails}
                  value={formData.priorScreeningDetails}
                  onChange={(e) => updateField('priorScreeningDetails', e.target.value)}
                  placeholder="เช่น ผลปกติ / ชื่อสถานพยาบาลเดิม"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}
        </div>

        {/* Limitation Notice */}
        <div className="p-4 rounded-lg border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-700 leading-relaxed">
          เนื่องจากวิธีเก็บสิ่งส่งตรวจด้วยตนเองมีข้อจำกัด
          หากเก็บตัวอย่างมาไม่เหมาะสมอาจต้องเก็บสิ่งส่งตรวจใหม่อีกครั้ง
          เพราะเก็บเซลล์มาไม่เพียงพอในการตรวจวิเคราะห์และอาจทำให้เกิดผลลบลวงได้
        </div>
      </section>

      {/* Auto-calculated Follow-up Appointment Schedule */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CalendarClock className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                วันนัดหมายติดตามผลและคัดกรอง HPV DNA รอบถัดไป (คำนวณอัตโนมัติ)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คำนวณจาก{schedule.isEstimatedFromToday ? 'วันที่บันทึกข้อมูลวันนี้' : 'วันที่เก็บตัวอย่าง'} (
                {formatThaiDateLong(schedule.baseDateIso)}) ตามแนวทางคัดกรองมะเร็งปากมดลูก
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 overflow-x-auto">
            {(
              [
                { id: 'auto', label: 'อัตโนมัติตามเกณฑ์' },
                { id: '5y', label: 'ผลปกติ (5 ปี)' },
                { id: '1y', label: 'ติดตามใกล้ชิด (1 ปี)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFollowUpMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  followUpMode === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          <div className="p-5 space-y-1">
            <div className="text-xs font-medium text-slate-500">
              1. วันนัดฟังผลตรวจทางห้องปฏิบัติการ (+14 วัน)
            </div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatThaiDateLong(schedule.labResultFollowUpIso)}
            </div>
            <div className="text-xs font-mono-tabular text-slate-500">
              ({formatThaiDate(schedule.labResultFollowUpIso)})
            </div>
          </div>

          <div className="p-5 space-y-1 bg-teal-50/40">
            <div className="text-xs font-medium text-teal-800">
              2. วันนัดคัดกรอง HPV DNA รอบถัดไป (+{activeIntervalYears} ปี)
            </div>
            <div className="text-lg font-bold text-teal-800 tabular-nums">
              {formatThaiDateLong(activeNextScreeningIso)}
            </div>
            <div className="text-xs text-slate-600">
              <span className="font-mono-tabular">({formatThaiDate(activeNextScreeningIso)})</span>
              {' · '}
              <span>
                {activeIntervalYears === 1
                  ? 'แนะนำตรวจซ้ำ 1 ปี (กลุ่มเสี่ยงสูง/ติดตามใกล้ชิด)'
                  : 'เกณฑ์มาตรฐานกรณีผลปกติ ตรวจซ้ำทุก 5 ปี'}
              </span>
            </div>
          </div>

          <div className="p-5 space-y-1">
            {formData.collectionMethod === 'self' ? (
              <>
                <div className="text-xs font-medium text-sky-800">
                  3. กำหนดส่งสิ่งส่งตรวจ Self-sampling (+7 วัน)
                </div>
                <div className="text-lg font-bold text-sky-800 tabular-nums">
                  {formatThaiDateLong(schedule.specimenDeadlineIso)}
                </div>
                <div className="text-xs text-slate-600">
                  <span className="font-mono-tabular">
                    ({formatThaiDate(schedule.specimenDeadlineIso)})
                  </span>
                  {' · '}
                  <span>เก็บรักษาที่ 2–8 °C</span>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-medium text-slate-500">
                  3. เปรียบเทียบรอบนัดมาตรฐาน vs ติดตามซ้ำ
                </div>
                <div className="text-sm font-semibold text-slate-800 tabular-nums">
                  รอบ 5 ปี: {formatThaiDate(schedule.nextScreening5YearIso)}
                </div>
                <div className="text-xs text-slate-600 tabular-nums">
                  กรณีติดตาม 1 ปี: {formatThaiDate(schedule.nextScreening1YearIso)}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-600">
            {lastSmsNotice ? (
              <span className="text-emerald-700 font-medium">{lastSmsNotice}</span>
            ) : (
              <span>สามารถพิมพ์บัตรนัดหมาย (A5/พกพา) ให้ผู้รับบริการ หรือจำลองส่ง SMS แจ้งเตือนได้ทันที</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onPrintAppointmentCard(activeIntervalYears)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>พิมพ์บัตรนัด (A5/พกพา)</span>
            </button>
            <button
              type="button"
              onClick={() => setSmsModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>จำลองส่ง SMS แจ้งเตือน</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: QR Codes & Digital Signatures */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Dynamic QR Codes */}
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              QR Code แนะนำการเก็บตัวอย่าง
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-slate-200 rounded-lg p-3 text-center space-y-2 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-800 min-h-[32px] flex items-center justify-center">
                  {clinicSettings.qrVideoTitle}
                </p>
                <div className="flex justify-center bg-white p-2 rounded border border-slate-100">
                  <QRCodeSVG
                    value={clinicSettings.qrVideoUrl || 'https://www.nci.go.th'}
                    size={104}
                    level="M"
                  />
                </div>
                {clinicSettings.qrVideoUrl && (
                  <a
                    href={clinicSettings.qrVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
                  >
                    <span>เปิดลิงก์</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg p-3 text-center space-y-2 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-800 min-h-[32px] flex items-center justify-center">
                  {clinicSettings.qrGuideTitle}
                </p>
                <div className="flex justify-center bg-white p-2 rounded border border-slate-100">
                  <QRCodeSVG
                    value={clinicSettings.qrGuideUrl || 'https://www.nhso.go.th'}
                    size={104}
                    level="M"
                  />
                </div>
                {clinicSettings.qrGuideUrl && (
                  <a
                    href={clinicSettings.qrGuideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
                  >
                    <span>เปิดลิงก์</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Digital Signature Pads */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <SignaturePad
              label="ลงชื่อผู้รับบริการ"
              roleLabel="ผู้รับบริการ"
              value={formData.patientSignatureStrokes}
              onChange={(strokes) => updateField('patientSignatureStrokes', strokes)}
              signerName={formData.patientSignedName}
              onSignerNameChange={(name) => updateField('patientSignedName', name)}
            />

            <SignaturePad
              label="ลงชื่อเจ้าหน้าที่คัดกรอง"
              roleLabel="เจ้าหน้าที่คัดกรอง"
              value={formData.staffSignatureStrokes}
              onChange={(strokes) => updateField('staffSignatureStrokes', strokes)}
              signerName={formData.staffSignedName}
              onSignerNameChange={(name) => updateField('staffSignedName', name)}
              disabled={staffFieldsLocked}
              disabledHint="เข้าสู่ระบบเจ้าหน้าที่เพื่อลงนาม"
            />
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              {editingId
                ? 'บันทึกการแก้ไขลงฐานข้อมูลคลาวด์ทันที'
                : 'ข้อมูลจะบันทึกเข้าฐานข้อมูลและแจ้งเตือนทีมงานอัตโนมัติทันทีที่กดส่ง'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onPrintSpecimenLabel('thermal_50x30')}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="truncate">สติกเกอร์หลอดตรวจ</span>
            </button>
            <button
              type="button"
              onClick={() => onPrintSpecimenLabel('sheet_860x1400')}
              title="พิมพ์สติ๊กเกอร์สิ่งส่งตรวจ Barcode/QR บนกระดาษ 860×1400 mm."
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Barcode className="w-4 h-4 shrink-0" />
              <span className="truncate">สติ๊กเกอร์ 860×1400</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleFormSubmit(false)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 min-h-[48px] sm:min-h-[44px] text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>
                {isSaving
                  ? 'กำลังบันทึก...'
                  : editingId
                    ? 'บันทึกการแก้ไข'
                    : isAdmin
                      ? 'บันทึกข้อมูลและแจ้งเตือนทีม'
                      : 'ส่งข้อมูลและแจ้งเตือนทีมงาน'}
              </span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleFormSubmit(true)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>บันทึกและพิมพ์ A4</span>
            </button>
          </div>
        </div>
      </section>

      <SmsReminderModal
        isOpen={smsModalOpen}
        target={{
          fullName: formData.fullName,
          phone: formData.phone,
          clinicName: formData.clinicName || clinicSettings.clinicName,
          collectionDate: formData.collectionDate,
          collectionMethod: formData.collectionMethod,
          highRiskAge15To29: formData.highRiskAge15To29,
          preferredIntervalYears: activeIntervalYears,
        }}
        onClose={() => setSmsModalOpen(false)}
        onSent={(log) =>
          setLastSmsNotice(
            `จำลองส่ง SMS (${log.templateLabel}) ไปยัง ${log.phone} แล้วเมื่อ ${log.sentAt}`,
          )
        }
      />
    </div>
  );
}
