import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  LogIn,
  LogOut,
  Settings,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AppointmentCardModal } from './components/AppointmentCardModal';
import { ClinicSettingsPanel, type RestoreSummary } from './components/ClinicSettingsPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FacilityManual, PrintableFacilityManual } from './components/FacilityManual';
import { LabReportModal } from './components/LabReportModal';
import type { BatchLabUpdateItem } from './components/LabResultImportModal';
import { NotificationCenterDrawer } from './components/NotificationCenterDrawer';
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
import {
  SubmissionConfirmationModal,
  type SubmissionConfirmationData,
} from './components/SubmissionConfirmationModal';
import { auth, googleProvider } from './lib/firebase';
import {
  addStaffMember,
  batchUpdateScreeningLabResults,
  checkIsStaffAdmin,
  createScreeningRecord,
  deleteNotification,
  deleteScreeningRecord,
  fetchClinicSettings,
  fetchNotificationSettings,
  fetchScreeningById,
  fetchScreeningsPage,
  fetchStaffMembers,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  removeStaffMember,
  restoreScreeningRecord,
  saveClinicSettings,
  saveNotificationSettings,
  SCREENINGS_PAGE_SIZE,
  subscribeTeamNotifications,
  updateScreeningLabResult,
  updateScreeningRecord,
  type ScreeningsPageCursor,
} from './lib/screeningService';
import {
  DEFAULT_CLINIC_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  type ClinicSettings,
  type FollowUpStatus,
  type LabResultStatus,
  type NotificationSettings,
  type ScreeningFormData,
  type ScreeningRecord,
  type StaffMember,
  type TeamNotification,
} from './types/screening';
import type { ParsedBackupPreview } from './utils/jsonBackup';
import {
  formatSubmissionRefCode,
  loadDeviceAlertPrefs,
  playNotificationChime,
  requestBrowserNotificationPermission,
  saveDeviceAlertPrefs,
  showBrowserNotification,
  type DeviceAlertPreferences,
} from './utils/teamAlertHelpers';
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
    followUpStatus: 'not_required',
    colposcopyDate: '',
    followUpNote: '',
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
    followUpStatus: rec.followUpStatus,
    colposcopyDate: rec.colposcopyDate,
    followUpNote: rec.followUpNote,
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
  const [recordsCursor, setRecordsCursor] = useState<ScreeningsPageCursor>(null);
  const [hasMoreRecords, setHasMoreRecords] = useState(false);
  const [totalRecordsCount, setTotalRecordsCount] = useState<number | null>(null);
  const [loadingMoreRecords, setLoadingMoreRecords] = useState(false);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<TeamNotification[]>([]);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS,
  );
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [devicePrefs, setDevicePrefs] = useState<DeviceAlertPreferences>(() =>
    loadDeviceAlertPrefs(),
  );
  const [liveAlert, setLiveAlert] = useState<TeamNotification | null>(null);
  const [confirmationData, setConfirmationData] = useState<SubmissionConfirmationData | null>(null);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const notificationSettingsRef = useRef(notificationSettings);
  const devicePrefsRef = useRef(devicePrefs);

  useEffect(() => {
    notificationSettingsRef.current = notificationSettings;
  }, [notificationSettings]);

  useEffect(() => {
    devicePrefsRef.current = devicePrefs;
  }, [devicePrefs]);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function showLiveAlertBanner(notif: TeamNotification) {
    setLiveAlert(notif);
    setTimeout(() => {
      setLiveAlert((prev) => (prev?.id === notif.id ? null : prev));
    }, 9000);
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
        setRecordsCursor(null);
        setHasMoreRecords(false);
        setTotalRecordsCount(null);
        setStaffMembers([]);
        setNotifications([]);
        setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
        setNotificationDrawerOpen(false);
        setLiveAlert(null);
        setActiveTab('form');
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshRegistry = useCallback(async () => {
    if (!authReady || !currentUser) return;
    setLoadingRecords(true);
    try {
      const page = await fetchScreeningsPage({
        currentUser,
        isAdmin,
        pageSize: SCREENINGS_PAGE_SIZE,
        includeTotalCount: true,
      });
      setRecords(page.records);
      setRecordsCursor(page.lastDoc);
      setHasMoreRecords(page.hasMore);
      setTotalRecordsCount(page.totalCount);
      if (isAdmin) {
        const [staff, notifSettings] = await Promise.all([
          fetchStaffMembers(),
          fetchNotificationSettings().catch(() => DEFAULT_NOTIFICATION_SETTINGS),
        ]);
        setStaffMembers(staff);
        setNotificationSettings(notifSettings);
      }
    } finally {
      setLoadingRecords(false);
    }
  }, [authReady, currentUser, isAdmin]);

  const handleLoadMoreRecords = useCallback(async () => {
    if (!authReady || !currentUser || !isAdmin || !recordsCursor || loadingMoreRecords) return;
    setLoadingMoreRecords(true);
    try {
      const page = await fetchScreeningsPage({
        currentUser,
        isAdmin,
        pageSize: SCREENINGS_PAGE_SIZE,
        cursorDoc: recordsCursor,
        includeTotalCount: false,
      });
      setRecords((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const merged = [...prev, ...page.records.filter((r) => !existingIds.has(r.id))];
        return merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
      });
      setRecordsCursor(page.lastDoc);
      setHasMoreRecords(page.hasMore);
    } finally {
      setLoadingMoreRecords(false);
    }
  }, [authReady, currentUser, isAdmin, recordsCursor, loadingMoreRecords]);

  const handleLoadAllRecords = useCallback(async () => {
    if (!authReady || !currentUser || !isAdmin || loadingMoreRecords) return;
    setLoadingMoreRecords(true);
    try {
      let cursor = recordsCursor;
      let more = hasMoreRecords;
      const accumulated: ScreeningRecord[] = [];
      let safetyBatches = 0;
      const MAX_EXTRA_BATCHES = 10; // up to +1,000 records per explicit action
      while (more && cursor && safetyBatches < MAX_EXTRA_BATCHES) {
        const page = await fetchScreeningsPage({
          currentUser,
          isAdmin,
          pageSize: SCREENINGS_PAGE_SIZE,
          cursorDoc: cursor,
          includeTotalCount: false,
        });
        accumulated.push(...page.records);
        cursor = page.lastDoc;
        more = page.hasMore;
        safetyBatches += 1;
      }
      if (accumulated.length > 0) {
        setRecords((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const merged = [...prev, ...accumulated.filter((r) => !existingIds.has(r.id))];
          return merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }
      setRecordsCursor(cursor);
      setHasMoreRecords(more);
    } finally {
      setLoadingMoreRecords(false);
    }
  }, [authReady, currentUser, isAdmin, recordsCursor, hasMoreRecords, loadingMoreRecords]);

  const refreshRegistryRef = useRef(refreshRegistry);
  useEffect(() => {
    refreshRegistryRef.current = refreshRegistry;
  }, [refreshRegistry]);

  useEffect(() => {
    if (authReady && currentUser) {
      refreshRegistry();
    }
  }, [authReady, currentUser, isAdmin, refreshRegistry]);

  // Real-time Team Notifications listener (admin/staff only)
  const currentUid = currentUser?.uid;
  useEffect(() => {
    if (!authReady || !currentUid || !isAdmin) return;
    const unsubscribe = subscribeTeamNotifications(
      (items, addedLiveItems) => {
        setNotifications(items);
        if (addedLiveItems.length > 0) {
          const settings = notificationSettingsRef.current;
          const prefs = devicePrefsRef.current;
          const eligible = addedLiveItems.filter((item) => {
            if (item.source === 'public_form') return settings.notifyOnPublicSubmit;
            return settings.notifyOnStaffEntry;
          });
          if (eligible.length > 0) {
            const newest = eligible[0];
            showLiveAlertBanner(newest);
            if (prefs.soundEnabled) {
              playNotificationChime();
            }
            if (prefs.browserNotifyEnabled) {
              showBrowserNotification(
                newest.source === 'public_form'
                  ? 'มีผู้ส่งแบบฟอร์ม HPV DNA ใหม่'
                  : 'เจ้าหน้าที่บันทึกเคส HPV DNA ใหม่',
                `${newest.customerName} (${formatSubmissionRefCode(newest.screeningId)})`,
                newest.id,
                () => setNotificationDrawerOpen(true),
              );
            }
            // Refresh registry list so newly submitted records appear immediately
            refreshRegistryRef.current();
          }
        }
      },
      () => {
        // Error already logged cleanly by handleFirestoreError
      },
    );
    return unsubscribe;
  }, [authReady, currentUid, isAdmin]);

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
        if (currentUser) {
          await refreshRegistry();
        }
        if (printAfterSave) {
          triggerPrint(snapshotToPrint);
        }
        setEditingId(null);
        setFormData(createEmptyFormData(clinicSettings.clinicName));
      } else {
        const { id, notificationId } = await createScreeningRecord(formData, currentUser, isAdmin);
        setConfirmationData({
          screeningId: id,
          notificationId,
          submittedAtMs: Date.now(),
          formData: snapshotToPrint,
          isStaffEntry: Boolean(currentUser && isAdmin),
        });
        showToast('บันทึกข้อมูลลงฐานข้อมูลและแจ้งเตือนทีมงานแล้ว');
        if (currentUser) {
          await refreshRegistry();
        }
        if (printAfterSave) {
          triggerPrint(snapshotToPrint);
        }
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
      followUpStatus: FollowUpStatus;
      colposcopyDate: string;
      followUpNote: string;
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
    showToast('บันทึกผลการตรวจแล็บ HPV DNA และการติดตามเรียบร้อยแล้ว');
  }

  async function handleBatchUpdateLabResults(
    updates: BatchLabUpdateItem[],
    onProgress: (done: number, total: number) => void,
  ): Promise<{ updated: number }> {
    const savedList = await batchUpdateScreeningLabResults(updates, onProgress);
    const savedMap = new Map(savedList.map((entry) => [entry.id, entry]));
    const nowMs = Date.now();
    setRecords((prev) =>
      prev.map((rec) => {
        const hit = savedMap.get(rec.id);
        if (!hit) return rec;
        return {
          ...rec,
          labResultStatus: hit.labResultStatus,
          hpvGenotype: hit.hpvGenotype,
          labResultDate: hit.labResultDate,
          labResultNote: hit.labResultNote,
          followUpStatus: hit.followUpStatus,
          colposcopyDate: hit.colposcopyDate,
          followUpNote: hit.followUpNote,
          staffStatus: hit.markSentToLab ? 'sent_to_lab' : rec.staffStatus,
          updatedAtMs: nowMs,
        };
      }),
    );
    showToast(`นำเข้าและบันทึกผลแล็บสำเร็จ ${savedList.length} รายการ`);
    return { updated: savedList.length };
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

  async function handleSaveNotificationSettings(next: NotificationSettings) {
    if (!currentUser?.email) return;
    await saveNotificationSettings(next, currentUser.email);
    setNotificationSettings(next);
    showToast('บันทึกการตั้งค่าการแจ้งเตือนทีมงานแล้ว');
  }

  function handleToggleSound() {
    setDevicePrefs((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveDeviceAlertPrefs(next);
      return next;
    });
  }

  async function handleToggleBrowserNotify() {
    if (devicePrefs.browserNotifyEnabled) {
      const next = { ...devicePrefs, browserNotifyEnabled: false };
      saveDeviceAlertPrefs(next);
      setDevicePrefs(next);
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      const next = { ...devicePrefs, browserNotifyEnabled: true };
      saveDeviceAlertPrefs(next);
      setDevicePrefs(next);
      showToast('เปิดใช้งานการแจ้งเตือนบนหน้าจออุปกรณ์นี้แล้ว');
    } else if (perm === 'denied') {
      showToast('เบราว์เซอร์ถูกปิดสิทธิ์การแจ้งเตือน กรุณาอนุญาตในการตั้งค่าเว็บไซต์');
    }
  }

  async function handleOpenNotificationRecord(notif: TeamNotification) {
    try {
      if (!notif.isRead && currentUser?.email) {
        await markNotificationAsRead(notif.id, currentUser.email);
      }
      const existing = records.find((r) => r.id === notif.screeningId);
      const target = existing ?? (await fetchScreeningById(notif.screeningId));
      if (!target) {
        showToast('ไม่พบระเบียนผู้รับบริการนี้อาจถูกลบไปแล้ว');
        return;
      }
      setNotificationDrawerOpen(false);
      setLiveAlert(null);
      handleEditRecord(target);
    } catch {
      showToast('ไม่สามารถเปิดดูข้อมูลรายการนี้ได้');
    }
  }

  async function handleMarkNotificationRead(notificationId: string) {
    if (!currentUser?.email) return;
    await markNotificationAsRead(notificationId, currentUser.email);
  }

  async function handleMarkAllNotificationsRead() {
    if (!currentUser?.email) return;
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await markAllNotificationsAsRead(unreadIds, currentUser.email);
    showToast(`ทำเครื่องหมายว่าอ่านแล้ว ${unreadIds.length} รายการ`);
  }

  async function handleDeleteNotification(notificationId: string) {
    await deleteNotification(notificationId);
    showToast('ลบรายการแจ้งเตือนแล้ว');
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
    <div className="min-h-screen bg-slate-50 flex flex-col print:min-h-0 print:bg-white print:block">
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

          <div className="flex items-center gap-2 shrink-0">
            {currentUser && isAdmin && (
              <button
                type="button"
                onClick={() => setNotificationDrawerOpen(true)}
                className="relative inline-flex items-center justify-center w-10 h-10 text-slate-700 bg-white border border-slate-200 rounded-lg active:bg-slate-100 transition-colors"
                aria-label={`เปิดการแจ้งเตือนทีมงาน${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} ยังไม่อ่าน)` : ''}`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-bold text-white bg-rose-600 rounded-full tabular-nums">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>
            )}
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

          {/* Zone 2: Clean Single-Line Nav Links (Hidden for unauthenticated public visitors) */}
          {currentUser && (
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
          )}

          {/* Zone 3: Notification Bell + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {currentUser && isAdmin && (
              <button
                type="button"
                onClick={() => setNotificationDrawerOpen(true)}
                className="relative inline-flex items-center justify-center w-9 h-9 text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                title="การแจ้งเตือนทีมงาน"
                aria-label={`เปิดการแจ้งเตือนทีมงาน${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} ยังไม่อ่าน)` : ''}`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 flex items-center justify-center text-[10px] font-bold text-white bg-rose-600 rounded-full tabular-nums">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>
            )}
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
      <main
        className={`flex-1 ${currentUser ? 'pb-24 md:pb-6' : 'pb-6'} print:p-0 print:pb-0 print:flex-none`}
      >
        {(!currentUser || activeTab === 'form') && (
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
            onOpenExistingRecord={handleEditRecord}
          />
        )}

        {currentUser && activeTab === 'registry' && (
          <StaffRegistry
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicSettings={clinicSettings}
            records={records}
            totalCount={totalRecordsCount}
            hasMore={hasMoreRecords}
            isLoading={loadingRecords}
            isLoadingMore={loadingMoreRecords}
            onRefresh={refreshRegistry}
            onLoadMore={handleLoadMoreRecords}
            onLoadAll={handleLoadAllRecords}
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
            onBatchUpdateLabResults={handleBatchUpdateLabResults}
            onDeleteRecord={handleDeleteRecord}
            onGoToNewForm={() => {
              handleResetForm();
              setActiveTab('form');
            }}
            onSignIn={handleSignIn}
          />
        )}

        {currentUser && activeTab === 'analytics' && (
          <AnalyticsDashboard
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicName={clinicSettings.clinicName}
            records={records}
            totalCount={totalRecordsCount}
            hasMore={hasMoreRecords}
            isLoading={loadingRecords}
            isLoadingMore={loadingMoreRecords}
            onRefresh={refreshRegistry}
            onLoadAll={handleLoadAllRecords}
            onGoToNewForm={() => {
              handleResetForm();
              setActiveTab('form');
            }}
            onSignIn={handleSignIn}
          />
        )}

        {currentUser && activeTab === 'settings' && (
          <ClinicSettingsPanel
            currentUser={currentUser}
            isAdmin={isAdmin}
            clinicSettings={clinicSettings}
            notificationSettings={notificationSettings}
            devicePrefs={devicePrefs}
            records={records}
            staffMembers={staffMembers}
            onSaveSettings={handleSaveClinicSettings}
            onSaveNotificationSettings={handleSaveNotificationSettings}
            onToggleSound={handleToggleSound}
            onToggleBrowserNotify={handleToggleBrowserNotify}
            onRestoreBackup={handleRestoreBackup}
            onAddStaff={handleAddStaff}
            onRemoveStaff={handleRemoveStaff}
            onSignIn={handleSignIn}
          />
        )}

        {currentUser && activeTab === 'manual' && (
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

      {/* Mobile Fixed Bottom Navigation Bar (Hidden for unauthenticated public visitors) */}
      {currentUser && (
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
      )}

      {/* Real-time Incoming Submission Alert */}
      {liveAlert && isAdmin && (
        <div className="no-print fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:right-5 sm:w-96 z-50 bg-white border border-teal-300 rounded-xl shadow-xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-teal-800">
                  {liveAlert.source === 'public_form'
                    ? 'มีผู้ส่งแบบฟอร์มเข้ามาใหม่!'
                    : 'เจ้าหน้าที่บันทึกข้อมูลใหม่'}
                </div>
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {liveAlert.customerName}
                </div>
                <div className="text-xs text-slate-500">
                  {formatSubmissionRefCode(liveAlert.screeningId)} ·{' '}
                  {liveAlert.collectionMethod === 'self' ? 'เก็บด้วยตนเอง' : 'โดยเจ้าหน้าที่'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setLiveAlert(null);
                setNotificationDrawerOpen(true);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors"
            >
              ดูทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => handleOpenNotificationRecord(liveAlert)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-md hover:bg-teal-700 transition-colors"
            >
              เปิดดูข้อมูล
            </button>
          </div>
        </div>
      )}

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

      <NotificationCenterDrawer
        isOpen={notificationDrawerOpen}
        notifications={notifications}
        notificationSettings={notificationSettings}
        devicePrefs={devicePrefs}
        onClose={() => setNotificationDrawerOpen(false)}
        onToggleSound={handleToggleSound}
        onToggleBrowserNotify={handleToggleBrowserNotify}
        onOpenRecord={handleOpenNotificationRecord}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onDelete={handleDeleteNotification}
        onOpenSettingsTab={() => setActiveTab('settings')}
      />

      <SubmissionConfirmationModal
        data={confirmationData}
        onClose={() => setConfirmationData(null)}
        onPrintA4={(data) => triggerPrint(data)}
        onPrintAppointmentCard={(data, intervalYears) =>
          setAppointmentCardTarget({ data, intervalYears })
        }
      />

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
