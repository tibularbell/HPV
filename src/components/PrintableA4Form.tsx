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
      className="h-8 w-32 pointer-events-none"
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
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px] font-bold leading-none shrink-0">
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
    <div className="print-only-sheet text-black w-full max-w-full px-2 py-1">
      {/* Header Title */}
      <div className="text-center pb-1.5 mb-2 border-b-2 border-black">
        <h1 className="text-[15.5pt] font-bold tracking-tight leading-tight">
          แบบฟอร์มคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test
        </h1>
      </div>

      {/* Collection Method */}
      <div className="text-center mb-2">
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[10.5pt]">
          <span className="underline font-semibold">ลักษณะการเก็บตัวอย่าง</span>
          <PrintCheckbox checked={data.collectionMethod === 'staff'} label="เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่" />
          <PrintCheckbox checked={data.collectionMethod === 'self'} label="เก็บสิ่งส่งตรวจด้วยตนเอง" />
        </div>
        <p className="text-[9pt] mt-0.5 font-medium">
          *** HPV Self collection หากไม่สามารถนำส่งตัวอย่างได้ทันทีให้เก็บที่อุณหภูมิ 2–8 °C ได้นาน 7 วัน ***
        </p>
      </div>

      {/* Section Title */}
      <div className="mb-1.5">
        <span className="underline font-bold text-[10.5pt]">ลงทะเบียนผู้รับบริการ</span>
      </div>

      {/* Form Lines */}
      <div className="space-y-1 text-[10pt] leading-snug">
        {/* 1 */}
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
          <span className="shrink-0">1. (สำหรับเจ้าหน้าที่) วันที่เก็บตัวอย่าง</span>
          <span className="border-b border-dotted border-black min-w-[78px] px-1 text-center">
            {formatThaiDate(data.collectionDate) || '\u00A0'}
          </span>
          <span className="shrink-0">Authen Code</span>
          <span className="border-b border-dotted border-black min-w-[96px] px-1 text-center font-mono">
            {data.authenCode || '\u00A0'}
          </span>
          <span className="shrink-0">วันที่ Authen</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[78px] px-1 text-center">
            {formatThaiDate(data.authenDate) || '\u00A0'}
          </span>
        </div>

        {/* 2 */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span className="shrink-0">2. หมายเลขบัตรประชาชน</span>
          <span className="border-b border-dotted border-black min-w-[140px] px-1 font-mono tracking-wide shrink-0">
            {data.nationalId ? formatThaiNationalId(data.nationalId) : '\u00A0'}
          </span>
          <span className="shrink-0">ชื่อ รพ./คลินิก</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[140px] px-1 break-words">
            {clinicDisplay || '\u00A0'}
          </span>
        </div>

        {/* 3 */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span className="shrink-0">3. ชื่อ-นามสกุล</span>
          <span className="border-b border-dotted border-black flex-[2] min-w-[160px] px-1 break-words">
            {data.fullName || '\u00A0'}
          </span>
          <span className="shrink-0">HN.</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[85px] px-1 font-mono">
            {data.hn || '\u00A0'}
          </span>
        </div>

        {/* 3a */}
        <div className="pl-5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span className="shrink-0">a. หากเคยมีประวัติการเปลี่ยน ชื่อ-นามสกุล โปรดระบุ</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[100px] px-1 break-words">
            {data.previousNameHistory || '\u00A0'}
          </span>
        </div>

        {/* 4 */}
        <div className="flex items-baseline gap-x-2 min-w-0">
          <span className="shrink-0">4. เบอร์โทรศัพท์</span>
          <span className="border-b border-dotted border-black flex-1 min-w-0 px-1 font-mono">
            {data.phone || '\u00A0'}
          </span>
        </div>

        {/* 5 */}
        <div className="flex items-baseline gap-x-2 min-w-0">
          <span className="shrink-0">5. ที่อยู่</span>
          <span className="border-b border-dotted border-black flex-1 min-w-0 px-1 break-words">
            {data.address || '\u00A0'}
          </span>
        </div>

        {/* 6 + Right High Risk Callout */}
        <div className="grid grid-cols-12 gap-3 pt-0.5 items-start">
          <div className="col-span-6 min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span>6. ประวัติการตั้งครรภ์ (PaRa) = G-P-A-L</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-black text-[9px] font-bold shrink-0">
                  {data.neverPregnant ? '✓' : ''}
                </span>
                <span>ไม่เคยตั้งครรภ์</span>
              </span>
            </div>
            <div className="pl-4 space-y-0.5">
              <div className="flex items-baseline gap-2">
                <span>a. จำนวนการตั้งครรภ์ (G)</span>
                <span className="border-b border-dotted border-black w-16 text-center">
                  {data.neverPregnant ? '0' : String(data.gravida)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>b. จำนวนการคลอด (P)</span>
                <span className="border-b border-dotted border-black w-16 text-center">
                  {data.neverPregnant ? '0' : String(data.para)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>c. จำนวนครั้งการแท้ง (A)</span>
                <span className="border-b border-dotted border-black w-16 text-center">
                  {data.neverPregnant ? '0' : String(data.abortus)}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>d. จำนวนบุตรที่มีชีวิตอยู่ (L)</span>
                <span className="border-b border-dotted border-black w-16 text-center">
                  {data.neverPregnant ? '0' : String(data.living)}
                </span>
              </div>
            </div>
          </div>

          <div className="col-span-6 min-w-0 border border-black p-2 text-[9pt] leading-snug">
            <div className="flex items-start gap-1.5">
              <span className="inline-flex items-center justify-center w-3.5 h-3.5 border border-black text-[10px] font-bold shrink-0 mt-0.5">
                {data.highRiskAge15To29 ? '✓' : ''}
              </span>
              <div className="min-w-0">
                <span className="font-bold">คนไข้อายุ 15-29 ปี มีความเสี่ยงสูง</span> ได้แก่
                มีเพศสัมพันธ์ตั้งแต่อายุน้อย มีคู่นอนหลายคน ไม่ใช้ถุงยางอนามัย
                <div className="underline text-[8.5pt] mt-0.5">
                  (กรุณาทำเครื่องหมายถูกในกล่องข้อความข้างหน้า)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 7 */}
        <div className="flex items-baseline gap-x-2 min-w-0">
          <span className="shrink-0">7. อายุปัจจุบันของบุตรคนสุดท้าย (Last)</span>
          <span className="border-b border-dotted border-black flex-1 min-w-0 px-1 break-words">
            {data.lastChildAge || '\u00A0'}
          </span>
        </div>

        {/* 8 */}
        <div className="flex items-baseline gap-x-2 min-w-0">
          <span className="shrink-0">8. วันแรกของประจำเดือนรอบสุดท้าย (LMP)</span>
          <span className="border-b border-dotted border-black flex-1 min-w-0 px-1 break-words">
            {data.lmpDate || '\u00A0'}
          </span>
        </div>

        {/* 9 */}
        <div className="flex items-baseline gap-x-2 min-w-0">
          <span className="shrink-0">9. วิธีคุมกำเนิด (Hormonal)</span>
          <span className="border-b border-dotted border-black flex-1 min-w-0 px-1 break-words">
            {data.hormonalContraception || '\u00A0'}
          </span>
        </div>

        {/* 10 */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span className="shrink-0">10. อายุ</span>
          <span className="border-b border-dotted border-black w-14 text-center px-1">
            {data.age > 0 ? data.age : '\u00A0'}
          </span>
          <span className="shrink-0">ปี</span>
          <span className="ml-2 shrink-0">ว/ด/ป เกิด</span>
          <span className="border-b border-dotted border-black flex-1 min-w-[100px] px-1">
            {formatThaiDate(data.birthDate) || '\u00A0'}
          </span>
        </div>

        {/* 11 */}
        <div className="min-w-0">
          <div className="text-[9.5pt]">
            11. ประวัติเคยคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test/PAP smear ในรอบ 5 ปีหรือไม่
            หากเคยตรวจโปรดระบุวิธีและวันที่ตรวจ
          </div>
          <div className="border-b border-dotted border-black mt-0.5 px-1 min-h-[18px] break-words">
            {priorLabel}
          </div>
        </div>
      </div>

      {/* Limitation Box */}
      <div className="border border-black px-2.5 py-1.5 my-2 text-[9pt] leading-snug">
        เนื่องจากวิธีเก็บสิ่งส่งตรวจด้วยตนเองมีข้อจำกัด หากเก็บตัวอย่างมาไม่เหมาะสมอาจต้องเก็บสิ่งส่งตรวจใหม่อีกครั้ง
        เพราะเก็บเซลล์มาไม่เพียงพอในการตรวจวิเคราะห์และอาจทำให้เกิดผลลบลวงได้
      </div>

      {/* Bottom QR Codes + Signatures */}
      <div className="grid grid-cols-12 gap-3 items-end mt-1.5">
        <div className="col-span-6 min-w-0 flex items-start gap-2.5">
          <div className="border border-black p-1.5 text-center w-[104px] shrink-0">
            <div className="text-[6.8pt] font-semibold leading-tight mb-1 min-h-[18px] flex items-center justify-center">
              {clinicSettings.qrVideoTitle}
            </div>
            <div className="flex justify-center">
              <QRCodeSVG
                value={clinicSettings.qrVideoUrl || 'https://www.nci.go.th'}
                size={62}
                level="M"
              />
            </div>
          </div>
          <div className="border border-black p-1.5 text-center w-[104px] shrink-0">
            <div className="text-[6.8pt] font-semibold leading-tight mb-1 min-h-[18px] flex items-center justify-center">
              {clinicSettings.qrGuideTitle}
            </div>
            <div className="flex justify-center">
              <QRCodeSVG
                value={clinicSettings.qrGuideUrl || 'https://www.nhso.go.th'}
                size={62}
                level="M"
              />
            </div>
          </div>
        </div>

        <div className="col-span-6 min-w-0 space-y-2 text-[9.5pt]">
          <div>
            <div className="flex items-end gap-1.5">
              <span className="shrink-0">ลงชื่อ</span>
              <div className="relative flex-1 min-w-0 border-b border-dotted border-black h-8 flex items-end justify-center">
                <SignatureSvg strokesJson={data.patientSignatureStrokes} />
              </div>
              <span className="shrink-0">(ผู้รับบริการ)</span>
            </div>
            {data.patientSignedName && (
              <div className="text-center text-[8pt] text-neutral-700 mt-0.5">
                ({data.patientSignedName})
              </div>
            )}
          </div>

          <div>
            <div className="flex items-end gap-1.5">
              <span className="shrink-0">ลงชื่อ</span>
              <div className="relative flex-1 min-w-0 border-b border-dotted border-black h-8 flex items-end justify-center">
                <SignatureSvg strokesJson={data.staffSignatureStrokes} />
              </div>
              <span className="shrink-0">(เจ้าหน้าที่คัดกรอง)</span>
            </div>
            {data.staffSignedName && (
              <div className="text-center text-[8pt] text-neutral-700 mt-0.5">
                ({data.staffSignedName})
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Form Version Footer */}
      <div className="text-right text-[8pt] mt-1.5 font-mono">V.160923</div>
    </div>
  );
}
