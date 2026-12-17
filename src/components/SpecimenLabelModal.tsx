import { Barcode, Printer, QrCode, RotateCcw, Tags, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ClinicSettings, ScreeningFormData } from '../types/screening';
import {
  buildDefaultSpecimenId,
  SpecimenLabelPreviewStage,
  type SpecimenCodeType,
  type SpecimenLabelConfig,
  type SpecimenLabelSize,
  type SpecimenQrPayloadMode,
} from './PrintableSpecimenLabel';

interface SpecimenLabelModalProps {
  isOpen: boolean;
  data: ScreeningFormData | null;
  clinicSettings: ClinicSettings;
  onClose: () => void;
  onPrint: (config: SpecimenLabelConfig) => void;
}

export function SpecimenLabelModal({
  isOpen,
  data,
  clinicSettings,
  onClose,
  onPrint,
}: SpecimenLabelModalProps) {
  const [specimenId, setSpecimenId] = useState('');
  const [codeType, setCodeType] = useState<SpecimenCodeType>('both');
  const [labelSize, setLabelSize] = useState<SpecimenLabelSize>('thermal_50x30');
  const [qrPayloadMode, setQrPayloadMode] = useState<SpecimenQrPayloadMode>('full_metadata');
  const [copies, setCopies] = useState<number>(2);

  useEffect(() => {
    if (!isOpen || !data) return;
    setSpecimenId(buildDefaultSpecimenId(data));
  }, [isOpen, data]);

  if (!isOpen || !data) return null;

  const config: SpecimenLabelConfig = {
    data,
    specimenId,
    codeType,
    labelSize,
    qrPayloadMode,
    copies,
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              พิมพ์สติกเกอร์บาร์โค้ด / QR Code ติดหลอดสิ่งส่งตรวจ (Specimen Vial)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ผู้รับบริการ: {data.fullName || 'ยังไม่ระบุชื่อ'} · HN: {data.hn || '-'} ·
              เลือกขนาดสติกเกอร์และจำนวนดวงก่อนสั่งพิมพ์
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
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รหัสสิ่งส่งตรวจ / หลอดทดลอง (ASCII สำหรับ Barcode 128)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={32}
                  value={specimenId}
                  onChange={(e) => setSpecimenId(e.target.value)}
                  placeholder="เช่น HPV-67001234"
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setSpecimenId(buildDefaultSpecimenId(data))}
                  className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                  title="สร้างรหัสอัตโนมัติใหม่"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รูปแบบรหัสบนสติกเกอร์
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCodeType('qr')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                    codeType === 'qr'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <QrCode className="w-3 h-3" />
                  <span>QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCodeType('barcode')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                    codeType === 'barcode'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Barcode className="w-3 h-3" />
                  <span>Barcode</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCodeType('both')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                    codeType === 'both'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Tags className="w-3 h-3" />
                  <span>ทั้งคู่</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                จำนวนดวงที่พิมพ์
              </label>
              <div className="grid grid-cols-5 gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                {[1, 2, 3, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCopies(n)}
                    className={`py-1 text-xs font-mono-tabular font-medium rounded transition-colors ${
                      copies === n
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-7">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ขนาดสติกเกอร์ / กระดาษเครื่องพิมพ์
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
                {(
                  [
                    { id: 'thermal_50x25', label: 'หลอด 50×25 มม.' },
                    { id: 'thermal_50x30', label: 'หลอด 50×30 มม.' },
                    { id: 'a4_sheet', label: 'แผ่น A4 ตัดตามรอยประ' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLabelSize(opt.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      labelSize === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {codeType !== 'barcode' && (
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ข้อมูลที่ฝังใน QR Code
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setQrPayloadMode('full_metadata')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors ${
                      qrPayloadMode === 'full_metadata'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    ข้อมูลผู้รับบริการครบชุด
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrPayloadMode('id_only')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors ${
                      qrPayloadMode === 'id_only'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    เฉพาะรหัส Specimen ID
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Preview */}
        <div className="flex-1 overflow-auto bg-slate-100 p-6">
          <SpecimenLabelPreviewStage config={config} clinicSettings={clinicSettings} />
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {labelSize === 'a4_sheet'
              ? 'จัดเรียงสติกเกอร์ขนาด 56 × 30 มม. บนกระดาษ A4 พร้อมรอยประสำหรับตัดติดหลอดทดลองและใบส่งตรวจ'
              : `ตั้งค่าหน้ากระดาษเครื่องพิมพ์สติกเกอร์ความร้อนขนาด ${
                  labelSize === 'thermal_50x25' ? '50 × 25 มม.' : '50 × 30 มม.'
                } จำนวน ${copies} ดวง`}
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
              onClick={() => onPrint(config)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์สติกเกอร์ ({copies} ดวง)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
