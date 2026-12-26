import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  DatabaseBackup,
  FileSpreadsheet,
  FlaskConical,
  HelpCircle,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ClinicSettings } from '../types/screening';

export type ManualTargetTab = 'form' | 'registry' | 'analytics' | 'settings';
type ChapterId = 'all' | 'setup' | 'workflow' | 'lab' | 'export' | 'security';

interface FacilityManualProps {
  clinicSettings: ClinicSettings;
  currentUser: User | null;
  isAdmin: boolean;
  onNavigateTab: (tab: ManualTargetTab) => void;
  onSignIn: () => void;
  onPrintManual: () => void;
}

interface ChecklistItem {
  id: string;
  title: string;
  detail: string;
}

const ONBOARDING_CHECKLIST: ChecklistItem[] = [
  {
    id: 'google_signin',
    title: '1. เข้าสู่ระบบเจ้าหน้าที่ด้วยบัญชี Google ของหน่วยงาน',
    detail: 'กดปุ่ม "เข้าสู่ระบบเจ้าหน้าที่" มุมขวาบน และคัดลอกรหัส Firebase UID ส่งให้ผู้ดูแลระบบหลัก',
  },
  {
    id: 'grant_staff_role',
    title: '2. ยืนยันสิทธิ์เจ้าหน้าที่คลินิกในระบบ',
    detail: 'ผู้ดูแลระบบเพิ่ม UID และอีเมลในเมนู "ตั้งค่า รพ./QR" เพื่อเปิดสิทธิ์ดูทะเบียนและบันทึกผลแล็บ',
  },
  {
    id: 'configure_clinic',
    title: '3. ตั้งค่าชื่อสถานบริการและลิงก์ QR Code ประจำหน่วย',
    detail: 'ระบุชื่อ รพ./รพ.สต./คลินิก และลิงก์วิดีโอ/คู่มือการเก็บตัวอย่างให้แสดงบนใบฟอร์ม A4 และบัตรนัด',
  },
  {
    id: 'test_label_printer',
    title: '4. ทดสอบพิมพ์สติกเกอร์ติดหลอดสิ่งส่งตรวจ (50×25 / 50×30 มม. หรือ A4)',
    detail: 'ตรวจสอบความคมชัดของบาร์โค้ด Code 128B และ QR Code ก่อนส่งสิ่งส่งตรวจเข้าห้องปฏิบัติการ',
  },
  {
    id: 'test_followup_card',
    title: '5. ทดลองกรอกแบบฟอร์ม V.160923 พิมพ์ใบฟอร์ม A4 และบัตรนัดพกพา',
    detail: 'ตรวจสอบวันนัดหมายอัตโนมัติ (+7 วันคืนชุด Self / +14 วันฟังผลแล็บ) และข้อความแจ้งเตือน SMS',
  },
  {
    id: 'backup_policy',
    title: '6. กำหนดรอบสำรองข้อมูลไฟล์ .json ประจำสัปดาห์',
    detail: 'ดาวน์โหลดไฟล์ .json จากหน้าทะเบียนหรือหน้าตั้งค่าเพื่อจัดเก็บสำรองไว้ในคอมพิวเตอร์หน่วยงาน',
  },
];

const CHECKLIST_STORAGE_KEY = 'hpv_facility_onboarding_checklist_v1';

const CHAPTER_TABS: { id: ChapterId; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด (คู่มือฉบับเต็ม)' },
  { id: 'setup', label: '1. เริ่มต้นใช้งาน' },
  { id: 'workflow', label: '2. หน้างานและสติกเกอร์' },
  { id: 'lab', label: '3. ผลแล็บและติดตาม 14 วัน' },
  { id: 'export', label: '4. ส่งออกและสำรองข้อมูล' },
  { id: 'security', label: '5. สิทธิ์และ PDPA' },
];

const FAQ_ITEMS = [
  {
    q: 'เจ้าหน้าที่จากสถานบริการใหม่เข้าสู่ระบบแล้ว แต่ดูหน้า "ทะเบียนผู้รับบริการ" หรือ "ตั้งค่า รพ./QR" ไม่ได้ ต้องทำอย่างไร?',
    a: 'เมื่อเข้าสู่ระบบครั้งแรก บัญชีใหม่จะยังไม่ได้รับสิทธิ์เจ้าหน้าที่คลินิก ระบบจะแสดงรหัส Firebase UID พร้อมปุ่มคัดลอกในหน้า "ตั้งค่า รพ./QR" ให้ส่ง UID และอีเมลดังกล่าวให้ผู้ดูแลระบบหลักเพิ่มเข้าสู่รายชื่อเจ้าหน้าที่คลินิก จากนั้นกดรีเฟรชหน้าจอ 1 ครั้ง',
  },
  {
    q: 'ใช้งานร่วมกันหลาย รพ.สต. หรือหลายคลินิกในเครือข่าย ควรกรอกชื่อสถานบริการอย่างไร?',
    a: 'ผู้ดูแลระบบสามารถตั้งค่าชื่อหน่วยงานหลักใน "ตั้งค่า รพ./QR" เป็นค่าเริ่มต้นได้ และเจ้าหน้าที่หน้างานสามารถแก้ไขช่อง "ชื่อสถานพยาบาลที่คัดกรอง" ในแบบฟอร์มก่อนบันทึกหรือพิมพ์แต่ละราย หรือแบ่งใช้ตัวกรองค้นหา/ช่วงวันที่ในทะเบียนก่อนส่งออก Excel/JSON แยกตามหน่วยงาน',
  },
  {
    q: 'เครื่องพิมพ์สติกเกอร์ความร้อน 50×25 มม. หรือ 50×30 มม. พิมพ์แล้วล้นขอบหรือตัดหน้าผิด ต้องตั้งค่าอย่างไร?',
    a: 'ในหน้าต่างพิมพ์ของเบราว์เซอร์ ให้เลือกเครื่องพิมพ์สติกเกอร์ เลือกขนาดกระดาษให้ตรงกับที่เลือกในโปรแกรม (50×25 มม. หรือ 50×30 มม.) ตั้งระยะขอบ (Margins) เป็น "ไม่มี (None)" และมาตราส่วน (Scale) เป็น 100% หรือ "พอดีกับหน้ากระดาษ"',
  },
  {
    q: 'ต้องการย้ายข้อมูลทั้งหมดไปใช้งานบนระบบใหม่ของอีกสถานบริการ ทำได้อย่างไร?',
    a: 'ไปที่ "ตั้งค่า รพ./QR" หรือ "ทะเบียนผู้รับบริการ" กดปุ่ม "สำรอง .json" เพื่อดาวน์โหลดข้อมูลผู้รับบริการทั้งหมดพร้อมลายเซ็นและค่าตั้งค่า จากนั้นนำไปอัปโหลดผ่านส่วน "กู้คืนข้อมูลจากไฟล์สำรอง (.json)" ในระบบปลายทาง โดยเลือกโหมด "เพิ่มเฉพาะรายการใหม่" เพื่อป้องกันการเขียนทับข้อมูลเดิม',
  },
];

function matchesQuery(query: string, ...texts: string[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return texts.some((t) => t.toLowerCase().includes(q));
}

export function FacilityManual({
  clinicSettings,
  currentUser,
  isAdmin,
  onNavigateTab,
  onSignIn,
  onPrintManual,
}: FacilityManualProps) {
  const [activeChapter, setActiveChapter] = useState<ChapterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [checkedIds]);

  const completedCount = useMemo(
    () => ONBOARDING_CHECKLIST.filter((item) => Boolean(checkedIds[item.id])).length,
    [checkedIds],
  );

  function toggleChecklist(id: string) {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function resetChecklist() {
    setCheckedIds({});
  }

  const showSetup =
    (activeChapter === 'all' || activeChapter === 'setup') &&
    matchesQuery(
      searchQuery,
      'เริ่มต้นใช้งาน',
      'ตั้งค่าสถานบริการ',
      'UID',
      'สิทธิ์เจ้าหน้าที่',
      'QR Code',
      'คลินิก',
      'รพ.สต.',
      ...ONBOARDING_CHECKLIST.map((c) => `${c.title} ${c.detail}`),
    );

  const showWorkflow =
    (activeChapter === 'all' || activeChapter === 'workflow') &&
    matchesQuery(
      searchQuery,
      'หน้างาน',
      'แบบฟอร์ม V.160923',
      'Self-sampling',
      'เก็บด้วยตนเอง',
      'สติกเกอร์',
      'บาร์โค้ด',
      'Code 128B',
      'หลอดทดลอง',
      'บัตรนัดหมาย',
      'A5',
      'SMS',
    );

  const showLab =
    (activeChapter === 'all' || activeChapter === 'lab') &&
    matchesQuery(
      searchQuery,
      'ผลแล็บ',
      'HPV DNA',
      'Negative',
      'Positive',
      '16',
      '18',
      'Colposcopy',
      'รอผลเกิน 14 วัน',
      'Unsatisfactory',
      'เก็บใหม่',
      'รายงานรายบุคคล',
      'รายงานรายสัปดาห์',
    );

  const showExport =
    (activeChapter === 'all' || activeChapter === 'export') &&
    matchesQuery(
      searchQuery,
      'ส่งออก',
      'Excel',
      'CSV',
      'สปสช.',
      'JSON',
      'สำรองข้อมูล',
      'กู้คืน',
      'สถิติและกราฟ',
      'ช่วงอายุ',
      '30-59',
    );

  const showSecurity =
    (activeChapter === 'all' || activeChapter === 'security') &&
    matchesQuery(
      searchQuery,
      'สิทธิ์',
      'PDPA',
      'ความปลอดภัย',
      'Admin',
      'Staff',
      'ผู้รับบริการ',
      'คำถามที่พบบ่อย',
      ...FAQ_ITEMS.map((f) => `${f.q} ${f.a}`),
    );

  const noSearchMatches =
    !showSetup && !showWorkflow && !showLab && !showExport && !showSecurity;

  return (
    <div className="no-print max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <div className="text-xs font-medium text-teal-700">
              คู่มือปฏิบัติงานและแนวทางขยายผลสู่หน่วยบริการเครือข่าย · แบบฟอร์มมาตรฐาน V.160923
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              คู่มือการใช้งานระบบคัดกรอง HPV DNA สำหรับสถานบริการอื่นๆ
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              แนวทางตั้งแต่การขอสิทธิ์เจ้าหน้าที่ การตั้งค่าชื่อโรงพยาบาลและลิงก์ QR Code ประจำหน่วย
              การพิมพ์สติกเกอร์ติดสิ่งส่งตรวจและบัตรนัดหมาย การติดตามผลแล็บเกิน 14 วัน
              ไปจนถึงการส่งออกข้อมูลรายงาน สปสช. และสำรองข้อมูลข้ามสถานบริการ
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>
                หน่วยบริการปัจจุบัน:{' '}
                <strong className="text-slate-800">
                  {clinicSettings.clinicName || 'ยังไม่ได้ตั้งค่าชื่อหน่วยบริการ'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                สถานะบัญชี:{' '}
                <strong className="text-slate-800">
                  {!currentUser
                    ? 'ยังไม่ได้เข้าสู่ระบบ'
                    : isAdmin
                      ? `เจ้าหน้าที่คลินิก (${currentUser.email})`
                      : `ผู้ใช้งานทั่วไป (${currentUser.email})`}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!currentUser && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>เข้าสู่ระบบเจ้าหน้าที่</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrintManual}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์คู่มือ SOP (A4)</span>
            </button>
          </div>
        </div>

        {/* Search & Chapter Filter Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="relative w-full lg:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาหัวข้อ เช่น สติกเกอร์, 14 วัน, UID, สปสช., JSON..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {CHAPTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveChapter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeChapter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {noSearchMatches && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            ไม่พบหัวข้อคู่มือที่ตรงกับคำค้นหา "{searchQuery}"
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveChapter('all');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            แสดงคู่มือทั้งหมด
          </button>
        </div>
      )}

      {/* Chapter 1: Initial Setup + Interactive Checklist */}
      {showSetup && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  1. การเตรียมความพร้อมและตั้งค่าสำหรับสถานบริการใหม่
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ขั้นตอนการเชื่อมต่อเจ้าหน้าที่จาก รพ.สต. / รพช. / คลินิกเวชกรรม และปรับแต่งข้อมูลประจำหน่วย
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>ไปที่ตั้งค่า รพ./QR</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Step-by-step instructions */}
            <div className="lg:col-span-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                ขั้นตอนเชื่อมต่อเจ้าหน้าที่เข้าสู่ระบบกลาง
              </h3>
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    1
                  </span>
                  <div>
                    <div className="font-medium text-slate-900">
                      ล็อกอินด้วยบัญชี Google ของเจ้าหน้าที่
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      ให้เจ้าหน้าที่ของสถานบริการใหม่กดปุ่ม <strong>เข้าสู่ระบบเจ้าหน้าที่</strong>{' '}
                      ที่มุมขวาบน แล้วเปิดหน้า <strong>ตั้งค่า รพ./QR</strong> ระบบจะแสดงรหัส{' '}
                      <span className="font-mono-tabular">Firebase UID</span> พร้อมปุ่มคัดลอกอัตโนมัติ
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    2
                  </span>
                  <div>
                    <div className="font-medium text-slate-900">
                      ผู้ดูแลระบบเพิ่มสิทธิ์ในรายการเจ้าหน้าที่
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      ผู้ดูแลระบบหลักกรอก UID, อีเมล และชื่อ-ตำแหน่ง (เช่น{' '}
                      <em>พยาบาลวิชาชีพ รพ.สต.บ้านใหม่</em>) ในส่วน{' '}
                      <strong>จัดการสิทธิ์เจ้าหน้าที่ในคลินิก</strong> สิทธิ์จะมีผลทันทีโดยไม่ต้องสร้างรหัสผ่านใหม่
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    3
                  </span>
                  <div>
                    <div className="font-medium text-slate-900">
                      ตั้งชื่อหน่วยงานและลิงก์ QR Code ให้ตรงกับจุดบริการ
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      กำหนดชื่อสถานบริการเริ่มต้น และตรวจสอบ QR Code ทั้ง 2 ชุด (ชุดซ้าย:
                      วิดีโอสาธิตการเก็บตัวอย่างด้วยตนเอง / ชุดขวา: ช่องทางติดต่อรับผลหรือ Line OA ของหน่วยบริการ)
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            {/* Interactive Readiness Checklist */}
            <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-teal-700" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    รายการตรวจสอบก่อนเปิดให้บริการ (Checklist)
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-teal-800 tabular-nums">
                    {completedCount} / {ONBOARDING_CHECKLIST.length} ขั้นตอน
                  </span>
                  {completedCount > 0 && (
                    <button
                      type="button"
                      onClick={resetChecklist}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                      title="ล้างรายการที่ติ๊ก"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
                {ONBOARDING_CHECKLIST.map((item) => {
                  const checked = Boolean(checkedIds[item.id]);
                  return (
                    <label
                      key={item.id}
                      className="flex items-start gap-3 p-3 cursor-pointer hover:bg-slate-50/80 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklist(item.id)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
                      />
                      <div className="space-y-0.5">
                        <div
                          className={`text-xs font-medium ${
                            checked ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 leading-relaxed">
                          {item.detail}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 2: Daily Clinic & Specimen Workflow */}
      {showWorkflow && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  2. ขั้นตอนให้บริการหน้างาน การพิมพ์สติกเกอร์ และบัตรนัดหมาย
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  รองรับทั้งรูปแบบ Self-sampling (เก็บด้วยตนเอง) และเจ้าหน้าที่เป็นผู้เก็บตัวอย่าง
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('form')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>ไปที่แบบฟอร์มคัดกรอง</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-teal-700">ขั้นตอน A · ลงทะเบียนและลงนาม</div>
                <h3 className="text-sm font-bold text-slate-900">แบบฟอร์มคัดกรอง V.160923</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  กรอกเลขบัตรประชาชน 13 หลัก (ตรวจสอบความถูกต้องอัตโนมัติ) วันเกิด อายุ ข้อมูลสูติศาสตร์
                  ประวัติคัดกรองเดิม และให้ผู้รับบริการเซ็นชื่อดิจิทัลบนหน้าจอ
                  เจ้าหน้าที่กรอก HN / Authen Code และปรับชื่อสถานบริการได้ก่อนบันทึก
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-teal-700">ขั้นตอน B · สิ่งส่งตรวจส่งแล็บ</div>
                <h3 className="text-sm font-bold text-slate-900">พิมพ์สติกเกอร์บาร์โค้ด / QR</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  กดปุ่ม <strong>พิมพ์สติกเกอร์ติดหลอด</strong> เพื่อสร้างสติกเกอร์ที่มีบาร์โค้ด
                  Code 128B (รหัส HN / Authen / ID) และ QR Code พร้อมชื่อ-นามสกุลและวันที่เก็บ
                  ช่วยป้องกันสิ่งส่งตรวจสลับรายเมื่อส่งรวมกับห้องปฏิบัติการเครือข่าย
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-teal-700">ขั้นตอน C · แจ้งนัดติดตามผล</div>
                <h3 className="text-sm font-bold text-slate-900">บัตรนัดหมายพกพา และ SMS</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  ระบบคำนวณวันนัดอัตโนมัติ (+7 วันคืนชุด Self-sampling, +14 วันฟังผลแล็บ,
                  +1 ปีกลุ่มเสี่ยงสูง หรือ +5 ปีผลปกติ) สามารถพิมพ์บัตรนัด A5 / ขนาดพกพา
                  และคัดลอกข้อความแจ้งเตือน SMS เพื่อส่งให้ผู้รับบริการได้ทันที
                </p>
              </div>
            </div>

            {/* Print Formats Reference Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4 whitespace-nowrap">เอกสาร / สื่อสิ่งพิมพ์</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">ขนาดกระดาษที่รองรับ</th>
                    <th className="py-2.5 px-4">วัตถุประสงค์การใช้งานร่วมกับสถานบริการอื่น</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      แบบฟอร์มคัดกรอง V.160923
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap">A4 แนวตั้ง</td>
                    <td className="py-2.5 px-4">
                      เก็บเข้าแฟ้มเวชระเบียนของ รพ./รพ.สต. หรือแนบพร้อมใบนำส่งสิ่งส่งตรวจไปโรงพยาบาลแม่ข่าย
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      สติกเกอร์ติดหลอดทดลอง
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap">
                      50×25 มม. / 50×30 มม. / A4
                    </td>
                    <td className="py-2.5 px-4">
                      ติดบนหลอดเก็บสิ่งส่งตรวจ (Vial) พร้อมบาร์โค้ดและ QR Code ให้เครื่องสแกนห้องแล็บอ่านได้ทันที
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      บัตรนัดหมายติดตามผล
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap">
                      พกพา 14.8×10.5 ซม. / A5
                    </td>
                    <td className="py-2.5 px-4">
                      มอบให้ผู้รับบริการนำกลับบ้าน แสดงวันนัดฟังผล กำหนดคัดกรองรอบถัดไป และ QR ติดต่อคลินิก
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 3: Lab Results & >14 Day Overdue Tracking */}
      {showLab && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <FlaskConical className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  3. การลงผลตรวจแล็บ HPV DNA การติดตามเคสเกิน 14 วัน และพิมพ์รายงาน
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  แนวทางบันทึกผลจากห้องปฏิบัติการเครือข่าย การคัดกรองเคสค้างส่ง และพิมพ์รายงานรายบุคคล/รายสัปดาห์
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('registry')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>ไปที่ทะเบียนผู้รับบริการ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4 whitespace-nowrap">สถานะผลแล็บ</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">สายพันธุ์ / เงื่อนไข</th>
                    <th className="py-2.5 px-4">แนวทางปฏิบัติของสถานบริการและการส่งต่อ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-amber-800 whitespace-nowrap">
                      รอผล (Pending) เกิน 14 วัน
                    </td>
                    <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
                      นับจากวันที่เก็บตัวอย่าง &gt; 14 วัน
                    </td>
                    <td className="py-2.5 px-4">
                      ระบบจะขึ้นแถบแจ้งเตือนสีเหลืองอำพันด้านบนและเน้นสีแถวในตารางทะเบียน
                      ให้เจ้าหน้าที่กดตัวกรอง <strong>รอผลเกิน 14 วัน</strong> เพื่อติดตามผลจากห้องแล็บปลายทาง
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700 whitespace-nowrap">
                      Negative (ไม่พบเชื้อ)
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">ไม่พบ High-Risk HPV</td>
                    <td className="py-2.5 px-4">
                      แจ้งผลผู้รับบริการ นัดตรวจคัดกรองซ้ำตามรอบ <strong>5 ปี</strong> (หรือ 1 ปีในกลุ่มเสี่ยงสูง)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-rose-700 whitespace-nowrap">
                      Positive (พบเชื้อ HPV)
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">สายพันธุ์ 16 / 18</td>
                    <td className="py-2.5 px-4">
                      พิมพ์ <strong>ใบรายงานผลแล็บรายบุคคล (A4)</strong> แนบใบส่งตัวเพื่อพบสูตินรีแพทย์ส่องกล้องปากมดลูก (Colposcopy)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-rose-700 whitespace-nowrap">
                      Positive (พบเชื้อ HPV)
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">Non-16/18 หรือ HPV อื่นๆ</td>
                    <td className="py-2.5 px-4">
                      ส่งตรวจเซลล์วิทยา (Liquid-based Cytology) เพิ่มเติม หรือนัดติดตามใกล้ชิดใน{' '}
                      <strong>1 ปี</strong> ตามแนวทางเวชปฏิบัติ
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-amber-700 whitespace-nowrap">
                      สิ่งส่งตรวจไม่เหมาะสม
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">Unsatisfactory Specimen</td>
                    <td className="py-2.5 px-4">
                      ติดต่อผู้รับบริการเพื่อนัดมาเก็บสิ่งส่งตรวจใหม่ พร้อมระบุหมายเหตุไว้ในบันทึกผลแล็บ
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-700 leading-relaxed">
              <strong className="text-slate-900">การพิมพ์รายงานสรุปผลแล็บ (A4):</strong>{' '}
              ในหน้าทะเบียนผู้รับบริการ กดปุ่ม <strong>พิมพ์รายงานผลแล็บ</strong> ด้านบนเพื่อสร้าง{' '}
              <strong>รายงานสรุปรายสัปดาห์</strong> (แยกยอด Negative, Positive, HPV 16/18, Non-16/18 และเคสรอผลเกิน 14 วัน
              สำหรับส่งตรวจรับงานระหว่าง รพ.สต. กับห้องแล็บ) หรือกดไอคอนรายงานท้ายแถวแต่ละรายเพื่อพิมพ์{' '}
              <strong>รายงานผลแล็บรายบุคคล</strong> ให้ผู้รับบริการหรือโรงพยาบาลรับส่งต่อ
            </div>
          </div>
        </section>
      )}

      {/* Chapter 4: Exports, Analytics & JSON Backup */}
      {showExport && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  4. การวิเคราะห์สถิติ ส่งออกรายงาน สปสช. และสำรอง/ถ่ายโอนข้อมูล (.json)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  สำหรับเจ้าหน้าที่งานส่งเสริมสุขภาพ ฝ่ายเวชระเบียน และผู้ประสานงานเครือข่าย
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>ไปที่สถิติและกราฟ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-700">
            <div className="border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="font-bold text-sm text-slate-900">วิเคราะห์กลุ่มเป้าหมาย (Analytics)</div>
              <p className="leading-relaxed">
                ดูสัดส่วนช่วงอายุผู้รับบริการ 6 ช่วงอายุ (เน้นกลุ่มเป้าหมายหลัก 30–59 ปี)
                สัดส่วน Self-sampling เทียบกับเจ้าหน้าที่เก็บ และความคืบหน้า Authen/ส่งแล็บ
                พร้อมปุ่มพิมพ์รายงานสถิติ A4 ประจำเดือนหรือไตรมาส
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="font-bold text-sm text-slate-900">ส่งออก Excel (.xlsx) และ CSV</div>
              <p className="leading-relaxed">
                กรองข้อมูลตามช่วงวันที่รับบริการ สถานะ Authen หรือผลแล็บในหน้าทะเบียน
                แล้วส่งออกเป็นไฟล์ Excel 2 แผ่นงาน (รายชื่อผู้รับบริการ + ตารางสรุป สปสช.)
                เพื่อนำไปบันทึกเบิกจ่ายหรือส่งรายงานระดับอำเภอ/จังหวัดต่อได้ทันที
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                <DatabaseBackup className="w-4 h-4 text-teal-700" />
                <span>สำรองและย้ายข้อมูล (.json)</span>
              </div>
              <p className="leading-relaxed">
                ไฟล์สำรอง <span className="font-mono-tabular">.json</span>{' '}
                เก็บข้อมูลครบทุกฟิลด์รวมถึงลายเซ็นดิจิทัล ผลแล็บ และค่าตั้งค่าคลินิก
                สามารถนำไปกู้คืนเข้าสู่ระบบของสถานบริการอื่นได้โดยเลือกว่าจะข้ามรายการซ้ำหรือเขียนทับ
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 5: Security, Roles, PDPA & FAQ */}
      {showSecurity && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                5. โครงสร้างสิทธิ์ผู้ใช้งาน ความปลอดภัยข้อมูล (PDPA) และคำถามที่พบบ่อย
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                การแบ่งสิทธิ์เข้าถึงข้อมูลส่วนบุคคลและแนวทางปฏิบัติเมื่อใช้งานร่วมกันหลายหน่วยบริการ
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Role Permissions Matrix */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4 whitespace-nowrap">ระดับสิทธิ์ผู้ใช้งาน</th>
                    <th className="py-2.5 px-4">ขอบเขตการเข้าถึงข้อมูล</th>
                    <th className="py-2.5 px-4">การนำไปใช้ในสถานบริการเครือข่าย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      จุดลงทะเบียน / ผู้รับบริการ (ไม่ล็อกอิน)
                    </td>
                    <td className="py-2.5 px-4">
                      กรอกแบบฟอร์มคัดกรองรายใหม่ และพิมพ์ใบฟอร์ม/บัตรนัดของรายที่กำลังกรอกได้เท่านั้น
                      ไม่สามารถค้นหาหรือดูรายชื่อผู้รับบริการอื่นในฐานข้อมูล
                    </td>
                    <td className="py-2.5 px-4">
                      เปิดแท็บเล็ตหรือคีออสก์หน้าห้องตรวจให้ผู้รับบริการลงทะเบียนและเซ็นยินยอมด้วยตนเองได้อย่างปลอดภัยตาม PDPA
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      ผู้ใช้ทั่วไป (ล็อกอิน Google ยังไม่เพิ่มสิทธิ์)
                    </td>
                    <td className="py-2.5 px-4">
                      ดูและแก้ไขเฉพาะรายการที่บัญชีตนเองเป็นผู้บันทึกไว้เท่านั้น
                      ไม่สามารถดูรายการของเจ้าหน้าที่คนอื่น ลบระเบียน หรือตั้งค่าคลินิก
                    </td>
                    <td className="py-2.5 px-4">
                      เหมาะสำหรับเจ้าหน้าที่เก็บตัวอย่างภาคสนามชั่วคราวก่อนผู้ดูแลระบบอนุมัติสิทธิ์เต็ม
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-teal-800 whitespace-nowrap">
                      เจ้าหน้าที่คลินิก (Admin / Staff ที่ได้รับอนุมัติ)
                    </td>
                    <td className="py-2.5 px-4">
                      ดูทะเบียนทั้งหมด บันทึก Authen/HN ลงผลตรวจแล็บ พิมพ์รายงานรายสัปดาห์
                      ส่งออก Excel/CSV/JSON กู้คืนข้อมูล และตั้งค่าคลินิก/เพิ่มสิทธิ์เจ้าหน้าที่
                    </td>
                    <td className="py-2.5 px-4">
                      สำหรับพยาบาลผู้รับผิดชอบงานคัดกรองมะเร็งปากมดลูก เจ้าหน้าที่ห้องแล็บ และผู้ดูแลระบบประจำหน่วยบริการ
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* PDPA Governance Callout (hairline border only, no border-l-4) */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>ข้อแนะนำด้านธรรมาภิบาลข้อมูลและ PDPA สำหรับการใช้งานร่วมกัน</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 leading-relaxed">
                <li>
                  ห้ามใช้บัญชี Google ส่วนตัวร่วมกันหลายเครื่อง ควรเพิ่มสิทธิ์แยกตามอีเมลจริงของเจ้าหน้าที่แต่ละรายเพื่อตรวจสอบย้อนหลังได้
                </li>
                <li>
                  ไฟล์ส่งออก <span className="font-mono-tabular">.xlsx / .csv / .json</span>{' '}
                  มีข้อมูลเลขบัตรประชาชน 13 หลักและเบอร์โทรศัพท์ ควรจัดเก็บในเครื่องที่มีรหัสผ่านและลบออกจากเครื่องสาธารณะหลังส่งรายงานเสร็จ
                </li>
                <li>
                  หากสถานบริการต้องการแยกฐานข้อมูลเป็นเอกเทศเฉพาะโรงพยาบาลตนเอง สามารถคัดลอกระบบไปตั้งค่าฐานข้อมูลของหน่วยงานและใช้ไฟล์{' '}
                  <span className="font-mono-tabular">.json</span> ย้ายข้อมูลตั้งต้นได้ทันที
                </li>
              </ul>
            </div>

            {/* FAQ */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <HelpCircle className="w-4 h-4 text-teal-700" />
                <span>คำถามที่พบบ่อยจากสถานบริการเครือข่าย (FAQ)</span>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {FAQ_ITEMS.map((item) => (
                  <div key={item.q} className="p-4 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-900">{item.q}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function PrintableFacilityManual({ clinicSettings }: { clinicSettings: ClinicSettings }) {
  const clinicName = clinicSettings.clinicName || 'หน่วยบริการคัดกรองมะเร็งปากมดลูก HPV DNA';
  return (
    <div className="print-only-sheet print-a4-form text-black space-y-4">
      <div className="border-b-2 border-black pb-2.5 flex items-start justify-between gap-4">
        <div>
          <div className="text-[12pt] font-bold">{clinicName}</div>
          <h1 className="text-[14pt] font-bold mt-0.5">
            คู่มือการใช้งานระบบคัดกรองมะเร็งปากมดลูก HPV DNA สำหรับสถานบริการเครือข่าย
          </h1>
          <p className="text-[9pt] text-slate-700 mt-0.5">
            Standard Operating Procedure (SOP) · แบบฟอร์มมาตรฐาน V.160923
          </p>
        </div>
        <div className="text-right text-[8pt] font-mono shrink-0">
          <div>ฉบับพิมพ์ A4</div>
          <div>
            {new Date().toLocaleDateString('th-TH', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 print-avoid-break">
        <h2 className="text-[10.5pt] font-bold border-b border-slate-400 pb-0.5">
          1. การเริ่มต้นใช้งานและขอสิทธิ์เจ้าหน้าที่สำหรับสถานบริการใหม่
        </h2>
        <ol className="list-decimal pl-5 text-[9pt] space-y-1 leading-snug">
          <li>
            เจ้าหน้าที่เข้าสู่ระบบด้วยบัญชี Google ผ่านปุ่ม <strong>เข้าสู่ระบบเจ้าหน้าที่</strong>{' '}
            จากนั้นเปิดเมนู <strong>ตั้งค่า รพ./QR</strong> เพื่อคัดลอกรหัส <span className="font-mono">Firebase UID</span>
          </li>
          <li>
            ส่ง UID และอีเมลให้ผู้ดูแลระบบหลักเพิ่มเข้าสู่รายการเจ้าหน้าที่ในคลินิก เพื่อปลดล็อกสิทธิ์ดูทะเบียน บันทึกผลแล็บ และส่งออกรายงาน
          </li>
          <li>
            ตั้งค่าชื่อสถานบริการเริ่มต้นและ URL ของ QR Code ทั้ง 2 ชุด (วิดีโอแนะนำ Self-sampling และช่องทางติดต่อคลินิก)
          </li>
        </ol>
      </div>

      <div className="space-y-1.5 print-avoid-break">
        <h2 className="text-[10.5pt] font-bold border-b border-slate-400 pb-0.5">
          2. ขั้นตอนให้บริการหน้างาน การพิมพ์สติกเกอร์ และบัตรนัดหมาย
        </h2>
        <table className="w-full border-collapse border border-black text-[8.5pt]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black px-2 py-1 text-left">ขั้นตอน / เอกสาร</th>
              <th className="border border-black px-2 py-1 text-left">รูปแบบกระดาษ</th>
              <th className="border border-black px-2 py-1 text-left">วิธีปฏิบัติหน้างาน</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black px-2 py-1 font-bold">แบบฟอร์มคัดกรอง V.160923</td>
              <td className="border border-black px-2 py-1 font-mono">A4 แนวตั้ง</td>
              <td className="border border-black px-2 py-1">
                บันทึกข้อมูลผู้รับบริการ ลายเซ็นดิจิทัล เลข HN / Authen Code และพิมพ์เก็บเข้าแฟ้มหรือส่งต่อ
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2 py-1 font-bold">สติกเกอร์ติดหลอดทดลอง</td>
              <td className="border border-black px-2 py-1 font-mono">50×25 / 50×30 มม. / A4</td>
              <td className="border border-black px-2 py-1">
                พิมพ์บาร์โค้ด Code 128B และ QR Code ติดบนหลอด Vial ป้องกันสิ่งส่งตรวจสลับรายระหว่างส่งห้องแล็บ
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2 py-1 font-bold">บัตรนัดหมาย &amp; SMS</td>
              <td className="border border-black px-2 py-1 font-mono">14.8×10.5 ซม. / A5</td>
              <td className="border border-black px-2 py-1">
                ระบบคำนวณวันนัด (+7 วันคืนชุด Self, +14 วันฟังผล, +1 หรือ +5 ปีคัดกรองซ้ำ) พร้อมข้อความส่ง SMS
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="space-y-1.5 print-avoid-break">
        <h2 className="text-[10.5pt] font-bold border-b border-slate-400 pb-0.5">
          3. การบันทึกผลแล็บ HPV DNA การติดตามเคสเกิน 14 วัน และพิมพ์รายงาน
        </h2>
        <ul className="list-disc pl-5 text-[9pt] space-y-1 leading-snug">
          <li>
            <strong>รอผลเกิน 14 วัน:</strong> ระบบแจ้งเตือนอัตโนมัติในหน้าทะเบียนและเน้นสีรายการที่รอผลนานเกิน 14 วันนับจากวันเก็บตัวอย่าง
          </li>
          <li>
            <strong>ผล Positive (HPV 16 / 18):</strong> พิมพ์ใบรายงานผลแล็บรายบุคคล A4 แนบส่งต่อพบสูตินรีแพทย์เพื่อส่องกล้อง Colposcopy
          </li>
          <li>
            <strong>ผล Positive (Non-16/18) / เก็บใหม่:</strong> ตรวจ LBC เพิ่มเติม นัดติดตาม 1 ปี หรือติดต่อเก็บสิ่งส่งตรวจซ้ำ
          </li>
          <li>
            <strong>รายงานรายสัปดาห์:</strong> กดปุ่มพิมพ์รายงานผลแล็บในหน้าทะเบียนเพื่อสรุปยอดรายสัปดาห์ส่งตรวจรับกับห้องปฏิบัติการ
          </li>
        </ul>
      </div>

      <div className="space-y-1.5 print-avoid-break">
        <h2 className="text-[10.5pt] font-bold border-b border-slate-400 pb-0.5">
          4. การส่งออก สปสช. การสำรองข้อมูล (.json) และข้อกำหนด PDPA
        </h2>
        <ul className="list-disc pl-5 text-[9pt] space-y-1 leading-snug">
          <li>
            ใช้ตัวกรองช่วงวันที่ในหน้าทะเบียนเพื่อส่งออกไฟล์ <strong>Excel (.xlsx)</strong> และ{' '}
            <strong>CSV</strong> สำหรับรายงาน สปสช. และวิเคราะห์สัดส่วนกลุ่มอายุ 30–59 ปีในหน้าสถิติและกราฟ
          </li>
          <li>
            ดาวน์โหลดไฟล์สำรอง <strong>.json</strong> เป็นประจำเพื่อเก็บสำรองข้อมูลครบทุกรายการรวมลายเซ็นหรือนำไปกู้คืนในระบบของอีกหน่วยบริการ
          </li>
          <li>
            <strong>PDPA:</strong> ห้ามใช้บัญชี Google ร่วมกัน และต้องจัดเก็บไฟล์ส่งออกที่มีเลขบัตรประชาชน 13 หลักในอุปกรณ์ที่มีรหัสผ่านเท่านั้น
          </li>
        </ul>
      </div>

      <div className="pt-2 border-t border-slate-400 flex justify-between text-[8pt] text-slate-700">
        <span>ระบบคัดกรองมะเร็งปากมดลูกด้วยวิธี HPV DNA Test · V.160923</span>
        <span>สำหรับเจ้าหน้าที่และสถานบริการเครือข่าย</span>
      </div>
    </div>
  );
}
