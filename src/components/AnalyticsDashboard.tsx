import type { User } from 'firebase/auth';
import {
  BarChart3,
  Calendar,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Lock,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ScreeningRecord } from '../types/screening';
import { exportScreeningsToCsv, exportSummaryReportToExcel } from '../utils/csvExport';
import { formatThaiDate, getLocalTodayIsoDate } from '../utils/thaiValidation';
import { ThaiDateInput } from './ThaiDateInput';

interface AnalyticsDashboardProps {
  currentUser: User | null;
  isAdmin: boolean;
  clinicName: string;
  records: ScreeningRecord[];
  totalCount?: number | null;
  hasMore?: boolean;
  isLoading: boolean;
  isLoadingMore?: boolean;
  onRefresh: () => void;
  onLoadAll?: () => void;
  onGoToNewForm: () => void;
  onSignIn: () => void;
}

type MethodScope = 'all' | 'staff' | 'self';
type AgePreset = 'all' | 'under25' | '25_29' | '30_59' | '60plus' | 'custom';

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
  total,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  total?: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs">
      {label && <div className="font-semibold text-slate-900 mb-1">{label}</div>}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const pct = total && total > 0 ? ((val / total) * 100).toFixed(1) : null;
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color || '#0d9488' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {val} ราย{pct ? ` (${pct}%)` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatPct(count: number, total: number): string {
  if (total <= 0) return '0.0%';
  return `${((count / total) * 100).toFixed(1)}%`;
}

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function shiftDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt.getTime());
}

export function AnalyticsDashboard({
  currentUser,
  isAdmin,
  clinicName,
  records,
  totalCount = null,
  hasMore = false,
  isLoading,
  isLoadingMore = false,
  onRefresh,
  onLoadAll,
  onGoToNewForm,
  onSignIn,
}: AnalyticsDashboardProps) {
  const [methodScope, setMethodScope] = useState<MethodScope>('all');
  const [agePreset, setAgePreset] = useState<AgePreset>('all');
  const [customMinAge, setCustomMinAge] = useState('');
  const [customMaxAge, setCustomMaxAge] = useState('');
  const [ageShareChartMode, setAgeShareChartMode] = useState<'pie' | 'bar'>('pie');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const activeAgeBounds = useMemo((): { min: number | null; max: number | null; label: string } => {
    if (agePreset === 'under25') return { min: 0, max: 24, label: 'ต่ำกว่า 25 ปี' };
    if (agePreset === '25_29') return { min: 25, max: 29, label: '25–29 ปี' };
    if (agePreset === '30_59') return { min: 30, max: 59, label: '30–59 ปี (กลุ่มเป้าหมายหลัก)' };
    if (agePreset === '60plus') return { min: 60, max: null, label: '60 ปีขึ้นไป' };
    if (agePreset === 'custom') {
      const minNum = customMinAge.trim() === '' ? null : Number(customMinAge);
      const maxNum = customMaxAge.trim() === '' ? null : Number(customMaxAge);
      const min = minNum !== null && Number.isFinite(minNum) ? minNum : null;
      const max = maxNum !== null && Number.isFinite(maxNum) ? maxNum : null;
      if (min !== null && max !== null) return { min, max, label: `${min}–${max} ปี` };
      if (min !== null) return { min, max: null, label: `ตั้งแต่ ${min} ปี` };
      if (max !== null) return { min: null, max, label: `ไม่เกิน ${max} ปี` };
      return { min: null, max: null, label: 'ทุกช่วงอายุ' };
    }
    return { min: null, max: null, label: 'ทุกช่วงอายุ' };
  }, [agePreset, customMinAge, customMaxAge]);

  const methodScopeLabel =
    methodScope === 'all'
      ? 'ทุกวิธีการเก็บตัวอย่าง'
      : methodScope === 'staff'
        ? 'เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่'
        : 'เก็บสิ่งส่งตรวจด้วยตนเอง (Self-sampling)';

  const scopeLabel =
    agePreset !== 'all' && activeAgeBounds.label !== 'ทุกช่วงอายุ'
      ? `${methodScopeLabel} · อายุ ${activeAgeBounds.label}`
      : methodScopeLabel;

  const hasActiveFilters =
    methodScope !== 'all' ||
    agePreset !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    Boolean(customMinAge.trim()) ||
    Boolean(customMaxAge.trim());

  const dateRangeLabel =
    startDate && endDate
      ? `${formatThaiDate(startDate)} – ${formatThaiDate(endDate)}`
      : startDate
        ? `ตั้งแต่ ${formatThaiDate(startDate)}`
        : endDate
          ? `ถึง ${formatThaiDate(endDate)}`
          : 'ทั้งหมด';

  function applyDatePreset(preset: 'all' | '7d' | '30d' | 'month' | 'fiscal') {
    const today = getLocalTodayIsoDate();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (preset === '7d') {
      setStartDate(shiftDaysIso(today, -6));
      setEndDate(today);
      return;
    }
    if (preset === '30d') {
      setStartDate(shiftDaysIso(today, -29));
      setEndDate(today);
      return;
    }
    if (preset === 'month') {
      const [y, m] = today.split('-');
      setStartDate(`${y}-${m}-01`);
      setEndDate(today);
      return;
    }
    // Thai fiscal year: Oct 1 – Sep 30
    const [yStr, mStr] = today.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const fiscalStartYear = month >= 10 ? year : year - 1;
    setStartDate(`${fiscalStartYear}-10-01`);
    setEndDate(today);
  }

  const scopedRecords = useMemo(() => {
    return records.filter((r) => {
      if (methodScope !== 'all' && r.collectionMethod !== methodScope) return false;
      if (activeAgeBounds.min !== null && (r.age || 0) < activeAgeBounds.min) return false;
      if (activeAgeBounds.max !== null && (r.age || 0) > activeAgeBounds.max) return false;
      if (startDate || endDate) {
        const serviceIso = r.collectionDate || toLocalIsoDate(r.createdAtMs);
        if (startDate && serviceIso < startDate) return false;
        if (endDate && serviceIso > endDate) return false;
      }
      return true;
    });
  }, [records, methodScope, activeAgeBounds, startDate, endDate]);

  const exportOptions = useMemo(
    () => ({
      clinicName: clinicName || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      scopeLabel,
    }),
    [clinicName, startDate, endDate, scopeLabel],
  );

  const analytics = useMemo(() => {
    const total = scopedRecords.length;
    const staffCount = scopedRecords.filter((r) => r.collectionMethod === 'staff').length;
    const selfCount = scopedRecords.filter((r) => r.collectionMethod === 'self').length;
    const highRiskCount = scopedRecords.filter((r) => r.highRiskAge15To29).length;
    const standardRiskCount = total - highRiskCount;
    const firstTimeCount = scopedRecords.filter((r) => r.priorScreeningStatus === 'none').length;

    const avgAge =
      total > 0
        ? (scopedRecords.reduce((acc, r) => acc + (r.age || 0), 0) / total).toFixed(1)
        : '0.0';

    const collectionMethodData = [
      { name: 'เก็บโดยเจ้าหน้าที่', value: staffCount, color: '#0d9488' },
      { name: 'เก็บด้วยตนเอง (Self)', value: selfCount, color: '#0284c7' },
    ];

    const riskGroupData = [
      { name: 'กลุ่มเสี่ยงสูง (อายุ 15–29 ปี)', value: highRiskCount, color: '#d97706' },
      { name: 'กลุ่มเกณฑ์ทั่วไป', value: standardRiskCount, color: '#64748b' },
    ];

    const ageBrackets = [
      { label: '< 20 ปี', min: 0, max: 19 },
      { label: '20–29 ปี', min: 20, max: 29 },
      { label: '30–39 ปี', min: 30, max: 39 },
      { label: '40–49 ปี', min: 40, max: 49 },
      { label: '50–59 ปี', min: 50, max: 59 },
      { label: '60+ ปี', min: 60, max: 200 },
    ];

    const ageDistributionData = ageBrackets.map((b) => {
      const inBracket = scopedRecords.filter((r) => r.age >= b.min && r.age <= b.max);
      const highRisk = inBracket.filter((r) => r.highRiskAge15To29).length;
      return {
        ageGroup: b.label,
        เกณฑ์ทั่วไป: inBracket.length - highRisk,
        กลุ่มเสี่ยงสูง: highRisk,
        total: inBracket.length,
      };
    });

    const priorHpv = scopedRecords.filter((r) => r.priorScreeningStatus === 'hpv_dna').length;
    const priorPap = scopedRecords.filter((r) => r.priorScreeningStatus === 'pap_smear').length;
    const priorScreeningData = [
      { category: 'ไม่เคยตรวจใน 5 ปี', count: firstTimeCount, fill: '#0d9488' },
      { category: 'เคยตรวจ HPV DNA', count: priorHpv, fill: '#0284c7' },
      { category: 'เคยตรวจ PAP smear', count: priorPap, fill: '#6366f1' },
    ];

    const statusPending = scopedRecords.filter((r) => r.staffStatus === 'pending').length;
    const statusAuthen = scopedRecords.filter((r) => r.staffStatus === 'authen_completed').length;
    const statusLab = scopedRecords.filter((r) => r.staffStatus === 'sent_to_lab').length;
    const statusPipelineData = [
      { stage: 'รอตรวจสอบ', count: statusPending, fill: '#d97706' },
      { stage: 'Authen แล้ว', count: statusAuthen, fill: '#0d9488' },
      { stage: 'ส่งตรวจแล็บแล้ว', count: statusLab, fill: '#16a34a' },
    ];

    const targetAgeBrackets = [
      { label: 'ต่ำกว่า 25 ปี', min: 0, max: 24, color: '#f59e0b', note: 'อายุน้อย' },
      { label: '25–29 ปี', min: 25, max: 29, color: '#ea580c', note: 'เฝ้าระวัง / ก่อนเกณฑ์หลัก' },
      { label: '30–39 ปี', min: 30, max: 39, color: '#0d9488', note: 'กลุ่มเป้าหมายหลัก' },
      { label: '40–49 ปี', min: 40, max: 49, color: '#0284c7', note: 'กลุ่มเป้าหมายหลัก' },
      { label: '50–59 ปี', min: 50, max: 59, color: '#4f46e5', note: 'กลุ่มเป้าหมายหลัก' },
      { label: '60 ปีขึ้นไป', min: 60, max: 200, color: '#64748b', note: 'ผู้สูงอายุ' },
    ];

    const ageProportionData = targetAgeBrackets.map((b) => {
      const count = scopedRecords.filter((r) => r.age >= b.min && r.age <= b.max).length;
      const pct = total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
      return {
        name: b.label,
        value: count,
        pct,
        color: b.color,
        note: b.note,
      };
    });

    const coreTarget30To59Count = scopedRecords.filter((r) => r.age >= 30 && r.age <= 59).length;

    const labNegative = scopedRecords.filter((r) => r.labResultStatus === 'negative').length;
    const labPositiveRows = scopedRecords.filter((r) => r.labResultStatus === 'positive');
    const labPositive = labPositiveRows.length;
    const labPositive16Or18 = labPositiveRows.filter((r) => /(16|18)/.test(r.hpvGenotype)).length;
    const labPositiveOther = labPositive - labPositive16Or18;
    const labPending = scopedRecords.filter((r) => r.labResultStatus === 'pending').length;
    const labUnsatisfactory = scopedRecords.filter(
      (r) => r.labResultStatus === 'unsatisfactory',
    ).length;

    const labResultData = [
      {
        id: 'negative',
        name: 'Negative (ไม่พบเชื้อ)',
        value: labNegative,
        pct: total > 0 ? Number(((labNegative / total) * 100).toFixed(1)) : 0,
        color: '#16a34a',
        swatchClass: 'bg-emerald-600',
        textClass: 'text-emerald-700',
        detail: 'นัดตรวจคัดกรองซ้ำตามรอบปกติ',
      },
      {
        id: 'positive',
        name: 'Positive (พบเชื้อ HPV)',
        value: labPositive,
        pct: total > 0 ? Number(((labPositive / total) * 100).toFixed(1)) : 0,
        color: '#dc2626',
        swatchClass: 'bg-rose-600',
        textClass: 'text-rose-700',
        detail:
          labPositive > 0
            ? `สายพันธุ์ 16/18: ${labPositive16Or18} ราย · สายพันธุ์อื่นๆ: ${labPositiveOther} ราย`
            : 'ต้องติดตามผลและส่งต่อส่องกล้อง/ตรวจซ้ำ',
      },
      {
        id: 'pending',
        name: 'Pending (รอผลตรวจ)',
        value: labPending,
        pct: total > 0 ? Number(((labPending / total) * 100).toFixed(1)) : 0,
        color: '#d97706',
        swatchClass: 'bg-amber-600',
        textClass: 'text-amber-700',
        detail: 'อยู่ระหว่างรอผลวิเคราะห์จากห้องปฏิบัติการ',
      },
      ...(labUnsatisfactory > 0
        ? [
            {
              id: 'unsatisfactory',
              name: 'สิ่งส่งตรวจไม่เหมาะสม (เก็บใหม่)',
              value: labUnsatisfactory,
              pct: total > 0 ? Number(((labUnsatisfactory / total) * 100).toFixed(1)) : 0,
              color: '#64748b',
              swatchClass: 'bg-slate-500',
              textClass: 'text-slate-700',
              detail: 'ติดต่อผู้รับบริการนัดเก็บสิ่งส่งตรวจซ้ำ',
            },
          ]
        : []),
    ];

    const labCompletedForRate = labNegative + labPositive;
    const labReportedTotal = labCompletedForRate + labUnsatisfactory;
    const labPositivityRate =
      labCompletedForRate > 0 ? ((labPositive / labCompletedForRate) * 100).toFixed(1) : '0.0';

    return {
      total,
      staffCount,
      selfCount,
      highRiskCount,
      standardRiskCount,
      firstTimeCount,
      avgAge,
      collectionMethodData,
      riskGroupData,
      ageDistributionData,
      ageProportionData,
      coreTarget30To59Count,
      priorScreeningData,
      statusPipelineData,
      labResultData,
      labReportedTotal,
      labPositivityRate,
    };
  }, [scopedRecords]);

  if (!currentUser) {
    return (
      <div className="no-print max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            สถิติและกราฟวิเคราะห์ข้อมูลการคัดกรอง (สำหรับเจ้าหน้าที่)
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            กรุณาเข้าสู่ระบบด้วยบัญชี Google ของเจ้าหน้าที่เพื่อดูรายงานสรุปสัดส่วนกลุ่มเสี่ยง
            ช่วงอายุ และสถิติการเก็บสิ่งส่งตรวจ
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
          >
            <span>เข้าสู่ระบบเจ้าหน้าที่ด้วย Google</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5 print:p-0 print:space-y-4 print:max-w-full">
      {/* Formal A4 Print Header */}
      <div className="print-only-block pb-3 border-b-2 border-slate-900">
        <h1 className="text-lg font-bold text-black">
          รายงานสรุปสถิติและวิเคราะห์ข้อมูลการคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 mt-1">
          <span>สถานพยาบาล: {clinicName || 'ไม่ระบุ'}</span>
          <span aria-hidden="true">·</span>
          <span>ขอบเขตข้อมูล: {scopeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>ช่วงวันที่: {dateRangeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>
            พิมพ์เมื่อ:{' '}
            {new Date().toLocaleString('th-TH', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </span>
        </div>
      </div>

      {/* Header & Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-avoid-break print:border-slate-300">
        <div className="no-print p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                สถิติและกราฟวิเคราะห์ข้อมูลการคัดกรอง HPV DNA Test
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? 'วิเคราะห์จากฐานข้อมูลผู้รับบริการทั้งหมดของสถานพยาบาล'
                  : 'วิเคราะห์จากรายการที่ท่านเป็นผู้บันทึก'}
              </p>
              {hasMore && (
                <div className="no-print mt-2 inline-flex flex-wrap items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  <span className="tabular-nums">
                    คำนวณจาก {records.length} รายการล่าสุด
                    {totalCount !== null ? ` จากทั้งหมด ${totalCount} รายการ` : ''}
                  </span>
                  {onLoadAll && (
                    <button
                      type="button"
                      disabled={isLoadingMore}
                      onClick={onLoadAll}
                      className="font-semibold underline hover:text-amber-950 disabled:opacity-60 whitespace-nowrap"
                    >
                      {isLoadingMore ? 'กำลังโหลด...' : 'โหลดข้อมูลทั้งหมด'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
            <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'ทุกวิธี' },
                  { id: 'staff', label: 'เจ้าหน้าที่เก็บ' },
                  { id: 'self', label: 'เก็บด้วยตนเอง' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMethodScope(tab.id)}
                  className={`px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    methodScope === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>รีเฟรช</span>
              </button>

              <button
                type="button"
                disabled={isLoading || scopedRecords.length === 0}
                onClick={() => exportScreeningsToCsv(scopedRecords, exportOptions)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ส่งออก CSV ({scopedRecords.length})</span>
              </button>

              <button
                type="button"
                disabled={isLoading || scopedRecords.length === 0}
                onClick={() => exportSummaryReportToExcel(scopedRecords, exportOptions)}
                title="ส่งออกรายงานสรุปผลการคัดกรอง (Excel .xlsx) พร้อมชีตสรุป สธ. รายเดือน และเคสติดตาม ตามช่วงวันที่ที่เลือก"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>ส่งออกสรุป Excel ({scopedRecords.length})</span>
              </button>

              <button
                type="button"
                disabled={isLoading || scopedRecords.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์รายงาน A4</span>
              </button>
            </div>
          </div>
        </div>

        {/* Date Range Filter Bar */}
        <div className="no-print px-4 sm:px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 mr-1 whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-teal-700" />
                <span>ตัวกรองช่วงวันที่รายงาน:</span>
              </span>
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: '7d', label: '7 วันล่าสุด' },
                  { id: '30d', label: '30 วันล่าสุด' },
                  { id: 'month', label: 'เดือนนี้' },
                  { id: 'fiscal', label: 'ปีงบฯ นี้' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDatePreset(preset.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    preset.id === 'all' && !startDate && !endDate
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              ช่วงข้อมูล: <span className="font-medium text-slate-800">{dateRangeLabel}</span> · แสดง{' '}
              <span className="font-semibold text-teal-800">{scopedRecords.length}</span> จาก{' '}
              {records.length} รายการ
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">ตั้งแต่ (พ.ศ.)</label>
              <ThaiDateInput
                compact
                value={startDate}
                onChange={setStartDate}
                ariaLabel="วันที่เริ่มต้นรายงาน"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">ถึง (พ.ศ.)</label>
              <ThaiDateInput
                compact
                value={endDate}
                onChange={setEndDate}
                ariaLabel="วันที่สิ้นสุดรายงาน"
              />
            </div>

            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>ล้างช่วงวันที่</span>
              </button>
            )}
          </div>

          {/* Age Group & Custom Age Range Filter Row */}
          <div className="pt-2.5 border-t border-slate-200/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-700 mr-1 whitespace-nowrap">
                ตัวกรองช่วงอายุ:
              </span>
              {(
                [
                  { id: 'all', label: 'ทุกช่วงอายุ' },
                  { id: 'under25', label: '< 25 ปี' },
                  { id: '25_29', label: '25–29 ปี' },
                  { id: '30_59', label: '30–59 ปี' },
                  { id: '60plus', label: '60+ ปี' },
                  { id: 'custom', label: 'กำหนดเอง' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAgePreset(preset.id);
                    if (preset.id !== 'custom') {
                      setCustomMinAge('');
                      setCustomMaxAge('');
                    }
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    agePreset === preset.id
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {agePreset === 'custom' && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    inputMode="numeric"
                    value={customMinAge}
                    onChange={(e) => setCustomMinAge(e.target.value)}
                    placeholder="ต่ำสุด"
                    aria-label="อายุต่ำสุด"
                    className="w-20 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 tabular-nums"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    inputMode="numeric"
                    value={customMaxAge}
                    onChange={(e) => setCustomMaxAge(e.target.value)}
                    placeholder="สูงสุด"
                    aria-label="อายุสูงสุด"
                    className="w-20 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 tabular-nums"
                  />
                  <span>ปี</span>
                </div>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setMethodScope('all');
                    setAgePreset('all');
                    setCustomMinAge('');
                    setCustomMaxAge('');
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>ล้างตัวกรองทั้งหมด</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 4-column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          <div className="p-4">
            <div className="text-xs text-slate-500">ผู้รับบริการในช่วงที่เลือก</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {analytics.total} <span className="text-xs font-normal text-slate-500">ราย</span>
            </div>
            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
              อายุเฉลี่ย {analytics.avgAge} ปี
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-500">กลุ่มเสี่ยงสูง (อายุ 15–29 ปี)</div>
            <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
              {analytics.highRiskCount}{' '}
              <span className="text-xs font-medium text-amber-700">
                ({formatPct(analytics.highRiskCount, analytics.total)})
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">ตามเกณฑ์ประเมินความเสี่ยง</div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-500">เก็บสิ่งส่งตรวจด้วยตนเอง</div>
            <div className="text-2xl font-bold text-sky-700 tabular-nums mt-1">
              {analytics.selfCount}{' '}
              <span className="text-xs font-medium text-sky-700">
                ({formatPct(analytics.selfCount, analytics.total)})
              </span>
            </div>
            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
              เจ้าหน้าที่เก็บ {analytics.staffCount} ราย
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-500">ไม่เคยคัดกรองในรอบ 5 ปี</div>
            <div className="text-2xl font-bold text-teal-700 tabular-nums mt-1">
              {analytics.firstTimeCount}{' '}
              <span className="text-xs font-medium text-teal-700">
                ({formatPct(analytics.firstTimeCount, analytics.total)})
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">กลุ่มเป้าหมายตรวจคัดกรองใหม่</div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((card) => (
            <div
              key={card}
              className="bg-white border border-slate-200 rounded-xl p-6 h-[340px] animate-pulse space-y-4"
            >
              <div className="h-4 bg-slate-200 rounded w-48" />
              <div className="h-[240px] bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : scopedRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            {records.length === 0
              ? 'ยังไม่มีข้อมูลสำหรับการวิเคราะห์สถิติ'
              : 'ไม่พบข้อมูลที่ตรงกับตัวกรองที่เลือก'}
          </p>
          <p className="text-xs text-slate-500">
            {records.length === 0
              ? 'เมื่อมีการบันทึกแบบฟอร์มคัดกรอง กราฟวิเคราะห์จะปรากฏขึ้นโดยอัตโนมัติ'
              : 'ลองปรับวิธีเก็บตัวอย่าง ช่วงอายุ หรือช่วงวันที่ด้านบนเพื่อดูข้อมูลทั้งหมด'}
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onGoToNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>กรอกแบบฟอร์มรายแรก</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-1 gap-5 print:gap-4">
          {/* Chart 1: Age Distribution + Risk Breakdown */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 print-avoid-break print:border-slate-300">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                การกระจายตัวตามช่วงอายุ และกลุ่มเสี่ยงสูง
              </h2>
              <p className="text-xs text-slate-500">
                เปรียบเทียบจำนวนผู้รับบริการแยกตามช่วงอายุและสัดส่วนความเสี่ยงสูง (ราย)
              </p>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.ageDistributionData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="ageGroup"
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip total={analytics.total} />} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="เกณฑ์ทั่วไป"
                    stackId="age"
                    fill="#0d9488"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="กลุ่มเสี่ยงสูง"
                    stackId="age"
                    fill="#d97706"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 2: High-Risk Group Proportion */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 print-avoid-break print:border-slate-300">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                สัดส่วนกลุ่มเสี่ยงสูง (อายุ 15–29 ปี)
              </h2>
              <p className="text-xs text-slate-500">
                สัดส่วนผู้รับบริการที่ระบุเข้าเกณฑ์ความเสี่ยงสูงเทียบกับผู้รับบริการทั้งหมด
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-7 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.riskGroupData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {analytics.riskGroupData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip total={analytics.total} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-5 space-y-3">
                {analytics.riskGroupData.map((item) => (
                  <div
                    key={item.name}
                    className="border border-slate-200 rounded-lg p-3 space-y-1 bg-slate-50/40"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.name}</span>
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {item.value} ราย{' '}
                      <span className="text-xs font-medium text-slate-500">
                        ({formatPct(item.value, analytics.total)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Chart 3: Collection Method Proportion */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 print-avoid-break print:border-slate-300">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                สัดส่วนวิธีเก็บสิ่งส่งตรวจ
              </h2>
              <p className="text-xs text-slate-500">
                เปรียบเทียบการเก็บสิ่งส่งตรวจโดยเจ้าหน้าที่ กับการเก็บด้วยตนเอง (Self-sampling)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-7 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.collectionMethodData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {analytics.collectionMethodData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip total={analytics.total} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-5 space-y-3">
                {analytics.collectionMethodData.map((item) => (
                  <div
                    key={item.name}
                    className="border border-slate-200 rounded-lg p-3 space-y-1 bg-slate-50/40"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.name}</span>
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {item.value} ราย{' '}
                      <span className="text-xs font-medium text-slate-500">
                        ({formatPct(item.value, analytics.total)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Chart 4: Prior 5-Year Screening & Staff Status */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 print-avoid-break print:border-slate-300">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                ประวัติการคัดกรองในรอบ 5 ปี และสถานะส่งตรวจ
              </h2>
              <p className="text-xs text-slate-500">
                จำนวนผู้รับบริการแยกตามประวัติคัดกรองเดิมและสถานะดำเนินการล่าสุด
              </p>
            </div>

            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.priorScreeningData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={126}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip total={analytics.total} />} />
                  <Bar dataKey="count" name="จำนวนผู้รับบริการ" radius={[0, 4, 4, 0]} maxBarSize={26}>
                    {analytics.priorScreeningData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
              {analytics.statusPipelineData.map((stage) => (
                <div key={stage.stage} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-xs text-slate-500">{stage.stage}</div>
                  <div
                    className="text-base font-bold tabular-nums mt-0.5"
                    style={{ color: stage.fill }}
                  >
                    {stage.count} ราย
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Chart 5 (Full Width): Target Age Group Proportion (Pie / Bar Switchable) */}
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5 print-avoid-break print:border-slate-300">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  สัดส่วนช่วงอายุของผู้รับบริการ (วิเคราะห์กลุ่มเป้าหมายคัดกรอง)
                </h2>
                <p className="text-xs text-slate-500">
                  จำแนก 6 ช่วงอายุ เพื่อประเมินความครอบคลุมกลุ่มเป้าหมายหลัก 30–59 ปี (
                  {analytics.coreTarget30To59Count} ราย ·{' '}
                  {formatPct(analytics.coreTarget30To59Count, analytics.total)})
                </p>
              </div>

              <div className="no-print flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 w-fit">
                <button
                  type="button"
                  onClick={() => setAgeShareChartMode('pie')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    ageShareChartMode === 'pie'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  กราฟวงกลม
                </button>
                <button
                  type="button"
                  onClick={() => setAgeShareChartMode('bar')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    ageShareChartMode === 'bar'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  กราฟแท่ง
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  {ageShareChartMode === 'pie' ? (
                    <PieChart>
                      <Pie
                        data={analytics.ageProportionData.filter((d) => d.value > 0)}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={98}
                        paddingAngle={2}
                      >
                        {analytics.ageProportionData
                          .filter((d) => d.value > 0)
                          .map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip total={analytics.total} />} />
                    </PieChart>
                  ) : (
                    <BarChart
                      data={analytics.ageProportionData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTooltip total={analytics.total} />} />
                      <Bar dataKey="value" name="จำนวนผู้รับบริการ" radius={[4, 4, 0, 0]} maxBarSize={44}>
                        {analytics.ageProportionData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-6 space-y-2">
                {analytics.ageProportionData.map((item) => (
                  <div
                    key={item.name}
                    className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-slate-800 whitespace-nowrap">
                          {item.name}
                        </span>
                        <span className="text-slate-500 truncate">({item.note})</span>
                      </div>
                      <div className="font-mono-tabular font-semibold text-slate-900 whitespace-nowrap shrink-0">
                        {item.value} ราย{' '}
                        <span className="text-slate-500 font-normal">({item.pct.toFixed(1)}%)</span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, item.pct)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Chart 6 (Full Width): HPV DNA Lab Result Proportion Pie Chart */}
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5 print-avoid-break print:border-slate-300">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  สัดส่วนผลการตรวจแล็บ HPV DNA Test (Negative, Positive, Pending)
                </h2>
                <p className="text-xs text-slate-500">
                  ออกผลตรวจแล้ว {analytics.labReportedTotal} จาก {analytics.total} ราย ·
                  อัตราพบเชื้อ (Positivity Rate) {analytics.labPositivityRate}% ของผลที่ออกแล้ว
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.labResultData.filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={98}
                      paddingAngle={2}
                    >
                      {analytics.labResultData
                        .filter((d) => d.value > 0)
                        .map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip total={analytics.total} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-6 space-y-2.5">
                {analytics.labResultData.map((item) => (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-lg px-4 py-3 bg-slate-50/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.swatchClass}`} />
                        <span className={`text-xs font-semibold ${item.textClass}`}>
                          {item.name}
                        </span>
                      </div>
                      <div className="font-mono-tabular text-sm font-bold text-slate-900 whitespace-nowrap shrink-0">
                        {item.value} ราย{' '}
                        <span className="text-xs text-slate-500 font-normal">
                          ({item.pct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500">{item.detail}</div>

                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${item.swatchClass}`}
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Formal A4 Print Footer */}
      <div className="print-only-block pt-3 border-t border-slate-300 text-xs text-slate-600">
        <div className="flex justify-between">
          <span>ผู้พิมพ์รายงาน: {currentUser.displayName || currentUser.email}</span>
          <span>แบบฟอร์มคัดกรอง HPV DNA Test · V.160923</span>
        </div>
      </div>
    </div>
  );
}
