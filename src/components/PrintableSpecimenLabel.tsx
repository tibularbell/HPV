import { QRCodeSVG } from 'qrcode.react';
import type { ClinicSettings, ScreeningFormData } from '../types/screening';
import { encodeCode128B, sanitizeForCode128B } from '../utils/barcode128';
import {
  digitsOnly,
  formatThaiDate,
  formatThaiNationalId,
  getLocalTodayIsoDate,
} from '../utils/thaiValidation';

export type SpecimenCodeType = 'qr' | 'barcode' | 'both';
export type SpecimenLabelSize = 'thermal_50x25' | 'thermal_50x30' | 'a4_sheet';
export type SpecimenQrPayloadMode = 'id_only' | 'full_metadata';

export interface SpecimenLabelConfig {
  data: ScreeningFormData;
  specimenId: string;
  codeType: SpecimenCodeType;
  labelSize: SpecimenLabelSize;
  qrPayloadMode: SpecimenQrPayloadMode;
  copies: number;
}

export function buildDefaultSpecimenId(data: ScreeningFormData): string {
  const dateCompact = (data.collectionDate || getLocalTodayIsoDate()).replace(/-/g, '').slice(2);
  const cleanHn = sanitizeForCode128B(data.hn).replace(/\s+/g, '');
  if (data.hn.trim() && cleanHn !== 'HPV-SPECIMEN') {
    return `HPV-${cleanHn}`.slice(0, 24);
  }
  const cidTail = digitsOnly(data.nationalId).slice(-6);
  if (cidTail) {
    return `HPV-${dateCompact}-${cidTail}`;
  }
  return `HPV-${dateCompact}-001`;
}

function Barcode128Svg({
  value,
  heightClass = 'h-6',
}: {
  value: string;
  heightClass?: string;
}) {
  const encoded = encodeCode128B(value);
  return (
    <div className="w-full flex flex-col items-center">
      <svg
        viewBox={`0 0 ${encoded.totalWidth} 34`}
        preserveAspectRatio="none"
        className={`w-full ${heightClass} bg-white`}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={encoded.totalWidth} height={34} fill="#ffffff" />
        {encoded.bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={1} width={bar.width} height={32} fill="#000000" />
        ))}
      </svg>
      <div className="text-[6.5pt] font-mono font-bold tracking-wider leading-none mt-0.5 text-black">
        {encoded.sanitizedText}
      </div>
    </div>
  );
}

function buildQrValue(config: SpecimenLabelConfig): string {
  const specimenCode = sanitizeForCode128B(config.specimenId);
  if (config.qrPayloadMode === 'id_only') {
    return specimenCode;
  }
  const { data } = config;
  const dateIso = data.collectionDate || getLocalTodayIsoDate();
  return [
    `ID:${specimenCode}`,
    `HN:${data.hn || '-'}`,
    `CID:${digitsOnly(data.nationalId) || '-'}`,
    `NAME:${data.fullName || '-'}`,
    `DATE:${dateIso}`,
    `METHOD:${data.collectionMethod === 'self' ? 'SELF' : 'STAFF'}`,
    data.authenCode ? `AUTH:${data.authenCode}` : '',
  ]
    .filter(Boolean)
    .join('|');
}

function SingleSpecimenSticker({
  config,
  clinicSettings,
  isA4Grid,
}: {
  config: SpecimenLabelConfig;
  clinicSettings: ClinicSettings;
  isA4Grid: boolean;
}) {
  const { data, codeType, labelSize } = config;
  const dateStr = formatThaiDate(data.collectionDate || getLocalTodayIsoDate());
  const clinicShort = (data.clinicName || clinicSettings.clinicName || 'HPV DNA Clinic').slice(0, 28);
  const qrValue = buildQrValue(config);
  const isCompact25 = labelSize === 'thermal_50x25';

  const boxSizeClass = isA4Grid
    ? 'w-[56mm] min-h-[30mm] border border-dashed border-slate-500 p-1.5 rounded-sm'
    : isCompact25
      ? 'w-[47.5mm] h-[22.5mm] px-1 py-0.5'
      : 'w-[47.5mm] h-[27.5mm] px-1.5 py-1';

  return (
    <div
      className={`${boxSizeClass} bg-white text-black box-border flex flex-col justify-between overflow-hidden`}
    >
      {/* Top Line: Clinic & Specimen Method */}
      <div className="flex items-center justify-between gap-1 border-b border-black pb-0.5">
        <span className="text-[6pt] font-bold truncate leading-none">{clinicShort}</span>
        <span className="text-[5.5pt] font-mono font-bold uppercase shrink-0 leading-none px-1 py-0.5 border border-black">
          {data.collectionMethod === 'self' ? 'SELF' : 'STAFF'}
        </span>
      </div>

      {/* Middle: Patient Identity + QR/Barcode */}
      {codeType === 'qr' && (
        <div className="flex items-center gap-1.5 flex-1 py-0.5">
          <div className="shrink-0 bg-white p-0.5 border border-slate-300">
            <QRCodeSVG value={qrValue} size={isCompact25 ? 42 : 48} level="M" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5 leading-tight">
            <div className="text-[7.2pt] font-bold truncate">
              {data.fullName || 'ไม่ระบุชื่อผู้รับบริการ'}
            </div>
            <div className="text-[6.2pt] font-mono truncate">
              HN: {data.hn || '-'} {data.age > 0 ? `(${data.age}ปี)` : ''}
            </div>
            <div className="text-[5.8pt] font-mono truncate">
              {data.nationalId ? formatThaiNationalId(data.nationalId) : '-'}
            </div>
            <div className="text-[6pt] font-mono font-bold truncate">
              {sanitizeForCode128B(config.specimenId)}
            </div>
          </div>
        </div>
      )}

      {codeType === 'barcode' && (
        <div className="flex-1 flex flex-col justify-between py-0.5">
          <div className="leading-tight">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[7pt] font-bold truncate">
                {data.fullName || 'ไม่ระบุชื่อผู้รับบริการ'}
              </span>
              <span className="text-[6pt] font-mono shrink-0">HN:{data.hn || '-'}</span>
            </div>
            <div className="flex items-center justify-between text-[5.6pt] font-mono">
              <span>{data.nationalId ? formatThaiNationalId(data.nationalId) : '-'}</span>
              <span>เก็บ: {dateStr}</span>
            </div>
          </div>
          <Barcode128Svg
            value={config.specimenId}
            heightClass={isCompact25 ? 'h-[18px]' : 'h-[24px]'}
          />
        </div>
      )}

      {codeType === 'both' && (
        <div className="flex-1 flex flex-col justify-between py-0.5 gap-0.5">
          <div className="flex items-center gap-1.5">
            <div className="shrink-0 bg-white">
              <QRCodeSVG value={qrValue} size={isCompact25 ? 28 : 34} level="L" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-[6.8pt] font-bold truncate">
                {data.fullName || 'ไม่ระบุชื่อผู้รับบริการ'}
              </div>
              <div className="text-[5.8pt] font-mono truncate">
                HN:{data.hn || '-'} · {data.nationalId ? formatThaiNationalId(data.nationalId) : '-'}
              </div>
            </div>
          </div>
          <Barcode128Svg
            value={config.specimenId}
            heightClass={isCompact25 ? 'h-[14px]' : 'h-[18px]'}
          />
        </div>
      )}

      {/* Bottom Footer */}
      {codeType === 'qr' && (
        <div className="flex items-center justify-between text-[5.5pt] font-mono border-t border-slate-300 pt-0.5 leading-none">
          <span>HPV DNA VIAL</span>
          <span>เก็บ: {dateStr}</span>
        </div>
      )}
    </div>
  );
}

export function SpecimenLabelPreviewStage({
  config,
  clinicSettings,
}: {
  config: SpecimenLabelConfig;
  clinicSettings: ClinicSettings;
}) {
  const count = Math.max(1, Math.min(12, config.copies));
  const items = Array.from({ length: count }, (_, idx) => idx);

  if (config.labelSize === 'a4_sheet') {
    return (
      <div className="mx-auto w-fit bg-white border border-slate-300 shadow-sm p-4">
        <div className="text-[9px] text-slate-500 mb-2 flex items-center justify-between gap-4">
          <span>ตัวอย่างแผ่นสติกเกอร์สำหรับพิมพ์บน A4 (ตัดตามกรอบรอยประ 56 × 30 มม.)</span>
          <span className="font-mono">{count} ดวง</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {items.map((idx) => (
            <SingleSpecimenSticker
              key={idx}
              config={config}
              clinicSettings={clinicSettings}
              isA4Grid
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      {items.map((idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-300 shadow-sm rounded p-1.5"
        >
          <SingleSpecimenSticker
            config={config}
            clinicSettings={clinicSettings}
            isA4Grid={false}
          />
        </div>
      ))}
    </div>
  );
}

export function PrintableSpecimenLabel({
  config,
  clinicSettings,
}: {
  config: SpecimenLabelConfig;
  clinicSettings: ClinicSettings;
}) {
  const count = Math.max(1, Math.min(12, config.copies));
  const items = Array.from({ length: count }, (_, idx) => idx);

  if (config.labelSize === 'a4_sheet') {
    return (
      <div className="print-only-sheet text-black">
        <div className="text-[8.5pt] text-slate-700 mb-2">
          สติกเกอร์ติดสิ่งส่งตรวจหลอดทดลอง HPV DNA Test (ตัดตามรอยประ · จำนวน {count} ดวง)
        </div>
        <div className="grid grid-cols-3 gap-2.5 w-fit">
          {items.map((idx) => (
            <SingleSpecimenSticker
              key={idx}
              config={config}
              clinicSettings={clinicSettings}
              isA4Grid
            />
          ))}
        </div>
      </div>
    );
  }

  const pageClass =
    config.labelSize === 'thermal_50x25' ? 'print-label-50x25' : 'print-label-50x30';

  return (
    <div className={`print-only-sheet text-black ${pageClass}`}>
      {items.map((idx) => (
        <div key={idx} className={idx < items.length - 1 ? 'break-after-page' : undefined}>
          <SingleSpecimenSticker
            config={config}
            clinicSettings={clinicSettings}
            isA4Grid={false}
          />
        </div>
      ))}
    </div>
  );
}
