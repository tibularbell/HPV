import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Barcode,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileStack,
  FileText,
  FlaskConical,
  Lock,
  MessageSquare,
  Pencil,
  PhoneCall,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ClinicSettings,
  FollowUpStatus,
  LabResultStatus,
  ScreeningRecord,
  StaffStatus,
} from '../types/screening';
import { exportScreeningsToCsv, exportScreeningsToExcel } from '../utils/csvExport';
import { exportBackupToJson } from '../utils/jsonBackup';
import {
  formatThaiDate,
  formatThaiNationalId,
  getDaysSinceIsoDate,
} from '../utils/thaiValidation';
import { LabResultImportModal, type BatchLabUpdateItem } from './LabResultImportModal';
import { LabResultModal } from './LabResultModal';
import type { LabReportMode } from './PrintableLabReport';
import type { SpecimenLabelSize } from './PrintableSpecimenLabel';
import { SmsReminderModal, type SmsReminderTarget } from './SmsReminderModal';
import { ThaiDateInput } from './ThaiDateInput';

interface StaffRegistryProps {
  currentUser: User | null;
  isAdmin: boolean;
  clinicSettings: ClinicSettings;
  records: ScreeningRecord[];
  totalCount: number | null;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onLoadAll: () => void;
  onEditRecord: (record: ScreeningRecord) => void;
  onPrintRecord: (record: ScreeningRecord) => void;
  onPrintAppointmentCard: (record: ScreeningRecord) => void;
  onPrintSpecimenLabel: (record: ScreeningRecord, preferredSize?: SpecimenLabelSize) => void;
  onPrintBatchSpecimenLabels: (scopedRecords: ScreeningRecord[]) => void;
  onOpenLabReport: (
    mode: LabReportMode,
    record: ScreeningRecord | undefined,
    scopedRecords: ScreeningRecord[],
    selectedIds?: string[],
  ) => void;
  onUpdateLabResult: (
    recordId: string,
    payload: {
      labResultStatus: LabResultStatus;
      hpvGenotype: string;
      labResultDate: string;
      labResultNote: string;
      followUpStatus: FollowUpStatus;
      colposcopyDate: string;
      followUpNote: string;
      markSentToLab: boolean;
    },
  ) => Promise<void>;
  onBatchUpdateLabResults?: (
    updates: BatchLabUpdateItem[],
    onProgress: (done: number, total: number) => void,
  ) => Promise<{ updated: number }>;
  onDeleteRecord: (id: string) => Promise<void>;
  onGoToNewForm: () => void;
  onSignIn: () => void;
}

type StatusFilter = 'all' | StaffStatus;
type LabFilter = 'all' | LabResultStatus | 'overdue_14d';
type FollowUpFilter = 'all' | 'needs_followup' | 'pending_contact' | 'contacted' | 'unreachable' | 'has_colposcopy';

const OVERDUE_LAB_DAYS = 14;

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getPendingLabDays(rec: ScreeningRecord): number {
  if (rec.labResultStatus !== 'pending') return 0;
  const baseDate = rec.collectionDate || toLocalIsoDate(rec.createdAtMs);
  return getDaysSinceIsoDate(baseDate);
}

function StatusText({ status }: { status: StaffStatus }) {
  if (status === 'sent_to_lab') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <FlaskConical className="w-3.5 h-3.5" />
        <span>ส่งตรวจแล้ว</span>
      </span>
    );
  }
  if (status === 'authen_completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Authen แล้ว</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5" />
      <span>รอตรวจสอบ</span>
    </span>
  );
}

function LabResultCell({ rec, pendingDays }: { rec: ScreeningRecord; pendingDays: number }) {
  const followUpBadge = (() => {
    if (rec.labResultStatus !== 'positive' && rec.labResultStatus !== 'unsatisfactory') {
      return null;
    }
    const status =
      rec.followUpStatus === 'not_required' ? 'pending_contact' : rec.followUpStatus;
    if (status === 'contacted') {
      return (
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
          <PhoneCall className="w-3 h-3 shrink-0" />
          <span>
            โทรแจ้งแล้ว
            {rec.colposcopyDate ? ` · ส่องกล้อง ${formatThaiDate(rec.colposcopyDate)}` : ''}
          </span>
        </div>
      );
    }
    if (status === 'unreachable') {
      return (
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 whitespace-nowrap">
          <PhoneCall className="w-3 h-3 shrink-0" />
          <span>ติดต่อไม่ได้</span>
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 whitespace-nowrap">
        <PhoneCall className="w-3 h-3 shrink-0" />
        <span>
          รอโทรแจ้งผล
          {rec.colposcopyDate ? ` · นัด ${formatThaiDate(rec.colposcopyDate)}` : ''}
        </span>
      </div>
    );
  })();

  if (rec.labResultStatus === 'positive') {
    return (
      <div className="space-y-0.5">
        <div className="text-xs font-semibold text-rose-700 whitespace-nowrap">
          Positive (พบเชื้อ)
        </div>
        <div className="text-[11px] font-medium text-rose-900 whitespace-nowrap">
          {rec.hpvGenotype || 'ไม่ระบุสายพันธุ์'}
        </div>
        {followUpBadge}
      </div>
    );
  }
  if (rec.labResultStatus === 'negative') {
    return (
      <div className="space-y-0.5">
        <div className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
          Negative (ไม่พบเชื้อ)
        </div>
        {rec.labResultDate && (
          <div className="text-[11px] text-slate-500 font-mono-tabular whitespace-nowrap">
            {formatThaiDate(rec.labResultDate)}
          </div>
        )}
      </div>
    );
  }
  if (rec.labResultStatus === 'unsatisfactory') {
    const status =
      rec.followUpStatus === 'not_required' ? 'pending_contact' : rec.followUpStatus;
    return (
      <div className="space-y-0.5">
        <div className="text-xs font-semibold text-amber-700 whitespace-nowrap">
          สิ่งส่งตรวจไม่เหมาะสม
        </div>
        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 whitespace-nowrap">
          <PhoneCall className="w-3 h-3 shrink-0" />
          <span>
            {status === 'contacted'
              ? 'โทรแจ้งแล้ว'
              : status === 'unreachable'
                ? 'ติดต่อไม่ได้'
                : 'รอโทรแจ้ง'}
          </span>
        </div>
      </div>
    );
  }
  if (pendingDays > OVERDUE_LAB_DAYS) {
    return (
      <div className="space-y-0.5">
        <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>รอผลเกิน {OVERDUE_LAB_DAYS} วัน</span>
        </div>
        <div className="text-[11px] font-medium text-amber-700 tabular-nums whitespace-nowrap">
          รอแล้ว {pendingDays} วัน
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-0.5">
      <div className="text-xs text-slate-500 whitespace-nowrap">รอผลตรวจ</div>
      {pendingDays > 0 && (
        <div className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
          รอมาแล้ว {pendingDays} วัน
        </div>
      )}
    </div>
  );
}

export function StaffRegistry({
  currentUser,
  isAdmin,
  clinicSettings,
  records,
  totalCount,
  hasMore,
  isLoading,
  isLoadingMore,
  onRefresh,
  onLoadMore,
  onLoadAll,
  onEditRecord,
  onPrintRecord,
  onPrintAppointmentCard,
  onPrintSpecimenLabel,
  onPrintBatchSpecimenLabels,
  onOpenLabReport,
  onUpdateLabResult,
  onBatchUpdateLabResults,
  onDeleteRecord,
  onGoToNewForm,
  onSignIn,
}: StaffRegistryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [labFilter, setLabFilter] = useState<LabFilter>('all');
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [smsTarget, setSmsTarget] = useState<SmsReminderTarget | null>(null);
  const [labTarget, setLabTarget] = useState<ScreeningRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const metrics = useMemo(() => {
    const total = records.length;
    const pending = records.filter((r) => r.staffStatus === 'pending').length;
    const completed = records.filter((r) => r.staffStatus !== 'pending').length;
    const selfCount = records.filter((r) => r.collectionMethod === 'self').length;
    const labPending = records.filter((r) => r.labResultStatus === 'pending').length;
    const labNegative = records.filter((r) => r.labResultStatus === 'negative').length;
    const labPositive = records.filter((r) => r.labResultStatus === 'positive').length;
    const labUnsatisfactory = records.filter((r) => r.labResultStatus === 'unsatisfactory').length;
    const overdueRecords = records.filter((r) => getPendingLabDays(r) > OVERDUE_LAB_DAYS);
    const needsFollowUp = records.filter(
      (r) => r.labResultStatus === 'positive' || r.labResultStatus === 'unsatisfactory',
    );
    const followUpPendingContact = needsFollowUp.filter(
      (r) => r.followUpStatus === 'not_required' || r.followUpStatus === 'pending_contact',
    ).length;
    const followUpContacted = needsFollowUp.filter((r) => r.followUpStatus === 'contacted').length;
    const followUpUnreachable = needsFollowUp.filter(
      (r) => r.followUpStatus === 'unreachable',
    ).length;
    const followUpColposcopy = records.filter(
      (r) => r.labResultStatus === 'positive' && Boolean(r.colposcopyDate),
    ).length;
    return {
      total,
      pending,
      completed,
      selfCount,
      labPending,
      labNegative,
      labPositive,
      labUnsatisfactory,
      overdueRecords,
      labOverdue14: overdueRecords.length,
      needsFollowUpCount: needsFollowUp.length,
      followUpPendingContact,
      followUpContacted,
      followUpUnreachable,
      followUpColposcopy,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter !== 'all' && rec.staffStatus !== statusFilter) return false;
      if (labFilter === 'overdue_14d') {
        if (getPendingLabDays(rec) <= OVERDUE_LAB_DAYS) return false;
      } else if (labFilter !== 'all' && rec.labResultStatus !== labFilter) {
        return false;
      }
      if (followUpFilter !== 'all') {
        const isAbnormal =
          rec.labResultStatus === 'positive' || rec.labResultStatus === 'unsatisfactory';
        const effFollowUp: FollowUpStatus = isAbnormal
          ? rec.followUpStatus === 'not_required'
            ? 'pending_contact'
            : rec.followUpStatus
          : 'not_required';
        if (followUpFilter === 'needs_followup' && !isAbnormal) return false;
        if (followUpFilter === 'pending_contact' && effFollowUp !== 'pending_contact') return false;
        if (followUpFilter === 'contacted' && effFollowUp !== 'contacted') return false;
        if (followUpFilter === 'unreachable' && effFollowUp !== 'unreachable') return false;
        if (
          followUpFilter === 'has_colposcopy' &&
          !(rec.labResultStatus === 'positive' && Boolean(rec.colposcopyDate))
        ) {
          return false;
        }
      }
      if (startDate || endDate) {
        const serviceDate = rec.collectionDate || toLocalIsoDate(rec.createdAtMs);
        if (startDate && serviceDate < startDate) return false;
        if (endDate && serviceDate > endDate) return false;
      }
      if (!q) return true;
      return (
        rec.fullName.toLowerCase().includes(q) ||
        rec.nationalId.includes(q.replace(/\D/g, '') || q) ||
        rec.hn.toLowerCase().includes(q) ||
        rec.authenCode.toLowerCase().includes(q) ||
        rec.hpvGenotype.toLowerCase().includes(q) ||
        rec.followUpNote.toLowerCase().includes(q) ||
        rec.phone.includes(q)
      );
    });
  }, [records, searchTerm, statusFilter, labFilter, followUpFilter, startDate, endDate]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedVisibleRecords = useMemo(
    () => filteredRecords.filter((r) => selectedIdSet.has(r.id)),
    [filteredRecords, selectedIdSet],
  );
  const allVisibleSelected =
    filteredRecords.length > 0 && filteredRecords.every((r) => selectedIdSet.has(r.id));

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredRecords.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const rec of filteredRecords) {
        next.add(rec.id);
      }
      setSelectedIds(Array.from(next));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  if (!currentUser) {
    return (
      <div className="no-print max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            ทะเบียนข้อมูลผู้รับบริการ (สำหรับเจ้าหน้าที่)
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            เพื่อคุ้มครองข้อมูลส่วนบุคคลและประวัติสุขภาพของผู้รับบริการ
            กรุณาเข้าสู่ระบบด้วยบัญชี Google ของเจ้าหน้าที่เพื่อดู ค้นหา แก้ไข พิมพ์ A4
            และส่งออกไฟล์ข้อมูล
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

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    try {
      await onDeleteRecord(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="no-print max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* Header & Metrics Strip */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              ทะเบียนข้อมูลผู้รับบริการ HPV DNA Test
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'สิทธิ์เจ้าหน้าที่คลินิก · สามารถดู แก้ไข Authen Code/HN พิมพ์ A4 และส่งออก CSV / Excel ได้ทั้งหมด'
                : 'แสดงเฉพาะรายการที่คุณเป็นผู้บันทึก (หากต้องการดูรายการทั้งหมด กรุณาให้ผู้ดูแลเพิ่มสิทธิ์เจ้าหน้าที่)'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
            {isAdmin && onBatchUpdateLabResults && (
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                title="อัปโหลดไฟล์ Excel (.xlsx) หรือ CSV เพื่อจับคู่และลงผลแล็บหลายคนพร้อมกัน"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-teal-800 bg-white border border-teal-300 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าผลแล็บ (Excel/CSV)</span>
              </button>
            )}
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() =>
                onOpenLabReport(
                  selectedVisibleRecords.length === 1 ? 'individual' : 'batch_individual',
                  selectedVisibleRecords.length === 1 ? selectedVisibleRecords[0] : undefined,
                  filteredRecords,
                  selectedVisibleRecords.length > 0
                    ? selectedVisibleRecords.map((r) => r.id)
                    : undefined,
                )
              }
              title="พิมพ์ใบรายงานผลแล็บอย่างเป็นทางการสำหรับผู้รับบริการ (รายบุคคล หรือแบบกลุ่ม)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileStack className="w-3.5 h-3.5" />
              <span>
                ใบรายงานผลแล็บ (
                {selectedVisibleRecords.length > 0
                  ? selectedVisibleRecords.length
                  : filteredRecords.length}
                )
              </span>
            </button>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => onOpenLabReport('weekly', undefined, filteredRecords)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>สรุปผลรายสัปดาห์</span>
            </button>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => onPrintBatchSpecimenLabels(filteredRecords)}
              title="พิมพ์สติ๊กเกอร์สิ่งส่งตรวจรวม Barcode/QR บนกระดาษ 860×1400 mm."
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Barcode className="w-3.5 h-3.5 text-teal-700" />
              <span>สติ๊กเกอร์รวม 860×1400 ({filteredRecords.length})</span>
            </button>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() =>
                exportBackupToJson(
                  filteredRecords,
                  clinicSettings,
                  currentUser.email || currentUser.displayName || 'staff',
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>สำรอง .json ({filteredRecords.length})</span>
            </button>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() =>
                exportScreeningsToCsv(filteredRecords, {
                  clinicName: clinicSettings.clinicName || undefined,
                  startDate: startDate || undefined,
                  endDate: endDate || undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ส่งออก CSV ({filteredRecords.length})</span>
            </button>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() =>
                exportScreeningsToExcel(filteredRecords, {
                  clinicName: clinicSettings.clinicName || undefined,
                  startDate: startDate || undefined,
                  endDate: endDate || undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel ({filteredRecords.length})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          <div className="p-4">
            <div className="text-xs text-slate-500">
              {totalCount !== null ? 'ระเบียนทั้งหมดในฐานข้อมูล' : 'ระเบียนที่โหลดแล้ว'}
            </div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {totalCount !== null ? totalCount : metrics.total}
            </div>
            {totalCount !== null && totalCount > records.length && (
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                โหลดมาแสดงแล้ว {records.length} รายการ
              </div>
            )}
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">รอตรวจสอบ / รอ Authen</div>
            <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
              {metrics.pending}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Authen / ส่งตรวจแล้ว</div>
            <div className="text-2xl font-bold text-teal-700 tabular-nums mt-1">
              {metrics.completed}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">เก็บด้วยตนเอง (Self)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {metrics.selfCount}
            </div>
          </div>
        </div>
      </div>

      {/* Overdue >14 Days Pending Lab Result Alert Banner */}
      {!isLoading && metrics.labOverdue14 > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-amber-950">
                แจ้งเตือน: พบผู้รับบริการรอผลตรวจแล็บเกิน {OVERDUE_LAB_DAYS} วัน จำนวน{' '}
                {metrics.labOverdue14} ราย
              </h2>
              <p className="text-xs text-amber-800 leading-relaxed">
                กรุณาติดตามผลตรวจจากห้องปฏิบัติการและอัปเดตผลในทะเบียน:{' '}
                {metrics.overdueRecords
                  .slice(0, 3)
                  .map(
                    (r) =>
                      `${r.fullName}${r.hn ? ` (HN ${r.hn})` : ''} รอ ${getPendingLabDays(r)} วัน`,
                  )
                  .join(' · ')}
                {metrics.labOverdue14 > 3 ? ` และอีก ${metrics.labOverdue14 - 3} ราย` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setLabFilter((prev) => (prev === 'overdue_14d' ? 'all' : 'overdue_14d'))
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              labFilter === 'overdue_14d'
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-amber-600 text-white hover:bg-amber-700'
            }`}
          >
            <span>
              {labFilter === 'overdue_14d'
                ? 'แสดงทั้งหมด'
                : `ดูเฉพาะเคสเกิน 14 วัน (${metrics.labOverdue14})`}
            </span>
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา ชื่อ-นามสกุล, บัตรประชาชน, HN, Authen Code..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'pending', label: 'รอตรวจสอบ' },
                { id: 'authen_completed', label: 'Authen แล้ว' },
                { id: 'sent_to_lab', label: 'ส่งตรวจแล้ว' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lab Result Segmented Filter Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
              สถานะผลตรวจแล็บ:
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto flex-1 lg:flex-initial">
            {(
              [
                {
                  id: 'all',
                  label: `ทั้งหมด (${metrics.total})`,
                  activeCls: 'bg-white text-slate-900 shadow-sm',
                },
                {
                  id: 'pending',
                  label: `รอผล (Pending) · ${metrics.labPending}`,
                  activeCls: 'bg-white text-amber-800 shadow-sm',
                },
                {
                  id: 'overdue_14d',
                  label: `รอผลเกิน 14 วัน · ${metrics.labOverdue14}`,
                  activeCls: 'bg-amber-600 text-white shadow-sm',
                },
                {
                  id: 'negative',
                  label: `Negative · ${metrics.labNegative}`,
                  activeCls: 'bg-white text-emerald-800 shadow-sm',
                },
                {
                  id: 'positive',
                  label: `Positive (ต้องติดตาม) · ${metrics.labPositive}`,
                  activeCls: 'bg-rose-600 text-white shadow-sm',
                },
                {
                  id: 'unsatisfactory',
                  label: `เก็บใหม่ · ${metrics.labUnsatisfactory}`,
                  activeCls: 'bg-white text-amber-900 shadow-sm',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLabFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  labFilter === tab.id
                    ? tab.activeCls
                    : tab.id === 'positive' && metrics.labPositive > 0
                      ? 'text-rose-700 hover:text-rose-900'
                      : tab.id === 'overdue_14d' && metrics.labOverdue14 > 0
                        ? 'text-amber-800 font-semibold hover:text-amber-950'
                        : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Follow-up & Colposcopy Filter Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
              ติดตามผลผิดปกติ / ส่องกล้อง:
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto flex-1 lg:flex-initial">
            {(
              [
                {
                  id: 'all',
                  label: 'ทั้งหมด',
                  activeCls: 'bg-white text-slate-900 shadow-sm',
                },
                {
                  id: 'needs_followup',
                  label: `เคสต้องติดตาม · ${metrics.needsFollowUpCount}`,
                  activeCls: 'bg-white text-rose-800 shadow-sm',
                },
                {
                  id: 'pending_contact',
                  label: `รอโทรแจ้ง · ${metrics.followUpPendingContact}`,
                  activeCls: 'bg-amber-600 text-white shadow-sm',
                },
                {
                  id: 'contacted',
                  label: `โทรแจ้งแล้ว · ${metrics.followUpContacted}`,
                  activeCls: 'bg-white text-emerald-800 shadow-sm',
                },
                {
                  id: 'unreachable',
                  label: `ติดต่อไม่ได้ · ${metrics.followUpUnreachable}`,
                  activeCls: 'bg-rose-600 text-white shadow-sm',
                },
                {
                  id: 'has_colposcopy',
                  label: `นัดส่องกล้อง · ${metrics.followUpColposcopy}`,
                  activeCls: 'bg-teal-600 text-white shadow-sm',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFollowUpFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  followUpFilter === tab.id
                    ? tab.activeCls
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full sm:w-auto">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>ช่วงวันที่รับบริการ:</span>
            </span>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">ตั้งแต่</label>
              <ThaiDateInput
                compact
                value={startDate}
                onChange={setStartDate}
                ariaLabel="วันที่เริ่มต้น"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">ถึง</label>
              <ThaiDateInput
                compact
                value={endDate}
                onChange={setEndDate}
                ariaLabel="วันที่สิ้นสุด"
              />
            </div>

            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>ล้างวันที่</span>
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            แสดง {filteredRecords.length} จาก {records.length} รายการ
            {totalCount !== null && totalCount > records.length
              ? ` (ฐานข้อมูลทั้งหมด ${totalCount} รายการ)`
              : ''}
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {selectedVisibleRecords.length > 0 && (
          <div className="px-4 py-2.5 bg-teal-50/80 border-b border-teal-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-semibold text-teal-950 tabular-nums">
                เลือกผู้รับบริการแล้ว {selectedVisibleRecords.length} ราย
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-teal-800 hover:underline font-medium"
              >
                ล้างการเลือก
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedVisibleRecords.length === 1 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenLabReport('individual', selectedVisibleRecords[0], filteredRecords)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบรายงานผลรายบุคคล</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenLabReport(
                    'batch_individual',
                    undefined,
                    filteredRecords,
                    selectedVisibleRecords.map((r) => r.id),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                <FileStack className="w-3.5 h-3.5" />
                <span>พิมพ์ใบรายงานผลแบบกลุ่ม ({selectedVisibleRecords.length} ราย)</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintBatchSpecimenLabels(selectedVisibleRecords)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Barcode className="w-3.5 h-3.5 text-teal-700" />
                <span>พิมพ์สติ๊กเกอร์ 860×1400 ({selectedVisibleRecords.length})</span>
              </button>
            </div>
          </div>
        )}
        {isLoading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="px-4 py-3.5 flex items-center gap-4 animate-pulse">
                <div className="h-4 bg-slate-200 rounded w-24" />
                <div className="h-4 bg-slate-200 rounded w-40" />
                <div className="h-4 bg-slate-200 rounded w-32" />
                <div className="h-4 bg-slate-200 rounded flex-1" />
              </div>
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              {records.length === 0
                ? 'ยังไม่มีข้อมูลการลงทะเบียนผู้รับบริการในระบบ'
                : 'ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา'}
            </p>
            <p className="text-xs text-slate-500">
              {records.length === 0
                ? 'เริ่มต้นด้วยการกรอกแบบฟอร์มคัดกรอง HPV DNA Test เพื่อบันทึกข้อมูลรายแรก'
                : 'ลองล้างคำค้นหา ช่วงวันที่ หรือเปลี่ยนตัวกรองสถานะด้านบน'}
            </p>
            {records.length === 0 ? (
              <button
                type="button"
                onClick={onGoToNewForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>กรอกแบบฟอร์มรายแรก</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setLabFilter('all');
                  setFollowUpFilter('all');
                  setStartDate('');
                  setEndDate('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>ล้างตัวกรองทั้งหมด</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List View */}
            <div className="md:hidden divide-y divide-slate-200">
              <div className="px-4 py-2.5 bg-slate-50 flex items-center justify-between gap-2 text-xs text-slate-600">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span className="font-medium">เลือกทั้งหมด ({filteredRecords.length} ราย)</span>
                </label>
              </div>
              {filteredRecords.map((rec) => {
                const pendingDays = getPendingLabDays(rec);
                const isOverdueLab = pendingDays > OVERDUE_LAB_DAYS;
                const isSelected = selectedIdSet.has(rec.id);
                return (
                  <div
                    key={rec.id}
                    className={`p-4 space-y-3 ${
                      isSelected
                        ? 'bg-teal-50/50'
                        : isOverdueLab
                          ? 'bg-amber-50/40'
                          : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectRow(rec.id)}
                        aria-label={`เลือก ${rec.fullName}`}
                        className="w-5 h-5 mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm text-slate-900 leading-snug">
                            {rec.fullName}
                          </div>
                          <StatusText status={rec.staffStatus} />
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          อายุ {rec.age} ปี · {rec.phone} ·{' '}
                          {rec.collectionMethod === 'self' ? 'เก็บเอง' : 'เจ้าหน้าที่เก็บ'}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-600">
                          {formatThaiNationalId(rec.nationalId)}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-600">
                          HN: {rec.hn || '-'} · Authen: {rec.authenCode || '-'}
                        </div>
                        <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => setLabTarget(rec)}
                              className="text-left focus:outline-none"
                            >
                              <LabResultCell rec={rec} pendingDays={pendingDays} />
                            </button>
                          ) : (
                            <LabResultCell rec={rec} pendingDays={pendingDays} />
                          )}
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(rec.createdAtMs).toLocaleDateString('th-TH', {
                              year: '2-digit',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {confirmDeleteId === rec.id ? (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={deletingId === rec.id}
                          onClick={() => handleConfirmDelete(rec.id)}
                          className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg"
                        >
                          {deletingId === rec.id ? 'กำลังลบ...' : 'ยืนยันลบระเบียน'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setLabTarget(rec)}
                            className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                          >
                            <FlaskConical className="w-4 h-4 text-teal-700" />
                            <span>ผลแล็บ</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenLabReport('individual', rec, filteredRecords)}
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                        >
                          <FileText className="w-4 h-4 text-teal-700" />
                          <span>ใบรายงาน</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintSpecimenLabel(rec, 'sheet_860x1400')}
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                        >
                          <QrCode className="w-4 h-4 text-teal-700" />
                          <span>สติ๊กเกอร์</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditRecord(rec)}
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                        >
                          <Pencil className="w-4 h-4 text-slate-700" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintAppointmentCard(rec)}
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                        >
                          <CreditCard className="w-4 h-4 text-slate-700" />
                          <span>บัตรนัด</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSmsTarget({
                              fullName: rec.fullName,
                              phone: rec.phone,
                              clinicName: rec.clinicName || clinicSettings.clinicName,
                              collectionDate: rec.collectionDate,
                              collectionMethod: rec.collectionMethod,
                              highRiskAge15To29: rec.highRiskAge15To29,
                            })
                          }
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-teal-50"
                        >
                          <MessageSquare className="w-4 h-4 text-slate-700" />
                          <span>SMS</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintRecord(rec)}
                          className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg active:bg-slate-100"
                        >
                          <Printer className="w-4 h-4 text-slate-700" />
                          <span>พิมพ์ A4</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="inline-flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[10px] font-medium text-red-700 bg-red-50/60 border border-red-200 rounded-lg active:bg-red-100"
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                            <span>ลบ</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pl-4 pr-2 w-9">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="เลือกผู้รับบริการทั้งหมดในตาราง"
                      className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">วันที่ส่งข้อมูล</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">ผู้รับบริการ</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">เลขบัตรประชาชน</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">HN / Authen</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">วิธีเก็บตัวอย่าง</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">ผลแล็บ HPV</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRecords.map((rec) => {
                  const pendingDays = getPendingLabDays(rec);
                  const isOverdueLab = pendingDays > OVERDUE_LAB_DAYS;
                  const isSelected = selectedIdSet.has(rec.id);
                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-teal-50/50 hover:bg-teal-50/80'
                          : isOverdueLab
                            ? 'bg-amber-50/40 hover:bg-amber-50/75'
                            : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(rec.id)}
                          aria-label={`เลือก ${rec.fullName}`}
                          className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {new Date(rec.createdAtMs).toLocaleDateString('th-TH', {
                          year: '2-digit',
                          month: 'short',
                          day: 'numeric',
                        })}
                        <div className="text-[11px] text-slate-400">
                          {new Date(rec.createdAtMs).toLocaleTimeString('th-TH', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>

                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{rec.fullName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          อายุ {rec.age} ปี · {rec.phone}
                        </div>
                      </td>

                      <td className="py-2.5 px-4 text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                        {formatThaiNationalId(rec.nationalId)}
                      </td>

                      <td className="py-2.5 px-4 text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                        <div>HN: {rec.hn || '-'}</div>
                        <div className="text-slate-500">Authen: {rec.authenCode || '-'}</div>
                      </td>

                      <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {rec.collectionMethod === 'self' ? 'เก็บด้วยตนเอง' : 'เจ้าหน้าที่เก็บ'}
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText status={rec.staffStatus} />
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => setLabTarget(rec)}
                            className="text-left hover:underline focus:outline-none"
                            title="คลิกเพื่อบันทึก / แก้ไขผลการตรวจแล็บ HPV DNA"
                          >
                            <LabResultCell rec={rec} pendingDays={pendingDays} />
                          </button>
                        ) : (
                          <LabResultCell rec={rec} pendingDays={pendingDays} />
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === rec.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === rec.id}
                              onClick={() => handleConfirmDelete(rec.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700"
                            >
                              {deletingId === rec.id ? 'กำลังลบ...' : 'ยืนยันลบ'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded hover:bg-slate-50"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setLabTarget(rec)}
                                className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                                title="บันทึกผลตรวจแล็บ HPV DNA"
                              >
                                <FlaskConical className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setSmsTarget({
                                  fullName: rec.fullName,
                                  phone: rec.phone,
                                  clinicName: rec.clinicName || clinicSettings.clinicName,
                                  collectionDate: rec.collectionDate,
                                  collectionMethod: rec.collectionMethod,
                                  highRiskAge15To29: rec.highRiskAge15To29,
                                })
                              }
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="จำลองส่ง SMS แจ้งเตือนวันนัด"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintAppointmentCard(rec)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="พิมพ์บัตรนัดหมาย (A5/พกพา)"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintSpecimenLabel(rec, 'sheet_860x1400')}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="พิมพ์สติ๊กเกอร์หลอดตรวจ Barcode/QR (860×1400 mm.)"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditRecord(rec)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="ดู / แก้ไขข้อมูล"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintRecord(rec)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                              title="พิมพ์ใบฟอร์ม A4"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLabReport('individual', rec, filteredRecords)}
                              className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="พิมพ์ใบรายงานผลแล็บอย่างเป็นทางการ (รายบุคคล)"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                title="ลบระเบียน"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Cursor-Based Pagination Footer */}
        {!isLoading && (hasMore || (totalCount !== null && totalCount > 100)) && (
          <div className="px-4 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              โหลดข้อมูลแล้ว <span className="font-semibold text-slate-900">{records.length}</span>
              {totalCount !== null ? (
                <>
                  {' '}
                  จากทั้งหมด <span className="font-semibold text-slate-900">{totalCount}</span> รายการ
                </>
              ) : (
                ' รายการ'
              )}
              {!hasMore && ' (แสดงครบทั้งหมดแล้ว)'}
            </div>
            {hasMore && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={onLoadMore}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMore ? 'animate-spin' : ''}`} />
                  <span>{isLoadingMore ? 'กำลังโหลดเพิ่ม...' : 'โหลดเพิ่มอีก 100 รายการ'}</span>
                </button>
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={onLoadAll}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <span>โหลดทั้งหมด</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <SmsReminderModal
        isOpen={smsTarget !== null}
        target={smsTarget}
        onClose={() => setSmsTarget(null)}
      />

      <LabResultModal
        isOpen={labTarget !== null}
        record={labTarget}
        onClose={() => setLabTarget(null)}
        onSave={onUpdateLabResult}
      />

      {isAdmin && onBatchUpdateLabResults && (
        <LabResultImportModal
          isOpen={importModalOpen}
          records={records}
          totalCount={totalCount}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadAll={onLoadAll}
          onApplyBatch={onBatchUpdateLabResults}
          onClose={() => setImportModalOpen(false)}
        />
      )}
    </div>
  );
}
