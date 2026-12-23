import { CalendarRange, CheckSquare, FileStack, Printer, Square, UserCheck, X } from 'lucide-react';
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
  initialSelectedIds?: string[];
  records: ScreeningRecord[];
  clinicSettings: ClinicSettings;
  printedBy: string;
  onClose: () => void;
  onPrint: (config: LabReportConfig) => void;
}

type BatchPresetFilter = 'custom' | 'completed' | 'negative' | 'positive' | 'all';

export function LabReportModal({
  isOpen,
  initialMode,
  initialRecord,
  initialSelectedIds,
  records,
  clinicSettings,
  printedBy,
  onClose,
  onPrint,
}: LabReportModalProps) {
  const [mode, setMode] = useState<LabReportMode>('individual');
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchPreset, setBatchPreset] = useState<BatchPresetFilter>('all');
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

    if (initialSelectedIds && initialSelectedIds.length > 0) {
      const validSet = new Set(initialSelectedIds);
      setBatchSelectedIds(records.filter((r) => validSet.has(r.id)).map((r) => r.id));
      setBatchPreset('custom');
    } else {
      setBatchSelectedIds(records.map((r) => r.id));
      setBatchPreset('all');
    }

    setSelectedWeekKey('all');
    setIncludeAllPatientsInWeekly(false);
  }, [isOpen, initialMode, initialRecord, initialSelectedIds, records]);

  if (!isOpen) return null;

  const activeRecord =
    records.find((r) => r.id === selectedRecordId) ?? initialRecord ?? records[0] ?? null;

  const selectedBatchSet = new Set(batchSelectedIds);
  const batchRecords = records.filter((r) => selectedBatchSet.has(r.id));

  function applyBatchPreset(preset: BatchPresetFilter) {
    setBatchPreset(preset);
    if (preset === 'all') {
      setBatchSelectedIds(records.map((r) => r.id));
    } else if (preset === 'completed') {
      setBatchSelectedIds(
        records
          .filter((r) => r.labResultStatus === 'negative' || r.labResultStatus === 'positive')
          .map((r) => r.id),
      );
    } else if (preset === 'negative') {
      setBatchSelectedIds(records.filter((r) => r.labResultStatus === 'negative').map((r) => r.id));
    } else if (preset === 'positive') {
      setBatchSelectedIds(records.filter((r) => r.labResultStatus === 'positive').map((r) => r.id));
    }
  }

  function toggleBatchId(id: string) {
    setBatchPreset('custom');
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const config: LabReportConfig = {
    mode,
    record: activeRecord,
    records: mode === 'batch_individual' ? batchRecords : records,
    selectedWeekKey,
    includeAllPatientsInWeekly,
    printedBy,
  };

  const canPrint =
    mode === 'individual'
      ? activeRecord !== null
      : mode === 'batch_individual'
        ? batchRecords.length > 0
        : records.length > 0;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-0 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-5xl max-h-[92dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              พิมพ์ใบรายงานผลการตรวจแล็บ HPV DNA Test (A4 อย่างเป็นทางการ)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เลือกรูปแบบใบรายงานผลสำหรับผู้รับบริการแบบรายบุคคล แบบกลุ่ม (1 หน้าต่อราย) หรือรายงานสรุปผลรายสัปดาห์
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
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-6">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                รูปแบบเอกสารที่ต้องการพิมพ์
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('individual')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'individual'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>รายบุคคล</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('batch_individual')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'batch_individual'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileStack className="w-3.5 h-3.5 shrink-0" />
                  <span>แบบกลุ่ม ({batchRecords.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('weekly')}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'weekly'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                  <span>สรุปรายสัปดาห์</span>
                </button>
              </div>
            </div>

            {mode === 'individual' && (
              <div className="lg:col-span-6">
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

            {mode === 'batch_individual' && (
              <div className="lg:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  เลือกกลุ่มผู้รับบริการอย่างรวดเร็ว (1 หน้า A4 ต่อ 1 ราย)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `ทั้งหมด (${records.length})` },
                      {
                        id: 'completed',
                        label: `ออกผลแล้ว (${records.filter((r) => r.labResultStatus === 'negative' || r.labResultStatus === 'positive').length})`,
                      },
                      {
                        id: 'negative',
                        label: `Negative (${records.filter((r) => r.labResultStatus === 'negative').length})`,
                      },
                      {
                        id: 'positive',
                        label: `Positive (${records.filter((r) => r.labResultStatus === 'positive').length})`,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyBatchPreset(opt.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        batchPreset === opt.id
                          ? 'bg-teal-50 border-teal-600 text-teal-800'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setBatchPreset('custom');
                      setBatchSelectedIds([]);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    ล้างการเลือก
                  </button>
                </div>
              </div>
            )}

            {mode === 'weekly' && (
              <>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    เลือกสัปดาห์ที่ต้องการพิมพ์
                  </label>
                  <select
                    value={selectedWeekKey}
                    onChange={(e) => setSelectedWeekKey(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  >
                    <option value="all">
                      ทุกสัปดาห์ ({weekBuckets.length} สัปดาห์ · {records.length} ราย)
                    </option>
                    {weekBuckets.map((b) => (
                      <option key={b.weekStartIso} value={b.weekStartIso}>
                        {b.label} ({b.total} ราย · Positive {b.positive})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3 flex items-center pb-1.5">
                  {selectedWeekKey === 'all' ? (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeAllPatientsInWeekly}
                        onChange={(e) => setIncludeAllPatientsInWeekly(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span>แสดงทุกราย (ไม่เฉพาะเคสติดตาม)</span>
                    </label>
                  ) : (
                    <span className="text-xs text-slate-500">
                      แสดงครบทุกรายในสัปดาห์ที่เลือก
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {mode === 'batch_individual' && records.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 max-h-28 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {records.map((r) => {
                  const checked = selectedBatchSet.has(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleBatchId(r.id)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-left text-xs transition-colors ${
                        checked
                          ? 'bg-teal-50/70 border-teal-300 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate font-medium flex-1">{r.fullName}</span>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          r.labResultStatus === 'positive'
                            ? 'text-rose-700'
                            : r.labResultStatus === 'negative'
                              ? 'text-emerald-700'
                              : r.labResultStatus === 'unsatisfactory'
                                ? 'text-amber-700'
                                : 'text-slate-400'
                        }`}
                      >
                        {r.labResultStatus === 'positive'
                          ? 'POS'
                          : r.labResultStatus === 'negative'
                            ? 'NEG'
                            : r.labResultStatus === 'unsatisfactory'
                              ? 'เก็บใหม่'
                              : 'รอผล'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Live A4 Preview */}
        <div className="flex-1 overflow-auto bg-slate-100 p-5 sm:p-6">
          {canPrint ? (
            mode === 'batch_individual' ? (
              <div className="max-w-[210mm] mx-auto">
                <LabReportView config={config} clinicSettings={clinicSettings} previewOnly />
              </div>
            ) : (
              <div className="max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm p-6 sm:p-8">
                <LabReportView config={config} clinicSettings={clinicSettings} previewOnly />
              </div>
            )
          ) : (
            <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              {mode === 'batch_individual'
                ? 'กรุณาเลือกผู้รับบริการอย่างน้อย 1 รายสำหรับพิมพ์ใบรายงานผลแบบกลุ่ม'
                : 'ไม่มีข้อมูลผู้รับบริการสำหรับสร้างรายงานในขณะนี้'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {mode === 'batch_individual'
              ? `จะพิมพ์ใบรายงานผลอย่างเป็นทางการทั้งหมด ${batchRecords.length} หน้า (แยกหน้า A4 อัตโนมัติ 1 หน้าต่อผู้รับบริการ 1 ราย)`
              : mode === 'individual'
                ? 'ใบรายงานผลอย่างเป็นทางการขนาด A4 พร้อม QR Code ตรวจสอบผลและช่องลงนามสำหรับส่งมอบผู้รับบริการ'
                : 'จัดหน้ากระดาษ A4 แนวตั้ง พร้อมตารางสรุปและรายชื่อสำหรับเก็บเข้าแฟ้มรายงานคลินิก'}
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
              disabled={!canPrint}
              onClick={() => onPrint(config)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>
                {mode === 'individual'
                  ? 'พิมพ์ใบรายงานผลรายบุคคล'
                  : mode === 'batch_individual'
                    ? `พิมพ์ใบรายงานผลแบบกลุ่ม (${batchRecords.length} ราย)`
                    : 'พิมพ์รายงานสรุปผลรายสัปดาห์'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
