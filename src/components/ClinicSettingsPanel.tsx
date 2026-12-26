import type { User } from 'firebase/auth';
import {
  Bell,
  Check,
  Copy,
  DatabaseBackup,
  Download,
  Lock,
  Plus,
  Save,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState } from 'react';
import {
  FIELD_LIMITS,
  type ClinicSettings,
  type NotificationSettings,
  type ScreeningRecord,
  type StaffMember,
} from '../types/screening';
import {
  exportBackupToJson,
  parseAndValidateJsonBackup,
  type ParsedBackupPreview,
} from '../utils/jsonBackup';
import {
  getBrowserNotificationPermission,
  playNotificationChime,
  type DeviceAlertPreferences,
} from '../utils/teamAlertHelpers';

export interface RestoreSummary {
  created: number;
  updated: number;
  skipped: number;
  settingsRestored: boolean;
}

interface ClinicSettingsPanelProps {
  currentUser: User | null;
  isAdmin: boolean;
  clinicSettings: ClinicSettings;
  notificationSettings: NotificationSettings;
  devicePrefs: DeviceAlertPreferences;
  records: ScreeningRecord[];
  staffMembers: StaffMember[];
  onSaveSettings: (next: ClinicSettings) => Promise<void>;
  onSaveNotificationSettings: (next: NotificationSettings) => Promise<void>;
  onToggleSound: () => void;
  onToggleBrowserNotify: () => Promise<void>;
  onRestoreBackup: (
    preview: ParsedBackupPreview,
    options: { overwriteExisting: boolean; restoreSettings: boolean },
    onProgress: (done: number, total: number) => void,
  ) => Promise<RestoreSummary>;
  onAddStaff: (member: StaffMember) => Promise<void>;
  onRemoveStaff: (uid: string) => Promise<void>;
  onSignIn: () => void;
}

export function ClinicSettingsPanel({
  currentUser,
  isAdmin,
  clinicSettings,
  notificationSettings,
  devicePrefs,
  records,
  staffMembers,
  onSaveSettings,
  onSaveNotificationSettings,
  onToggleSound,
  onToggleBrowserNotify,
  onRestoreBackup,
  onAddStaff,
  onRemoveStaff,
  onSignIn,
}: ClinicSettingsPanelProps) {
  const [draft, setDraft] = useState<ClinicSettings>(clinicSettings);
  const [notifDraft, setNotifDraft] = useState<NotificationSettings>(notificationSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [savingNotifSettings, setSavingNotifSettings] = useState(false);
  const [savedNotifNotice, setSavedNotifNotice] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const [newStaffUid, setNewStaffUid] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [staffError, setStaffError] = useState('');
  const [addingStaff, setAddingStaff] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [backupPreview, setBackupPreview] = useState<ParsedBackupPreview | null>(null);
  const [backupError, setBackupError] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [restoreSettings, setRestoreSettings] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [restoreResult, setRestoreResult] = useState<RestoreSummary | null>(null);

  useEffect(() => {
    setDraft(clinicSettings);
  }, [clinicSettings]);

  useEffect(() => {
    setNotifDraft(notificationSettings);
  }, [notificationSettings]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      await onSaveSettings(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveNotifSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingNotifSettings(true);
    setSavedNotifNotice(false);
    try {
      await onSaveNotificationSettings(notifDraft);
      setSavedNotifNotice(true);
      setTimeout(() => setSavedNotifNotice(false), 3000);
    } finally {
      setSavingNotifSettings(false);
    }
  }

  async function handleAddStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStaffError('');
    if (!newStaffUid.trim() || !newStaffEmail.trim()) {
      setStaffError('กรุณาระบุทั้ง UID และอีเมลของเจ้าหน้าที่');
      return;
    }
    setAddingStaff(true);
    try {
      await onAddStaff({
        uid: newStaffUid.trim(),
        email: newStaffEmail.trim(),
        displayName: newStaffName.trim() || newStaffEmail.trim(),
        role: 'staff',
      });
      setNewStaffUid('');
      setNewStaffEmail('');
      setNewStaffName('');
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มสิทธิ์เจ้าหน้าที่ได้');
    } finally {
      setAddingStaff(false);
    }
  }

  function handleCopyMyUid() {
    if (!currentUser) return;
    navigator.clipboard?.writeText(currentUser.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setBackupError('');
    setRestoreResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseAndValidateJsonBackup(text);
      setBackupPreview(parsed);
      setRestoreSettings(Boolean(parsed.clinicSettings));
    } catch (err) {
      setBackupPreview(null);
      setBackupError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์สำรองข้อมูลได้');
    }
  }

  async function handleExecuteRestore() {
    if (!backupPreview) return;
    setBackupError('');
    setRestoring(true);
    setRestoreResult(null);
    setRestoreProgress({ done: 0, total: backupPreview.validRecords.length });
    try {
      const summary = await onRestoreBackup(
        backupPreview,
        { overwriteExisting, restoreSettings },
        (done, total) => setRestoreProgress({ done, total }),
      );
      setRestoreResult(summary);
      setBackupPreview(null);
      setSelectedFileName('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างกู้คืนข้อมูล');
    } finally {
      setRestoring(false);
      setRestoreProgress(null);
    }
  }

  if (!currentUser || !isAdmin) {
    return (
      <div className="no-print max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            ตั้งค่าชื่อ รพ./คลินิก และลิงก์ QR Code
          </h2>
          {!currentUser ? (
            <>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                กรุณาเข้าสู่ระบบด้วยบัญชี Google ของเจ้าหน้าที่ผู้ดูแลระบบเพื่อตั้งค่าสถานพยาบาลและ
                QR Code
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
              >
                <span>เข้าสู่ระบบเจ้าหน้าที่</span>
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                บัญชี {currentUser.email} ยังไม่ได้รับสิทธิ์เจ้าหน้าที่คลินิก
                กรุณาส่งรหัส UID ด้านล่างให้ผู้ดูแลระบบเพิ่มสิทธิ์ให้ท่าน
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono-tabular text-slate-800">
                <span>{currentUser.uid}</span>
                <button
                  type="button"
                  onClick={handleCopyMyUid}
                  className="text-teal-700 hover:text-teal-900"
                  title="คัดลอก UID"
                >
                  {copiedUid ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="no-print max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6"
      >
        <div className="pb-3 border-b border-slate-100">
          <h1 className="text-lg font-bold text-slate-900">
            ตั้งค่าชื่อ รพ./คลินิก และลิงก์ QR Code
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ค่าที่บันทึกจะถูกนำไปแสดงอัตโนมัติในแบบฟอร์มหน้าแรกและเอกสารพิมพ์ A4 ทุกเครื่อง
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-800 mb-1">
            ชื่อ รพ./คลินิก เริ่มต้น
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.clinicName}
            value={draft.clinicName}
            onChange={(e) => setDraft({ ...draft, clinicName: e.target.value })}
            placeholder="เช่น โรงพยาบาลส่งเสริมสุขภาพตำบล... / คลินิกเวชกรรม..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* QR 1 */}
          <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40">
            <div className="text-sm font-semibold text-slate-900">QR Code ชุดที่ 1 (ซ้าย)</div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">หัวข้อบนแบบฟอร์ม</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.qrTitle}
                value={draft.qrVideoTitle}
                onChange={(e) => setDraft({ ...draft, qrVideoTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">URL ปลายทาง</label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.qrUrl}
                value={draft.qrVideoUrl}
                onChange={(e) => setDraft({ ...draft, qrVideoUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-center">
              <div className="bg-white p-2.5 border border-slate-200 rounded-lg">
                <QRCodeSVG
                  value={draft.qrVideoUrl || 'https://www.nci.go.th'}
                  size={104}
                  level="M"
                />
              </div>
            </div>
          </div>

          {/* QR 2 */}
          <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40">
            <div className="text-sm font-semibold text-slate-900">QR Code ชุดที่ 2 (ขวา)</div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">หัวข้อบนแบบฟอร์ม</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.qrTitle}
                value={draft.qrGuideTitle}
                onChange={(e) => setDraft({ ...draft, qrGuideTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">URL ปลายทาง</label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.qrUrl}
                value={draft.qrGuideUrl}
                onChange={(e) => setDraft({ ...draft, qrGuideUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-center">
              <div className="bg-white p-2.5 border border-slate-200 rounded-lg">
                <QRCodeSVG
                  value={draft.qrGuideUrl || 'https://www.nhso.go.th'}
                  size={104}
                  level="M"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div className="text-xs text-emerald-700 font-medium">
            {savedNotice ? 'บันทึกการตั้งค่าคลินิกและ QR Code เรียบร้อยแล้ว' : ''}
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}</span>
          </button>
        </div>
      </form>

      {/* Team Notification Settings */}
      <form
        onSubmit={handleSaveNotifSettings}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                ตั้งค่าระบบแจ้งเตือนทีมงานอัตโนมัติ
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                แจ้งเตือนเจ้าหน้าที่แบบเรียลไทม์ทันทีเมื่อมีผู้รับบริการกรอกแบบฟอร์มเข้ามาใหม่
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => playNotificationChime()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>ทดสอบเสียงแจ้งเตือน</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/40">
            <div className="text-xs font-semibold text-slate-800">เงื่อนไขการแจ้งเตือน (ทุกเครื่อง)</div>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifDraft.notifyOnPublicSubmit}
                onChange={(e) =>
                  setNotifDraft({ ...notifDraft, notifyOnPublicSubmit: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                <span className="font-medium text-slate-900 block">ผู้รับบริการส่งแบบฟอร์มออนไลน์</span>
                <span className="text-xs text-slate-500">แจ้งเตือนทันทีเมื่อมีลูกค้ากรอกแบบฟอร์มเข้ามาใหม่</span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifDraft.notifyOnStaffEntry}
                onChange={(e) =>
                  setNotifDraft({ ...notifDraft, notifyOnStaffEntry: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                <span className="font-medium text-slate-900 block">เจ้าหน้าที่บันทึกข้อมูลใหม่</span>
                <span className="text-xs text-slate-500">ซิงก์แจ้งเตือนทีมเมื่อมีเคสใหม่จากเครื่องอื่น</span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifDraft.highlightHighRisk}
                onChange={(e) =>
                  setNotifDraft({ ...notifDraft, highlightHighRisk: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>
                <span className="font-medium text-slate-900 block">เน้นเตือนกลุ่มเสี่ยงสูง (อายุ 15–29 ปี)</span>
                <span className="text-xs text-slate-500">แสดงป้ายเตือนพิเศษในแถบแจ้งเตือนทีมงาน</span>
              </span>
            </label>
          </div>

          <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/40">
            <div className="text-xs font-semibold text-slate-800">การแจ้งเตือนบนอุปกรณ์นี้</div>
            <label className="flex items-center justify-between gap-3 text-sm text-slate-800 cursor-pointer">
              <div>
                <div className="font-medium">เสียงเตือนเมื่อมีข้อมูลใหม่</div>
                <div className="text-xs text-slate-500">เล่นเสียงสัญญาณสั้นๆ บนเครื่องนี้</div>
              </div>
              <input
                type="checkbox"
                checked={devicePrefs.soundEnabled}
                onChange={onToggleSound}
                className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div>
                <div className="text-sm font-medium text-slate-800">แจ้งเตือนเด้งบนหน้าจอเบราว์เซอร์</div>
                <div className="text-xs text-slate-500">
                  {(() => {
                    const perm = getBrowserNotificationPermission();
                    if (perm === 'unsupported') return 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนพื้นหลัง';
                    if (perm === 'denied') return 'ถูกปิดสิทธิ์ในตั้งค่าเบราว์เซอร์';
                    if (devicePrefs.browserNotifyEnabled && perm === 'granted') {
                      return 'เปิดใช้งานแล้ว (แจ้งเตือนแม้เปิดแท็บอื่น)';
                    }
                    return 'ปิดอยู่ (กดเปิดเพื่อรับแจ้งเตือนแบบป๊อปอัป)';
                  })()}
                </div>
              </div>
              {getBrowserNotificationPermission() !== 'unsupported' &&
                getBrowserNotificationPermission() !== 'denied' && (
                  <button
                    type="button"
                    onClick={onToggleBrowserNotify}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      devicePrefs.browserNotifyEnabled &&
                      getBrowserNotificationPermission() === 'granted'
                        ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-teal-600 text-white hover:bg-teal-700'
                    }`}
                  >
                    {devicePrefs.browserNotifyEnabled &&
                    getBrowserNotificationPermission() === 'granted'
                      ? 'ปิดแจ้งเตือน'
                      : 'เปิดใช้งาน'}
                  </button>
                )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              อีเมลทีมงานสำหรับส่งต่อสรุปแจ้งเตือน (คั่นด้วยจุลภาค ,)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.teamNotifyEmails}
              value={notifDraft.teamNotifyEmails}
              onChange={(e) =>
                setNotifDraft({ ...notifDraft, teamNotifyEmails: e.target.value })
              }
              placeholder="nurse1@clinic.go.th, doctor@clinic.go.th"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ชื่อกลุ่ม LINE / ช่องทางประสานงานทีม
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.lineContactNote}
              value={notifDraft.lineContactNote}
              onChange={(e) =>
                setNotifDraft({ ...notifDraft, lineContactNote: e.target.value })
              }
              placeholder="เช่น กลุ่ม LINE คัดกรอง รพ.สต.บ้านรี"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div className="text-xs text-emerald-700 font-medium">
            {savedNotifNotice ? 'บันทึกการตั้งค่าการแจ้งเตือนทีมงานแล้ว' : ''}
          </div>
          <button
            type="submit"
            disabled={savingNotifSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{savingNotifSettings ? 'กำลังบันทึก...' : 'บันทึกการแจ้งเตือน'}</span>
          </button>
        </div>
      </form>

      {/* Staff Access Management */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              จัดการสิทธิ์เจ้าหน้าที่ในคลินิก
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
            <span>UID ของคุณ: {currentUser.uid}</span>
            <button
              type="button"
              onClick={handleCopyMyUid}
              className="text-teal-700 hover:text-teal-900"
              title="คัดลอก UID"
            >
              {copiedUid ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <form onSubmit={handleAddStaffSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <input
              type="text"
              value={newStaffUid}
              onChange={(e) => setNewStaffUid(e.target.value)}
              placeholder="Firebase UID ของเจ้าหน้าที่"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="email"
              value={newStaffEmail}
              onChange={(e) => setNewStaffEmail(e.target.value)}
              placeholder="อีเมล Google"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={newStaffName}
              onChange={(e) => setNewStaffName(e.target.value)}
              placeholder="ชื่อ-ตำแหน่งเจ้าหน้าที่"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={addingStaff}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มสิทธิ์</span>
            </button>
          </div>
        </form>

        {staffError && <p className="text-xs text-red-600">{staffError}</p>}

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {staffMembers.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 text-center">
              ยังไม่มีเจ้าหน้าที่เพิ่มเติม (ผู้ดูแลระบบหลักสามารถใช้งานได้ทันที)
            </div>
          ) : (
            staffMembers.map((member) => (
              <div
                key={member.uid}
                className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <div className="font-medium text-slate-900">{member.displayName}</div>
                  <div className="text-xs text-slate-500 font-mono-tabular">
                    {member.email} · {member.uid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveStaff(member.uid)}
                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                  title="ถอนสิทธิ์"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* JSON Backup & Restore Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <DatabaseBackup className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                ระบบสำรองและกู้คืนข้อมูล (.json)
              </h2>
              <p className="text-xs text-slate-500">
                สำรองข้อมูลทะเบียนผู้รับบริการทั้งหมดพร้อมลายเซ็นและค่าตั้งค่าคลินิกเป็นไฟล์ .json
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              exportBackupToJson(
                records,
                clinicSettings,
                currentUser.email || currentUser.displayName || 'staff',
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>ดาวน์โหลดไฟล์สำรอง .json ({records.length} รายการ)</span>
          </button>
        </div>

        <div className="space-y-4">
          <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900">
                กู้คืนข้อมูลจากไฟล์สำรอง (.json)
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                เลือกไฟล์ .json ที่สำรองไว้เพื่อตรวจสอบรายการก่อนนำเข้าฐานข้อมูลคลาวด์
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors whitespace-nowrap shrink-0">
              <Upload className="w-4 h-4" />
              <span>{selectedFileName ? 'เปลี่ยนไฟล์ .json' : 'เลือกไฟล์ .json'}</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>
          </div>

          {backupError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {backupError}
            </div>
          )}

          {restoreResult && (
            <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">
              กู้คืนข้อมูลสำเร็จ: เพิ่มใหม่ {restoreResult.created} รายการ · อัปเดต{' '}
              {restoreResult.updated} รายการ · ข้ามรายการซ้ำ {restoreResult.skipped} รายการ
              {restoreResult.settingsRestored ? ' · อัปเดตตั้งค่าคลินิกแล้ว' : ''}
            </div>
          )}

          {backupPreview && (
            <div className="border border-slate-200 rounded-lg p-4 space-y-4 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    ตรวจสอบไฟล์: {selectedFileName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    พบข้อมูลผู้รับบริการที่ถูกต้อง {backupPreview.validRecords.length} รายการ
                    {backupPreview.invalidCount > 0
                      ? ` (ข้ามรายการไม่สมบูรณ์ ${backupPreview.invalidCount} รายการ)`
                      : ''}
                    {backupPreview.exportedAt
                      ? ` · สำรองเมื่อ ${new Date(backupPreview.exportedAt).toLocaleString('th-TH')}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => {
                    setBackupPreview(null);
                    setSelectedFileName('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  ยกเลิกไฟล์นี้
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-slate-700">
                <div className="font-medium text-slate-900">วิธีจัดการรายการที่มี ID ซ้ำกัน:</div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={!overwriteExisting}
                      onChange={() => setOverwriteExisting(false)}
                      className="text-teal-600 focus:ring-teal-500"
                    />
                    <span>เพิ่มเฉพาะรายการใหม่ (ข้ามรายการที่มีอยู่แล้ว)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={overwriteExisting}
                      onChange={() => setOverwriteExisting(true)}
                      className="text-teal-600 focus:ring-teal-500"
                    />
                    <span>อัปเดตรายการเดิมทับด้วยข้อมูลจากไฟล์สำรอง</span>
                  </label>
                </div>

                {backupPreview.clinicSettings && (
                  <label className="inline-flex items-center gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={restoreSettings}
                      onChange={(e) => setRestoreSettings(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>
                      กู้คืนชื่อ รพ./คลินิก ({backupPreview.clinicSettings.clinicName || 'ค่าเริ่มต้น'})
                      และลิงก์ QR Code ด้วย
                    </span>
                  </label>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500 tabular-nums">
                  {restoreProgress
                    ? `กำลังนำเข้าข้อมูล ${restoreProgress.done} / ${restoreProgress.total} รายการ...`
                    : 'ตรวจสอบข้อมูลเรียบร้อย พร้อมกู้คืนเข้าสู่ระบบ'}
                </div>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={handleExecuteRestore}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  <DatabaseBackup className="w-4 h-4" />
                  <span>{restoring ? 'กำลังกู้คืน...' : 'ยืนยันการกู้คืนข้อมูล'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
