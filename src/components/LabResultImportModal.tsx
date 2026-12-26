import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ScreeningRecord } from '../types/screening';
import {
  buildLabImportUpdatePayload,
  downloadLabResultImportTemplate,
  parseLabResultImportFile,
  type LabImportPreviewResult,
  type ParsedLabImportRow,
} from '../utils/labResultImport';
import { formatThaiDate, formatThaiNationalId } from '../utils/thaiValidation';

export interface BatchLabUpdateItem {
  id: string;
  labResultStatus: 'pending' | 'negative' | 'positive' | 'unsatisfactory';
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
  followUpStatus: 'not_required' | 'pending_contact' | 'contacted' | 'unreachable';
  colposcopyDate: string;
  followUpNote: string;
  markSentToLab: boolean;
}

interface LabResultImportModalProps {
  isOpen: boolean;
  records: ScreeningRecord[];
  totalCount: number | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadAll: () => void;
  onApplyBatch: (
    updates: BatchLabUpdateItem[],
    onProgress: (done: number, total: number) => void,
  ) => Promise<{ updated: number }>;
  onClose: () => void;
}

type PreviewFilter = 'all' | 'matched' | 'issues';

function renderResultLabel(row: ParsedLabImportRow) {
  if (row.labResultStatus === 'negative') {
    return (
      <span className="text-xs font-semibold text-emerald-700">Negative (ไม่พบเชื้อ)</span>
    );
  }
  if (row.labResultStatus === 'positive') {
    return (
      <div className="space-y-0.5">
        <span className="text-xs font-semibold text-rose-700">Positive (พบเชื้อ)</span>
        {row.hpvGenotype && (
          <div className="text-[11px] font-mono text-rose-800">{row.hpvGenotype}</div>
        )}
      </div>
    );
  }
  if (row.labResultStatus === 'unsatisfactory') {
    return (
      <span className="text-xs font-semibold text-amber-700">ไม่เหมาะสม (เก็บใหม่)</span>
    );
  }
  if (row.labResultStatus === 'pending') {
    return <span className="text-xs font-medium text-slate-600">รอผลตรวจ</span>;
  }
  return (
    <span className="text-xs font-medium text-rose-600">
      ไม่รู้จัก: {row.rawResult || '(ว่าง)'}
    </span>
  );
}

export function LabResultImportModal({
  isOpen,
  records,
  totalCount,
  hasMore,
  isLoadingMore,
  onLoadAll,
  onApplyBatch,
  onClose,
}: LabResultImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<LabImportPreviewResult | null>(null);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(new Set());
  const [filterMode, setFilterMode] = useState<PreviewFilter>('all');
  const [markSentToLab, setMarkSentToLab] = useState(true);
  const [autoPendingContact, setAutoPendingContact] = useState(true);
  const [parseError, setParseError] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [saveSummary, setSaveSummary] = useState<{ updated: number } | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);

  const visibleRows = useMemo(() => {
    if (!preview) return [];
    if (filterMode === 'matched') {
      return preview.rows.filter((r) => r.matchStatus === 'matched');
    }
    if (filterMode === 'issues') {
      return preview.rows.filter((r) => r.matchStatus !== 'matched');
    }
    return preview.rows;
  }, [preview, filterMode]);

  const selectedRowsCount = useMemo(() => {
    if (!preview) return 0;
    return preview.rows.filter(
      (r) => r.matchStatus === 'matched' && selectedRowNumbers.has(r.rowNumber),
    ).length;
  }, [preview, selectedRowNumbers]);

  if (!isOpen) return null;

  function resetState() {
    setPreview(null);
    setSelectedRowNumbers(new Set());
    setFilterMode('all');
    setParseError('');
    setProgress(null);
    setSaveSummary(null);
    setLastFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleClose() {
    if (saving) return;
    resetState();
    onClose();
  }

  async function processFile(file: File) {
    setParsing(true);
    setParseError('');
    setSaveSummary(null);
    setLastFile(file);
    try {
      const result = await parseLabResultImportFile(file, records);
      setPreview(result);
      const matchedSet = new Set(
        result.rows.filter((r) => r.matchStatus === 'matched').map((r) => r.rowNumber),
      );
      setSelectedRowNumbers(matchedSet);
      setFilterMode('all');
    } catch (err) {
      setPreview(null);
      setParseError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบรูปแบบไฟล์');
    } finally {
      setParsing(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  }

  function toggleRow(rowNumber: number) {
    setSelectedRowNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  }

  function toggleSelectAllMatched() {
    if (!preview) return;
    const allMatched = preview.rows.filter((r) => r.matchStatus === 'matched');
    const allSelected = allMatched.every((r) => selectedRowNumbers.has(r.rowNumber));
    if (allSelected) {
      setSelectedRowNumbers(new Set());
    } else {
      setSelectedRowNumbers(new Set(allMatched.map((r) => r.rowNumber)));
    }
  }

  async function handleSave() {
    if (!preview || selectedRowsCount === 0) return;
    const updates: BatchLabUpdateItem[] = [];
    for (const row of preview.rows) {
      if (row.matchStatus !== 'matched' || !selectedRowNumbers.has(row.rowNumber)) continue;
      const item = buildLabImportUpdatePayload(row, { markSentToLab, autoPendingContact });
      if (item) updates.push(item);
    }
    if (updates.length === 0) return;

    setSaving(true);
    setProgress({ done: 0, total: updates.length });
    try {
      const res = await onApplyBatch(updates, (done, total) => setProgress({ done, total }));
      setSaveSummary(res);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'บันทึกผลแล็บไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                นำเข้าผลแล็บ HPV DNA แบบชุด (Excel / CSV)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                จับคู่ผู้รับบริการด้วยเลขบัตรประชาชน 13 หลัก หรือ HN และแสดงตัวอย่างให้ตรวจสอบก่อนบันทึกจริง
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 disabled:opacity-50"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Warn if registry is only partially loaded */}
          {hasMore && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    ขณะนี้โหลดข้อมูลผู้รับบริการมาแล้ว {records.length}
                    {totalCount !== null ? ` จากทั้งหมด ${totalCount}` : ''} รายการ
                  </div>
                  <div className="text-amber-800 mt-0.5">
                    แนะนำให้โหลดข้อมูลทั้งหมดก่อนเพื่อให้จับคู่เลขบัตรประชาชนและ HN ได้ครบถ้วน
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isLoadingMore || saving}
                onClick={onLoadAll}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMore ? 'animate-spin' : ''}`} />
                <span>{isLoadingMore ? 'กำลังโหลดทั้งหมด...' : 'โหลดข้อมูลทั้งหมด'}</span>
              </button>
            </div>
          )}

          {/* Upload / Template Row */}
          {!saveSummary && (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900">
                  {preview ? `ไฟล์ที่เลือก: ${preview.fileName}` : 'เลือกไฟล์ผลแล็บ (.xlsx, .xls, .csv)'}
                </div>
                <p className="text-xs text-slate-500">
                  {preview
                    ? `แผ่นงาน "${preview.sheetName}" · พบ ${preview.counts.total} แถว · จับคู่ได้ ${preview.counts.matched} ราย`
                    : 'รองรับไฟล์ที่มีคอลัมน์ "เลขบัตรประชาชน" หรือ "HN" และ "ผลตรวจ" (Negative / Positive / Unsatisfactory)'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => downloadLabResultImportTemplate(records)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลดไฟล์ตัวอย่าง</span>
                </button>
                {preview && lastFile && !hasMore && (
                  <button
                    type="button"
                    disabled={parsing || saving}
                    onClick={() => processFile(lastFile)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${parsing ? 'animate-spin' : ''}`} />
                    <span>จับคู่ใหม่</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={parsing || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{preview ? 'เปลี่ยนไฟล์' : 'อัปโหลดไฟล์ Excel/CSV'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {parseError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{parseError}</span>
            </div>
          )}

          {saveSummary && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-emerald-950">
                บันทึกผลแล็บแบบชุดเรียบร้อยแล้ว
              </h3>
              <p className="text-sm text-emerald-800 tabular-nums">
                อัปเดตผลตรวจแล็บให้ผู้รับบริการทั้งหมด {saveSummary.updated} รายสำเร็จ
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={resetState}
                  className="px-4 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100"
                >
                  นำเข้าไฟล์อื่นเพิ่ม
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  เสร็จสิ้นและกลับไปหน้าทะเบียน
                </button>
              </div>
            </div>
          )}

          {/* Preview Summary & Table */}
          {preview && !saveSummary && (
            <div className="space-y-3">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                <div className="border border-slate-200 rounded-lg p-2.5 bg-white">
                  <div className="text-[11px] text-slate-500">ทั้งหมดในไฟล์</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums">
                    {preview.counts.total}
                  </div>
                </div>
                <div className="border border-teal-200 rounded-lg p-2.5 bg-teal-50/50">
                  <div className="text-[11px] text-teal-800">จับคู่สำเร็จ</div>
                  <div className="text-lg font-bold text-teal-800 tabular-nums">
                    {preview.counts.matched}
                  </div>
                </div>
                <div className="border border-rose-200 rounded-lg p-2.5 bg-rose-50/50">
                  <div className="text-[11px] text-rose-800">Positive (พบเชื้อ)</div>
                  <div className="text-lg font-bold text-rose-700 tabular-nums">
                    {preview.counts.positive}
                  </div>
                </div>
                <div className="border border-emerald-200 rounded-lg p-2.5 bg-emerald-50/50">
                  <div className="text-[11px] text-emerald-800">Negative (ไม่พบ)</div>
                  <div className="text-lg font-bold text-emerald-700 tabular-nums">
                    {preview.counts.negative}
                  </div>
                </div>
                <div className="border border-amber-200 rounded-lg p-2.5 bg-amber-50/50 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-amber-800">ไม่พบคู่ / ต้องตรวจแก้</div>
                  <div className="text-lg font-bold text-amber-700 tabular-nums">
                    {preview.counts.notFound +
                      preview.counts.ambiguous +
                      preview.counts.invalid +
                      preview.counts.duplicateInFile}
                  </div>
                </div>
              </div>

              {/* Controls: Filter & Save Options */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 bg-white border border-slate-200 rounded-lg p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `ทั้งหมด (${preview.counts.total})` },
                      { id: 'matched', label: `จับคู่สำเร็จ (${preview.counts.matched})` },
                      {
                        id: 'issues',
                        label: `มีปัญหา (${
                          preview.counts.total - preview.counts.matched
                        })`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterMode(tab.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        filterMode === tab.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  {preview.counts.matched > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAllMatched}
                      className="px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                    >
                      เลือก/ยกเลิกทั้งหมด
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markSentToLab}
                      onChange={(e) => setMarkSentToLab(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>ปรับสถานะเป็น “ส่งตรวจแล้ว”</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPendingContact}
                      onChange={(e) => setAutoPendingContact(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>ตั้งเคส Positive/เก็บใหม่ เป็น “รอโทรแจ้ง”</span>
                  </label>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">เลือก</th>
                        <th className="py-2.5 px-2 w-12 text-center">แถว</th>
                        <th className="py-2.5 px-3">ข้อมูลในไฟล์</th>
                        <th className="py-2.5 px-3">ผู้รับบริการที่จับคู่ได้</th>
                        <th className="py-2.5 px-3">ผลตรวจใหม่</th>
                        <th className="py-2.5 px-3">วันที่ออกผล</th>
                        <th className="py-2.5 px-3">สถานะจับคู่</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleRows.map((row) => {
                        const isMatched = row.matchStatus === 'matched';
                        const isChecked = isMatched && selectedRowNumbers.has(row.rowNumber);
                        return (
                          <tr
                            key={row.rowNumber}
                            className={
                              isMatched
                                ? isChecked
                                  ? 'bg-teal-50/25'
                                  : 'bg-white'
                                : 'bg-amber-50/35'
                            }
                          >
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                disabled={!isMatched || saving}
                                checked={isChecked}
                                onChange={() => toggleRow(row.rowNumber)}
                                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 disabled:opacity-30"
                                aria-label={`เลือกแถวที่ ${row.rowNumber}`}
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-slate-500 tabular-nums">
                              {row.rowNumber}
                            </td>
                            <td className="py-2.5 px-3 space-y-0.5">
                              <div className="font-mono text-slate-800">
                                {row.cleanNationalId.length === 13
                                  ? formatThaiNationalId(row.cleanNationalId)
                                  : row.rawNationalId || '-'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                HN: {row.rawHn || '-'}
                                {row.rawFullName ? ` · ${row.rawFullName}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {row.matchedRecord ? (
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-slate-900">
                                    {row.matchedRecord.fullName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-mono">
                                    HN: {row.matchedRecord.hn || '-'} · เก็บ{' '}
                                    {formatThaiDate(row.matchedRecord.collectionDate) || '-'}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {renderResultLabel(row)}
                              {row.labResultNote && (
                                <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                                  {row.labResultNote}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                              {row.labResultDate ? formatThaiDate(row.labResultDate) : '-'}
                              {row.colposcopyDate && (
                                <div className="text-[11px] text-rose-700">
                                  ส่องกล้อง: {formatThaiDate(row.colposcopyDate)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {isMatched ? (
                                <span className="text-xs font-medium text-teal-700">
                                  {row.message}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-amber-800">
                                  {row.message}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {visibleRows.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                            ไม่มีรายการในตัวกรองนี้
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Save Progress */}
          {saving && progress && (
            <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-teal-900 tabular-nums">
                <span>กำลังบันทึกผลแล็บลงฐานข้อมูล...</span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-teal-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all duration-200"
                  style={{
                    width: `${Math.min(100, Math.round((progress.done / progress.total) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!saveSummary && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
            <div className="text-xs text-slate-600 tabular-nums">
              {preview
                ? `เลือกบันทึก ${selectedRowsCount} จาก ${preview.counts.matched} รายการที่จับคู่ได้`
                : 'ยังไม่ได้เลือกไฟล์'}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving || selectedRowsCount === 0}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? 'กำลังบันทึก...'
                    : `ยืนยันบันทึกผลแล็บ (${selectedRowsCount} ราย)`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
