import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  LogIn,
  LogOut,
  Settings,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AppointmentCardModal } from './components/AppointmentCardModal';
import { ClinicSettingsPanel, type RestoreSummary } from './components/ClinicSettingsPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FacilityManual, PrintableFacilityManual } from './components/FacilityManual';
import { LabReportModal } from './components/LabReportModal';
import { PrintableA4Form } from './components/PrintableA4Form';
import {
  PrintableAppointmentCard,
  type AppointmentCardConfig,
} from './components/PrintableAppointmentCard';
import {
  PrintableLabReport,
  type LabReportConfig,
  type LabReportMode,
} from './components/PrintableLabReport';
import {
  PrintableSpecimenLabel,
  type SpecimenCodeType,
  type SpecimenLabelConfig,
  type SpecimenLabelSize,
} from './components/PrintableSpecimenLabel';
import { ScreeningForm } from './components/ScreeningForm';
import { SpecimenLabelModal } from './components/SpecimenLabelModal';
import { StaffRegistry } from './components/StaffRegistry';
import { auth, googleProvider } from './lib/firebase';
import {
  addStaffMember,
  checkIsStaffAdmin,
  createScreeningRecord,
  deleteScreeningRecord,
  fetchClinicSettings,
  fetchScreenings,
  fetchStaffMembers,
  removeStaffMember,
  restoreScreeningRecord,
  saveClinicSettings,
  updateScreeningLabResult,
  updateScreeningRecord,
} from './lib/screeningService';
import {
  DEFAULT_CLINIC_SETTINGS,
  type ClinicSettings,
  type LabResultStatus,
  type ScreeningFormData,
  type ScreeningRecord,
  type StaffMember,
} from './types/screening';
import type { ParsedBackupPreview } from './utils/jsonBackup';
import { getLocalTodayIsoDate } from './utils/thaiValidation';

type ActiveTab = 'form' | 'registry' | 'analytics' | 'settings' | 'manual';

function createEmptyFormData(defaultClinicName = ''): ScreeningFormData {
  const todayIso = getLocalTodayIsoDate();
  return {
    collectionMethod: 'staff',
    collectionDate: todayIso,
    authenCode: '',
    authenDate: '',
    clinicName: defaultClinicName,
    hn: '',
    staffStatus: 'pending',
    nationalId: '',
    fullName: '',
    previousNameHistory: '',
    phone: '',
    address: '',
    neverPregnant: false,
    gravida: 0,
    para: 0,
    abortus: 0,
    living: 0,
    highRiskAge15To29: false,
    lastChildAge: '',
    lmpDate: '',
    hormonalContraception: '',
    birthDate: '',
    age: 0,
    priorScreeningStatus: 'none',
    priorScreeningDate: '',
    priorScreeningDetails: '',
    patientSignatureStrokes: '',
    staffSignatureStrokes: '',
    patientSignedName: '',
    staffSignedName: '',
    labResultStatus: 'pending',
    hpvGenotype: '',
    labResultDate: '',
    labResultNote: '',
  };
}

function recordToFormData(rec: ScreeningRecord): ScreeningFormData {
  return {
    collectionMethod: rec.collectionMethod,
    collectionDate: rec.collectionDate,
    authenCode: rec.authenCode,
    authenDate: rec.authenDate,
    clinicName: rec.clinicName,
    hn: rec.hn,
    staffStatus: rec.staffStatus,
    nationalId: rec.nationalId,
    fullName: rec.fullName,
    previousNameHistory: rec.previousNameHistory,
    phone: rec.phone,
    address: rec.address,
    neverPregnant: rec.neverPregnant,
    gravida: rec.gravida,
    para: rec.para,
    abortus: rec.abortus,
    living: rec.living,
    highRiskAge15To29: rec.highRiskAge15To29,
    lastChildAge: rec.lastChildAge,
    lmpDate: rec.lmpDate,
    hormonalContraception: rec.hormonalContraception,
    birthDate: rec.birthDate,
    age: rec.age,
    priorScreeningStatus: rec.priorScreeningStatus,
    priorScreeningDate: rec.priorScreeningDate,
    priorScreeningDetails: rec.priorScreeningDetails,
    patientSignatureStrokes: rec.patientSignatureStrokes,
    staffSignatureStrokes: rec.staffSignatureStrokes,
    patientSignedName: rec.patientSignedName,
    staffSignedName: rec.staffSignedName,
    labResultStatus: rec.labResultStatus,
    hpvGenotype: rec.hpvGenotype,
    labResultDate: rec.labResultDate,
    labResultNote: rec.labResultNote,
  };
}

function AppContent() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('form');
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [formData, setFormData] = useState<ScreeningFormData>(() => createEmptyFormData());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [printData, setPrintData] = useState<ScreeningFormData | null>(null);
  const [appointmentCardTarget, setAppointmentCardTarget] = useState<{
    data: ScreeningFormData;
    intervalYears?: 1 | 5;
  } | null>(null);
  const [printCardConfig, setPrintCardConfig] = useState<AppointmentCardConfig | null>(null);
  const [specimenLabelTarget, setSpecimenLabelTarget] = useState<{
    data: ScreeningFormData | null;
    batchRecords?: ScreeningFormData[];
    initialLabelSize?: SpecimenLabelSize;
    initialCodeType?: SpecimenCodeType;
  } | null>(null);
  const [printSpecimenConfig, setPrintSpecimenConfig] = useState<SpecimenLabelConfig | null>(null);
  const [labReportTarget, setLabReportTarget] = useState<{
    mode: LabReportMode;
    record: ScreeningRecord | null;
    records: ScreeningRecord[];
    selectedIds?: string[];
  } | null>(null);
  const [printLabReportConfig, setPrintLabReportConfig] = useState<LabReportConfig | null>(null);
  const [printManual, setPrintManual] = useState(false);

  const [records, setRecords] = useState<ScreeningRecord[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  // Load public clinic settings on boot
  useEffect(() => {
    let active = true;
    fetchClinicSettings()
      .then((settings) => {
        if (!active) return;
        setClinicSettings(settings);
        setFormData((prev) =>
          prev.clinicName ? prev : { ...prev, clinicName: settings.clinicName },
        );
      })
      .catch(() => {
        // Default settings remain active if document does not exist yet
      });
    return () => {
      active = false;
    };
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const adminFlag = await checkIsStaffAdmin(user);
          setIsAdmin(adminFlag);
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
        setRecords([]);
        setStaffMembers([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshRegistry = useCallback(async () => {
    if (!authReady || !currentUser) return;
    setLoadingRecords(true);
    try {
      const list = await fetchScreenings(currentUser, isAdmin);
      setRecords(list);
      if (isAdmin) {
        const staff = await fetchStaffMembers();
        setStaffMembers(staff);
      }
    } finally {
      setLoadingRecords(false);
    }
  }, [authReady, currentUser, isAdmin]);

  useEffect(() => {
    if (authReady && currentUser) {
      refreshRegistry();
    }
  }, [authReady, currentUser, isAdmin, refreshRegistry]);

  async function handleSignIn() {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('เข้าสู่ระบบเจ้าหน้าที่เรียบร้อยแล้ว');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('popup-closed-by-user')) {
        showToast('ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง');
      }
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast('ออกจากระบบแล้ว');
  }

  useEffect(() => {
    function handleAfterPrint() {
      setPrintCardConfig(null);
      setPrintSpecimenConfig(null);
      setPrintLabReportConfig(null);
      setPrintManual(false);
    }
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  function triggerPrint(dataToPrint: ScreeningFormData) {
    setPrintCardConfig(null);
    setPrintSpecimenConfig(null);
    setPrintLabReportConfig(null);
    setPrintManual(false);
    setPrintData(dataToPrint);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  function triggerPrintAppointmentCard(config: AppointmentCardConfig) {
    setPrintSpecimenConfig(null);
    setPrintLabReportConfig(null);
    setPrintManual(false);
    setPrintCardConfig(config);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  function triggerPrintSpecimenLabel(config: SpecimenLabelConfig) {
    setPrintCardConfig(null);
    setPrintLabReportConfig(null);
    setPrintManual(false);
    setPrintSpecimenConfig(config);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  function triggerPrintLabReport(config: LabReportConfig) {
    setPrintCardConfig(null);
    setPrintSpecimenConfig(null);
    setPrintManual(false);
    setPrintLabReportConfig(config);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  function triggerPrintManual() {
    setPrintCardConfig(null);
    setPrintSpecimenConfig(null);
    setPrintLabReportConfig(null);
    setPrintManual(true);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  async function handleFormSubmit(printAfterSave: boolean) {
    setIsSaving(true);
    try {
      const snapshotToPrint = { ...formData };
      if (editingId) {
        await updateScreeningRecord(editingId, formData, isAdmin);
        showToast('อัปเดตข้อมูลผู้รับบริการเรียบร้อยแล้ว');
      } else {
        await createScreeningRecord(formData, currentUser, isAdmin);
        showToast('บันทึกข้อมูลคัดกรองลงฐานข้อมูลเรียบร้อยแล้ว');
      }

      if (currentUser) {
        await refreshRegistry();
      }

      if (printAfterSave) {
        triggerPrint(snapshotToPrint);
      }

      if (!editingId) {
        setFormData(createEmptyFormData(clinicSettings.clinicName));
      } else {
        setEditingId(null);
        setFormData(createEmptyFormData(clinicSettings.clinicName));
      }
    } finally {
      setIsSaving(false);
    }
  }

  function handleResetForm() {
    setEditingId(null);
    setFormData(createEmptyFormData(clinicSettings.clinicName));
  }

  function handleEditRecord(rec: ScreeningRecord) {
    setEditingId(rec.id);
    setFormData(recordToFormData(rec));
    setActiveTab('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteRecord(id: string) {
    await deleteScreeningRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
    if (editingId === id) {
      handleResetForm();
    }
    showToast('ลบระเบียนข้อมูลเรียบร้อยแล้ว');
  }

  async function handleUpdateLabResult(
    id: string,
    payload: {
      labResultStatus: LabResultStatus;
      hpvGenotype: string;
      labResultDate: string;
      labResultNote: string;
      markSentToLab: boolean;
    },
  ) {
    const saved = await updateScreeningLabResult(id, payload);
    setRecords((prev) =>
      prev.map((rec) =>
        rec.id === id
          ? {
              ...rec,
              ...saved,
              staffStatus: payload.markSentToLab ? 'sent_to_lab' : rec.staffStatus,
              updatedAtMs: Date.now(),
            }
          : rec,
      ),
    );
    showToast('บันทึกผลการตรวจแล็บ HPV DNA เรียบร้อยแล้ว');
  }

  async function handleSaveClinicSettings(next: ClinicSettings) {
    if (!currentUser?.email) return;
    await saveClinicSettings(next, currentUser.email);
    setClinicSettings(next);
    if (!editingId && !formData.clinicName) {
      setFormData((prev) => ({ ...prev, clinicName: next.clinicName }));
    }
    showToast('บันทึกการตั้งค่าคลินิกและ QR Code แล้ว');
  }

  async function handleAddStaff(member: StaffMember) {
    await addStaffMember(member);
    const updated = await fetchStaffMembers();
    setStaffMembers(updated);
    showToast('เพิ่มสิทธิ์เจ้าหน้าที่เรียบร้อยแล้ว');
  }

  async function handleRemoveStaff(uid: string) {
    await removeStaffMember(uid);
    setStaffMembers((prev) => prev.filter((m) => m.uid !== uid));
    showToast('ถอนสิทธิ์เจ้าหน้าที่เรียบร้อยแล้ว');
  }

  async function handleRestoreBackup(
    preview: ParsedBackupPreview,
    options: { overwriteExisting: boolean; restoreSettings: boolean },
    onProgress: (done: number, total: number) => void,
  ): Promise<RestoreSummary> {
    if (!currentUser?.email) {
      throw new Error('กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนกู้คืนข้อมูล');
    }
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const total = preview.validRecords.length;

    for (let i = 0; i < total; i++) {
      const outcome = await restoreScreeningRecord(
        preview.validRecords[i],
        currentUser,
        options.overwriteExisting,
      );
      if (outcome === 'created') created += 1;
      else if (outcome === 'updated') updated += 1;
      else skipped += 1;
      onProgress(i + 1, total);
    }

    let settingsRestored = false;
    if (options.restoreSettings && preview.clinicSettings) {
      await saveClinicSettings(preview.clinicSettings, currentUser.email);
      setClinicSettings(preview.clinicSettings);
      settingsRestored = true;
    }

    await refreshRegistry();
    showToast(`กู้คืนข้อมูลสำเร็จ (เพิ่มใหม่ ${created} · อัปเดต ${updated} · ข้าม ${skipped})`);
    return { created, updated, skipped, settingsRestored };
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar: Compact on mobile, 3-zone contract on desktop */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        {/* Mobile Compact Top App Bar */}
        <div className="md:hidden px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className="text-base font-bold tracking-tight text-slate-900 truncate text-left"
          >
            คัดกรอง HPV DNA
          </button>

          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg active:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออก</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold text-white bg-teal-600 rounded-lg active:bg-teal-700 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>เข้าสู่ระบบ</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop 3-Zone Top Bar */}
        <div className="hidden md:flex max-w-6xl mx-auto px-6 h-16 items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            คัดกรองมะเร็งปากมดลูก HPV DNA
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="flex items-center gap-6 lg:gap-7 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'form'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              แบบฟอร์มคัดกรอง
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('registry')}
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'registry'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              ทะเบียนผู้รับบริการ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'analytics'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              สถิติและกราฟ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              ตั้งค่า รพ./QR
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manual')}
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'manual'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              คู่มือสถานบริการ
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>เข้าสู่ระบบเจ้าหน้าที่</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-6">
        {activeTab === 'form' && (
          <ScreeningForm
            formData={formData}
            onChange={setFormData}
            editingId={editingId}
            clinicSettings={clinicSettings}
            currentUser={currentUser}
            isAdmin={isAdmin}
            isSaving={isSaving}
            onSubmit={handleFormSubmit}
            onReset={handleResetForm}
            onPrintPreview={() => triggerPrint(formData)}
            onPrintAppointmentCard={(intervalYears) =>
              setAppointmentCardTarget({ data: formData, intervalYears })
            }
            onPrintSpecimenLabel={(size) =>
              setSpecimenLabelTarget({
                data: formData,
                initialLabelSize: size ?? 'thermal_50x30',
                initialCodeType: 'both',
              })
            }
            onRequestStaffSignIn={handleSignIn}
          />
        )}

        {activeTab === 'registry' && (
          <StaffRegistry
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicSettings={clinicSettings}
            records={records}
            isLoading={loadingRecords}
            onRefresh={refreshRegistry}
            onEditRecord={handleEditRecord}
            onPrintRecord={(rec) => triggerPrint(recordToFormData(rec))}
            onPrintAppointmentCard={(rec) =>
              setAppointmentCardTarget({ data: recordToFormData(rec) })
            }
            onPrintSpecimenLabel={(rec, size) =>
              setSpecimenLabelTarget({
                data: recordToFormData(rec),
                initialLabelSize: size ?? 'sheet_860x1400',
                initialCodeType: 'both',
              })
            }
            onPrintBatchSpecimenLabels={(scoped) =>
              setSpecimenLabelTarget({
                data: null,
                batchRecords: scoped.map(recordToFormData),
                initialLabelSize: 'sheet_860x1400',
                initialCodeType: 'both',
              })
            }
            onOpenLabReport={(mode, record, scopedRecords, selectedIds) =>
              setLabReportTarget({
                mode,
                record: record ?? null,
                records: scopedRecords,
                selectedIds,
              })
            }
            onUpdateLabResult={handleUpdateLabResult}
            onDeleteRecord={handleDeleteRecord}
            onGoToNewForm={() => {
              handleResetForm();
              setActiveTab('form');
            }}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsDashboard
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicName={clinicSettings.clinicName}
            records={records}
            isLoading={loadingRecords}
            onRefresh={refreshRegistry}
            onGoToNewForm={() => {
              handleResetForm();
              setActiveTab('form');
            }}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'settings' && (
          <ClinicSettingsPanel
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicSettings={clinicSettings}
            records={records}
            staffMembers={staffMembers}
            onSaveSettings={handleSaveClinicSettings}
            onRestoreBackup={handleRestoreBackup}
            onAddStaff={handleAddStaff}
            onRemoveStaff={handleRemoveStaff}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'manual' && (
          <FacilityManual
            clinicSettings={clinicSettings}
            currentUser={currentUser}
            isAdmin={isAdmin}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onSignIn={handleSignIn}
            onPrintManual={triggerPrintManual}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="เมนูหลักมือถือ"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {(
            [
              { id: 'form', label: 'แบบฟอร์ม', icon: FileText },
              { id: 'registry', label: 'ทะเบียน', icon: ClipboardList },
              { id: 'analytics', label: 'สถิติ', icon: BarChart3 },
              { id: 'settings', label: 'ตั้งค่า', icon: Settings },
              { id: 'manual', label: 'คู่มือ', icon: BookOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-teal-700' : 'text-slate-500 active:text-slate-900'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className={`text-[11px] leading-none whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print fixed bottom-20 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 flex items-center gap-2.5 px-4 py-3 bg-slate-900 text-white text-sm rounded-lg shadow-lg border border-slate-800">
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white p-1 -mr-1 shrink-0"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <AppointmentCardModal
        isOpen={appointmentCardTarget !== null}
        data={appointmentCardTarget?.data ?? null}
        preferredIntervalYears={appointmentCardTarget?.intervalYears}
        clinicSettings={clinicSettings}
        onClose={() => setAppointmentCardTarget(null)}
        onPrint={triggerPrintAppointmentCard}
      />

      <SpecimenLabelModal
        isOpen={specimenLabelTarget !== null}
        data={specimenLabelTarget?.data ?? null}
        batchRecords={specimenLabelTarget?.batchRecords}
        initialLabelSize={specimenLabelTarget?.initialLabelSize}
        initialCodeType={specimenLabelTarget?.initialCodeType}
        clinicSettings={clinicSettings}
        onClose={() => setSpecimenLabelTarget(null)}
        onPrint={triggerPrintSpecimenLabel}
      />

      <LabReportModal
        isOpen={labReportTarget !== null}
        initialMode={labReportTarget?.mode ?? 'weekly'}
        initialRecord={labReportTarget?.record ?? null}
        initialSelectedIds={labReportTarget?.selectedIds}
        records={labReportTarget?.records ?? records}
        clinicSettings={clinicSettings}
        printedBy={currentUser?.displayName || currentUser?.email || 'เจ้าหน้าที่คลินิก'}
        onClose={() => setLabReportTarget(null)}
        onPrint={triggerPrintLabReport}
      />

      {/* Print Sheet (Visible only in @media print) */}
      {printLabReportConfig ? (
        <PrintableLabReport config={printLabReportConfig} clinicSettings={clinicSettings} />
      ) : printSpecimenConfig ? (
        <PrintableSpecimenLabel config={printSpecimenConfig} clinicSettings={clinicSettings} />
      ) : printCardConfig ? (
        <PrintableAppointmentCard config={printCardConfig} clinicSettings={clinicSettings} />
      ) : printManual || activeTab === 'manual' ? (
        <PrintableFacilityManual clinicSettings={clinicSettings} />
      ) : (
        activeTab !== 'analytics' && (
          <PrintableA4Form data={printData ?? formData} clinicSettings={clinicSettings} />
        )
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
