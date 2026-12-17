import { CalendarRange, Printer, UserCheck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ClinicSettings, ScreeningRecord } from '../types/screening';
import {
  groupRecordsByWeek,
  LabReportView,
  type LabReportConfig,
  type LabReportMode,
} from './PrintableLabReport';

interface LabReportModalProps {
  isOpen: boolean;
  initialMode: LabReportMode;
  initialRecord: ScreeningRecord | null;
  records: ScreeningRecord[];
  clinicSettings: ClinicSettings;
  printedBy: string;
  onClose: () => void;
  onPrint: (config: LabReportConfig) => void;
}

export function LabReportModal({
  isOpen,
  initialMode,
  initialRecord,
  records,
  clinicSettings,
  printedBy,
  onClose,
  onPrint,
}: LabReportModalProps) {
  const [mode, setMode] = useState<LabReportMode>('weekly');
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>('all');
  const [includeAllPatientsInWeekly, setIncludeAllPatientsInWeekly] = useState<boolean>(false);

  const weekBuckets = useMemo(() => groupRecordsByWeek(records), [records]);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    if (initialRecord) {
      setSelectedRecordId(initialRecord.id);
    } else if (records.length > 0) {
      setSelectedRecordId(records[0].id);
    } else {
      setSelectedRecordId('');
    }
    setSelectedWeekKey('all');
    setIncludeAllPatientsInWeekly(false);
  }, [isOpen, initialMode, initialRecord, records]);

  if (!isOpen) return null;

  const activeRecord =
    records.find((r) => r.id === selectedRecordId) ?? initialRecord ?? records[0] ?? null;

  const config: LabReportConfig = {
    mode,
    record: activeRecord,
    records,
    selectedWeekKey,
    includeAllPatientsInWeekly,
    printedBy,
  };

  const canPrint =
    mode === 'individual' ? activeRecord !== null : records.length > 0;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              พิมพ์รายงานสรุปผลการตรวจแล็บ HPV DNA Test (A4)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เลือกรูปแบบรายงานแยกตามรายบุคคล หรือสรุปรายสัปดาห์ พร้อมตรวจสอบตัวอย่างก่อนสั่งพิมพ์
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

        {/* Controls */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end shrink-0">
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ประเภทรายงาน
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('weekly')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === 'weekly'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                <span>สรุปรายสัปดาห์</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('individual')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === 'individual'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>รายงานรายบุคคล</span>
              </button>
            </div>
          </div>

          {mode === 'weekly' ? (
            <>
              <div className="lg:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  เลือกสัปดาห์ที่ต้องการพิมพ์
                </label>
                <select
                  value={selectedWeekKey}
                  onChange={(e) => setSelectedWeekKey(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                >
                  <option value="all">
                    ทุกสัปดาห์ตามตัวกรอง ({weekBuckets.length} สัปดาห์ · {records.length} ราย)
                  </option>
                  {weekBuckets.map((b) => (
                    <option key={b.weekStartIso} value={b.weekStartIso}>
                      {b.label} ({b.total} ราย · Positive {b.positive})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-4 flex items-center pb-1.5">
                {selectedWeekKey === 'all' ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeAllPatientsInWeekly}
                      onChange={(e) => setIncludeAllPatientsInWeekly(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>แสดงรายชื่อผู้รับบริการทุกราย (ไม่เฉพาะเคสติดตาม)</span>
                  </label>
                ) : (
                  <span className="text-xs text-slate-500">
                    แสดงรายชื่อผู้รับบริการครบทุกรายในสัปดาห์ที่เลือก
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="lg:col-span-8">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                เลือกผู้รับบริการสำหรับใบรายงานผลรายบุคคล
              </label>
              <select
                value={activeRecord?.id ?? ''}
                onChange={(e) => setSelectedRecordId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              >
                {records.length === 0 ? (
                  <option value="">ไม่มีข้อมูลผู้รับบริการในรายการ</option>
                ) : (
                  records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} {r.hn ? `(HN: ${r.hn})` : ''} ·{' '}
                      {r.labResultStatus === 'positive'
                        ? `Positive (${r.hpvGenotype || 'HPV'})`
                        : r.labResultStatus === 'negative'
                          ? 'Negative'
                          : r.labResultStatus === 'unsatisfactory'
                            ? 'เก็บใหม่'
                            : 'รอผลตรวจ'}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>

        {/* Live A4 Preview */}
        <div className="flex-1 overflow-auto bg-slate-100 p-5 sm:p-6">
          {canPrint ? (
            <div className="max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm p-6 sm:p-8">
              <LabReportView config={config} clinicSettings={clinicSettings} />
            </div>
          ) : (
            <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              ไม่มีข้อมูลผู้รับบริการสำหรับสร้างรายงานในขณะนี้
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            จัดหน้ากระดาษ A4 แนวตั้ง พร้อมตารางสรุปและรายชื่อสำหรับเก็บเข้าแฟ้มหรือส่งมอบผู้รับบริการ
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              ปิด
            </button>
            <button
              type="button"
              disabled={!canPrint}
              onClick={() => onPrint(config)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>
                {mode === 'individual' ? 'พิมพ์รายงานผลแล็บรายบุคคล' : 'พิมพ์รายงานสรุปผลรายสัปดาห์'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
