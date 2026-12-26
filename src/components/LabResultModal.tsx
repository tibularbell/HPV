import { FlaskConical, PhoneCall, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  FIELD_LIMITS,
  type FollowUpStatus,
  type LabResultStatus,
  type ScreeningRecord,
} from '../types/screening';
import { formatThaiNationalId, getLocalTodayIsoDate } from '../utils/thaiValidation';
import { ThaiDateInput } from './ThaiDateInput';

interface LabResultModalProps {
  isOpen: boolean;
  record: ScreeningRecord | null;
  onClose: () => void;
  onSave: (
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
}

const GENOTYPE_PRESETS = [
  'HPV 16',
  'HPV 18',
  'HPV 16, 18',
  'HPV อื่นๆ (Non-16/18)',
  'HPV 16 + Non-16/18',
  'HPV 18 + Non-16/18',
];

const LAB_NOTE_PRESETS = [
  'ผลปกติ แนะนำคัดกรองซ้ำทุก 5 ปี',
  'ส่งต่อส่องกล้องปากมดลูก (Colposcopy)',
  'นัดตรวจติดตามซ้ำใน 1 ปี (Follow-up)',
  'ติดต่อผู้รับบริการเพื่อนัดเก็บสิ่งส่งตรวจใหม่',
];

export function LabResultModal({ isOpen, record, onClose, onSave }: LabResultModalProps) {
  const [labResultStatus, setLabResultStatus] = useState<LabResultStatus>('pending');
  const [hpvGenotype, setHpvGenotype] = useState('');
  const [labResultDate, setLabResultDate] = useState('');
  const [labResultNote, setLabResultNote] = useState('');
  const [followUpStatus, setFollowUpStatus] = useState<FollowUpStatus>('not_required');
  const [colposcopyDate, setColposcopyDate] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [markSentToLab, setMarkSentToLab] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !record) return;
    setLabResultStatus(record.labResultStatus);
    setHpvGenotype(record.hpvGenotype);
    setLabResultDate(record.labResultDate || getLocalTodayIsoDate());
    setLabResultNote(record.labResultNote);
    setFollowUpStatus(
      record.followUpStatus === 'not_required' &&
        (record.labResultStatus === 'positive' || record.labResultStatus === 'unsatisfactory')
        ? 'pending_contact'
        : record.followUpStatus,
    );
    setColposcopyDate(record.colposcopyDate || '');
    setFollowUpNote(record.followUpNote || '');
    setMarkSentToLab(record.staffStatus !== 'sent_to_lab');
    setErrorMsg('');
  }, [isOpen, record]);

  if (!isOpen || !record) return null;

  function handleSelectStatus(next: LabResultStatus) {
    setErrorMsg('');
    setLabResultStatus(next);
    if (next !== 'pending' && !labResultDate) {
      setLabResultDate(getLocalTodayIsoDate());
    }
    if (next !== 'positive') {
      setHpvGenotype('');
      setColposcopyDate('');
    }
    if (next === 'positive' || next === 'unsatisfactory') {
      setFollowUpStatus((prev) => (prev === 'not_required' ? 'pending_contact' : prev));
    } else {
      setFollowUpStatus('not_required');
    }
  }

  async function handleSubmit() {
    if (labResultStatus === 'positive' && !hpvGenotype.trim()) {
      setErrorMsg('กรุณาระบุสายพันธุ์ HPV ที่ตรวจพบ (เช่น HPV 16, HPV 18 หรือ HPV อื่นๆ)');
      return;
    }
    setIsSaving(true);
    setErrorMsg('');
    try {
      const normalizedFollowUp: FollowUpStatus =
        labResultStatus === 'positive' || labResultStatus === 'unsatisfactory'
          ? followUpStatus === 'not_required'
            ? 'pending_contact'
            : followUpStatus
          : 'not_required';
      await onSave(record!.id, {
        labResultStatus,
        hpvGenotype: labResultStatus === 'positive' ? hpvGenotype.trim() : '',
        labResultDate: labResultStatus === 'pending' ? '' : labResultDate,
        labResultNote: labResultNote.trim(),
        followUpStatus: normalizedFollowUp,
        colposcopyDate: labResultStatus === 'positive' ? colposcopyDate : '',
        followUpNote: followUpNote.trim(),
        markSentToLab: markSentToLab && labResultStatus !== 'pending',
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลตรวจแล็บได้');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-0 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-xl max-h-[92dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                บันทึกผลการตรวจแล็บ HPV DNA Test
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {record.fullName} · HN: {record.hn || '-'} · {formatThaiNationalId(record.nationalId)}
              </p>
            </div>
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

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Result Status */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              ผลการตรวจทางห้องปฏิบัติการ
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'negative',
                    title: 'Negative (ไม่พบเชื้อ)',
                    desc: 'ไม่พบเชื้อ HPV ความเสี่ยงสูง',
                    activeCls: 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600',
                  },
                  {
                    id: 'positive',
                    title: 'Positive (พบเชื้อ HPV)',
                    desc: 'ตรวจพบเชื้อ HPV ความเสี่ยงสูง',
                    activeCls: 'border-rose-600 bg-rose-50 text-rose-950 ring-1 ring-rose-600',
                  },
                  {
                    id: 'unsatisfactory',
                    title: 'สิ่งส่งตรวจไม่เหมาะสม',
                    desc: 'เซลล์ไม่เพียงพอ / ต้องเก็บใหม่',
                    activeCls: 'border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600',
                  },
                  {
                    id: 'pending',
                    title: 'รอผลตรวจแล็บ',
                    desc: 'ยังไม่ทราบผลตรวจ',
                    activeCls: 'border-slate-700 bg-slate-100 text-slate-900 ring-1 ring-slate-700',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectStatus(opt.id)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    labResultStatus === opt.id
                      ? opt.activeCls
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* HPV Genotype selector (when Positive) */}
          {labResultStatus === 'positive' && (
            <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50/40 space-y-2.5">
              <label className="block text-xs font-semibold text-rose-950">
                ระบุสายพันธุ์ HPV ที่ตรวจพบ (Genotype) <span className="text-red-600">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {GENOTYPE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setHpvGenotype(preset);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      hpvGenotype === preset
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
                maxLength={FIELD_LIMITS.hpvGenotype}
                value={hpvGenotype}
                onChange={(e) => {
                  setErrorMsg('');
                  setHpvGenotype(e.target.value);
                }}
                placeholder="เลือกด้านบน หรือระบุสายพันธุ์เพิ่มเติม เช่น HPV 52, 58"
                className="w-full px-3 py-2 text-sm bg-white border border-rose-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
              />
            </div>
          )}

          {/* Lab Result Date */}
          {labResultStatus !== 'pending' && (
            <div className="max-w-sm">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                วันที่รายงานผลแล็บ (วัน เดือน ปี พ.ศ.)
              </label>
              <ThaiDateInput
                value={labResultDate}
                showTodayButton
                onChange={setLabResultDate}
                ariaLabel="วันที่รายงานผลแล็บ"
              />
            </div>
          )}

          {/* Lab Note */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              หมายเหตุผลแล็บ / แนวทางการติดตามดูแล
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LAB_NOTE_PRESETS.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => setLabResultNote(note)}
                  className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                    labResultNote === note
                      ? 'border-teal-600 bg-teal-50 text-teal-800 font-medium'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {note}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.labResultNote}
              value={labResultNote}
              onChange={(e) => setLabResultNote(e.target.value)}
              placeholder="บันทึกคำแนะนำเพิ่มเติม หรือการส่งต่อรักษา..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          {/* Lightweight Follow-up Tracking for Positive / Unsatisfactory */}
          {(labResultStatus === 'positive' || labResultStatus === 'unsatisfactory') && (
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <PhoneCall className="w-3.5 h-3.5 text-teal-700" />
                <span>
                  {labResultStatus === 'positive'
                    ? 'ติดตามการโทรแจ้งผลและวันนัดส่องกล้อง (Colposcopy)'
                    : 'ติดตามการโทรแจ้งนัดเก็บสิ่งส่งตรวจใหม่'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'pending_contact',
                      label: 'รอโทรแจ้ง',
                      activeCls: 'border-amber-600 bg-amber-50 text-amber-900 font-semibold',
                    },
                    {
                      id: 'contacted',
                      label: 'โทรแจ้งเรียบร้อย',
                      activeCls: 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold',
                    },
                    {
                      id: 'unreachable',
                      label: 'ติดต่อไม่ได้',
                      activeCls: 'border-rose-600 bg-rose-50 text-rose-900 font-semibold',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFollowUpStatus(opt.id)}
                    className={`px-3 py-2 text-xs rounded-lg border text-center transition-colors ${
                      followUpStatus === opt.id
                        ? opt.activeCls
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {labResultStatus === 'positive' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วันนัดส่องกล้องปากมดลูก Colposcopy (วัน เดือน ปี พ.ศ.)
                  </label>
                  <ThaiDateInput
                    value={colposcopyDate}
                    showTodayButton
                    onChange={setColposcopyDate}
                    ariaLabel="วันนัดส่องกล้องปากมดลูก"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  บันทึกการติดต่อ / โรงพยาบาลที่ส่งต่อ (สั้นๆ)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.followUpNote}
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="เช่น โทรแจ้งแล้ว นัดส่องกล้อง รพ.จังหวัด หรือ ฝากเบอร์ญาติ"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>
          )}

          {record.staffStatus !== 'sent_to_lab' && labResultStatus !== 'pending' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={markSentToLab}
                onChange={(e) => setMarkSentToLab(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>อัปเดตสถานะดำเนินการเป็น &ldquo;ส่งตรวจห้องปฏิบัติการแล้ว&rdquo; ด้วย</span>
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSubmit}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจแล็บ'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
