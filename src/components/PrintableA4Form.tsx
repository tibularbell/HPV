import { QRCodeSVG } from 'qrcode.react';
import type { ClinicSettings, ScreeningFormData } from '../types/screening';
import {
  formatThaiDate,
  formatThaiNationalId,
  parseStrokes,
  strokesToSvgPaths,
} from '../utils/thaiValidation';

interface PrintableA4FormProps {
  data: ScreeningFormData;
  clinicSettings: ClinicSettings;
}

function SignatureSvg({ strokesJson }: { strokesJson: string }) {
  const paths = strokesToSvgPaths(parseStrokes(strokesJson));
  if (paths.length === 0) return null;
  return (
    <svg
      viewBox="0 0 360 120"
      className="h-10 w-36 pointer-events-none"
      preserveAspectRatio="xMidYMid meet"
    >
      {paths.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="none"
          stroke="#000000"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function PrintCheckbox({ checked, label }: { checked: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex items-center justify-center w-4 h-4 border border-black text-[11px] font-bold leading-none">
        {checked ? '✓' : ''}
      </span>
      <span>{label}</span>
    </span>
  );
}

export function PrintableA4Form({ data, clinicSettings }: PrintableA4FormProps) {
  const priorLabel =
    data.priorScreeningStatus === 'none'
      ? 'ไม่เคยตรวจในรอบ 5 ปี'
      : data.priorScreeningStatus === 'hpv_dna'
        ? `เคยตรวจด้วยวิธี HPV DNA Test${data.priorScreeningDate ? ` วันที่ ${data.priorScreeningDate}` : ''}${
            data.priorScreeningDetails ? ` (${data.priorScreeningDetails})` : ''
          }`
        : `เคยตรวจด้วยวิธี PAP smear${data.priorScreeningDate ? ` วันที่ ${data.priorScreeningDate}` : ''}${
            data.priorScreeningDetails ? ` (${data.priorScreeningDetails})` : ''
          }`;

  const clinicDisplay = data.clinicName || clinicSettings.clinicName;

  return (
    <div className="print-only-sheet text-black">
      {/* Header Title */}
      <div className="text-center pb-2 mb-2.5 border-b-2 border-black">
        <h1 className="text-[17pt] font-bold tracking-tight">
          แบบฟอร์มคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test
        </h1>
      </div>

      {/* Collection Method */}
      <div className="text-center mb-3">
        <div className="flex items-center justify-center gap-6 text-[11.5pt]">
          <span className="underline font-semibold">ลักษณะการเก็บตัวอย่าง</span>
          <PrintCheckbox checked={data.collectionMethod === 'staff'} label="เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่" />
          <PrintCheckbox checked={data.collectionMethod === 'self'} label="เก็บสิ่งส่งตรวจด้วยตนเอง" />
        </div>
        <p className="text-[9.5pt] mt-1 font-medium">
          *** HPV Self collection หากไม่สามารถนำส่งตัวอย่างได้ทันทีให้เก็บที่อุณหภูมิ 2–8 °C ได้นาน 7 วัน ***
        </p>
      </div>

      {/* Section Title */}
      <div className="mb-2">
        <span className="underline font-bold text-[11.5pt]">ลงทะเบียนผู้รับบริการ</span>
      </div>

      {/* Form Lines */}
      <div className="space-y-1.5 text-[10.5pt]">
        {/* 1 */}
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span>1. (สำหรับเจ้าหน้าที่) วันที่เก็บตัวอย่าง</span>
          <span className="border-b border-dotted border-black min-w-[95px] px-1 text-center">
            {formatThaiDate(data.collectionDate) || '\u00A0'}
          </span>
          <span>Authen Code</span>
          <span className="border-b border-dotted border-black min-w-[115px] px-1 text-center font-mono">
            {data.authenCode || '\u00A0'}
          </span>
          <span>วันที่ Authen</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[90px] px-1 text-center">
            {formatThaiDate(data.authenDate) || '\u00A0'}
          </span>
        </div>

        {/* 2 */}
        <div className="flex items-baseline gap-x-2">
          <span>2. หมายเลขบัตรประชาชน</span>
          <span className="border-b border-dotted border-black min-w-[190px] px-1 font-mono tracking-wide">
            {data.nationalId ? formatThaiNationalId(data.nationalId) : '\u00A0'}
          </span>
          <span>ชื่อ รพ./คลินิก</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {clinicDisplay || '\u00A0'}
          </span>
        </div>

        {/* 3 */}
        <div className="flex items-baseline gap-x-2">
          <span>3. ชื่อ-นามสกุล</span>
          <span className="border-b border-dotted border-black flex-[2] px-1">
            {data.fullName || '\u00A0'}
          </span>
          <span>HN.</span>
          <span className="border-b border-dotted border-black flex-1 px-1 font-mono">
            {data.hn || '\u00A0'}
          </span>
        </div>

        {/* 3a */}
        <div className="pl-6 flex items-baseline gap-x-2">
          <span>a. หากเคยมีประวัติการเปลี่ยน ชื่อ-นามสกุล โปรดระบุ</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {data.previousNameHistory || '\u00A0'}
          </span>
        </div>

        {/* 4 */}
        <div className="flex items-baseline gap-x-2">
          <span>4. เบอร์โทรศัพท์</span>
          <span className="border-b border-dotted border-black flex-1 px-1 font-mono">
            {data.phone || '\u00A0'}
          </span>
        </div>

        {/* 5 */}
        <div className="flex items-baseline gap-x-2">
          <span>5. ที่อยู่</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {data.address || '\u00A0'}
          </span>
        </div>

        {/* 6 + Right High Risk Callout */}
        <div className="grid grid-cols-12 gap-4 pt-1 items-start">
          <div className="col-span-6 space-y-1">
            <div className="flex items-center gap-3">
              <span>6. ประวัติการตั้งครรภ์ (PaRa) = G-P-A-L</span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-black text-[9px] font-bold">
                  {data.neverPregnant ? '✓' : ''}
                </span>
                <span>ไม่เคยตั้งครรภ์</span>
              </span>
            </div>
            <div className="pl-5 space-y-0.5">
              <div className="flex items-baseline gap-2">
                <span>a. จำนวนการตั้งครรภ์ (G)</span>
                <span className="border-b border-dotted border-black w-20 text-center">
                  {data.neverPregnant ? '0' : String(data.gravida)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>b. จำนวนการคลอด (P)</span>
                <span className="border-b border-dotted border-black w-20 text-center">
                  {data.neverPregnant ? '0' : String(data.para)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>c. จำนวนครั้งการแท้ง (A)</span>
                <span className="border-b border-dotted border-black w-20 text-center">
                  {data.neverPregnant ? '0' : String(data.abortus)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>d. จำนวนบุตรที่มีชีวิตอยู่ (L)</span>
                <span className="border-b border-dotted border-black w-20 text-center">
                  {data.neverPregnant ? '0' : String(data.living)}
                </span>
              </div>
            </div>
          </div>

          <div className="col-span-6 border border-black p-2.5 text-[10pt] leading-snug">
            <div className="flex items-start gap-2">
              <span className="inline-flex items-center justify-center w-4 h-4 border border-black text-[11px] font-bold shrink-0 mt-0.5">
                {data.highRiskAge15To29 ? '✓' : ''}
              </span>
              <div>
                <span className="font-bold">คนไข้อายุ 15-29 ปี มีความเสี่ยงสูง</span> ได้แก่
                มีเพศสัมพันธ์ตั้งแต่อายุน้อย มีคู่นอนหลายคน ไม่ใช้ถุงยางอนามัย
                <div className="underline text-[9pt] mt-1">
                  (กรุณาทำเครื่องหมายถูกในกล่องข้อความข้างหน้า)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 7 */}
        <div className="flex items-baseline gap-x-2">
          <span>7. อายุปัจจุบันของบุตรคนสุดท้าย (Last)</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {data.lastChildAge || '\u00A0'}
          </span>
        </div>

        {/* 8 */}
        <div className="flex items-baseline gap-x-2">
          <span>8. วันแรกของประจำเดือนรอบสุดท้าย (LMP)</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {data.lmpDate || '\u00A0'}
          </span>
        </div>

        {/* 9 */}
        <div className="flex items-baseline gap-x-2">
          <span>9. วิธีคุมกำเนิด (Hormonal)</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {data.hormonalContraception || '\u00A0'}
          </span>
        </div>

        {/* 10 */}
        <div className="flex items-baseline gap-x-2">
          <span>10. อายุ</span>
          <span className="border-b border-dotted border-black w-16 text-center px-1">
            {data.age > 0 ? data.age : '\u00A0'}
          </span>
          <span>ปี</span>
          <span className="ml-3">ว/ด/ป เกิด</span>
          <span className="border-b border-dotted border-black flex-1 px-1">
            {formatThaiDate(data.birthDate) || '\u00A0'}
          </span>
        </div>

        {/* 11 */}
        <div>
          <div>
            11. ประวัติเคยคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test/PAP smear ในรอบ 5 ปีหรือไม่
            หากเคยตรวจโปรดระบุวิธีและวันที่ตรวจ
          </div>
          <div className="border-b border-dotted border-black mt-1 px-1 min-h-[20px]">
            {priorLabel}
          </div>
        </div>
      </div>

      {/* Limitation Box */}
      <div className="border border-black px-3 py-2 my-3 text-[9.5pt] leading-snug">
        เนื่องจากวิธีเก็บสิ่งส่งตรวจด้วยตนเองมีข้อจำกัด หากเก็บตัวอย่างมาไม่เหมาะสมอาจต้องเก็บสิ่งส่งตรวจใหม่อีกครั้ง
        เพราะเก็บเซลล์มาไม่เพียงพอในการตรวจวิเคราะห์และอาจทำให้เกิดผลลบลวงได้
      </div>

      {/* Bottom QR Codes + Signatures */}
      <div className="grid grid-cols-12 gap-4 items-end mt-2">
        <div className="col-span-6 flex items-start gap-3">
          <div className="border border-black p-1.5 text-center w-[112px]">
            <div className="text-[7pt] font-semibold leading-tight mb-1 min-h-[20px] flex items-center justify-center">
              {clinicSettings.qrVideoTitle}
            </div>
            <div className="flex justify-center">
              <QRCodeSVG
                value={clinicSettings.qrVideoUrl || 'https://www.nci.go.th'}
                size={68}
                level="M"
              />
            </div>
          </div>
          <div className="border border-black p-1.5 text-center w-[112px]">
            <div className="text-[7pt] font-semibold leading-tight mb-1 min-h-[20px] flex items-center justify-center">
              {clinicSettings.qrGuideTitle}
            </div>
            <div className="flex justify-center">
              <QRCodeSVG
                value={clinicSettings.qrGuideUrl || 'https://www.nhso.go.th'}
                size={68}
                level="M"
              />
            </div>
          </div>
        </div>

        <div className="col-span-6 space-y-3 text-[10pt]">
          <div>
            <div className="flex items-end gap-2">
              <span>ลงชื่อ</span>
              <div className="relative flex-1 border-b border-dotted border-black h-10 flex items-end justify-center">
                <SignatureSvg strokesJson={data.patientSignatureStrokes} />
              </div>
              <span>(ผู้รับบริการ)</span>
            </div>
            {data.patientSignedName && (
              <div className="text-center text-[8.5pt] text-neutral-700 mt-0.5">
                ({data.patientSignedName})
              </div>
            )}
          </div>

          <div>
            <div className="flex items-end gap-2">
              <span>ลงชื่อ</span>
              <div className="relative flex-1 border-b border-dotted border-black h-10 flex items-end justify-center">
                <SignatureSvg strokesJson={data.staffSignatureStrokes} />
              </div>
              <span>(เจ้าหน้าที่คัดกรอง)</span>
            </div>
            {data.staffSignedName && (
              <div className="text-center text-[8.5pt] text-neutral-700 mt-0.5">
                ({data.staffSignedName})
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Form Version Footer */}
      <div className="text-right text-[8.5pt] mt-2 font-mono">V.160923</div>
    </div>
  );
}
