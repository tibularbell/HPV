import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Mail,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { NotificationSettings, TeamNotification } from '../types/screening';
import {
  buildTeamAlertMailto,
  buildTeamAlertShareText,
  formatRelativeThaiTime,
  formatSubmissionRefCode,
  getBrowserNotificationPermission,
  type DeviceAlertPreferences,
} from '../utils/teamAlertHelpers';

interface NotificationCenterDrawerProps {
  isOpen: boolean;
  notifications: TeamNotification[];
  notificationSettings: NotificationSettings;
  devicePrefs: DeviceAlertPreferences;
  onClose: () => void;
  onToggleSound: () => void;
  onToggleBrowserNotify: () => Promise<void>;
  onOpenRecord: (notif: TeamNotification) => Promise<void>;
  onMarkRead: (notificationId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (notificationId: string) => Promise<void>;
  onOpenSettingsTab: () => void;
}

export function NotificationCenterDrawer({
  isOpen,
  notifications,
  notificationSettings,
  devicePrefs,
  onClose,
  onToggleSound,
  onToggleBrowserNotify,
  onOpenRecord,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onOpenSettingsTab,
}: NotificationCenterDrawerProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visibleItems =
    filterMode === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;
  const browserPerm = getBrowserNotificationPermission();
  const hasTeamEmails = Boolean(notificationSettings.teamNotifyEmails.trim());

  async function handleCopyAlert(notif: TeamNotification) {
    try {
      await navigator.clipboard?.writeText(buildTeamAlertShareText(notif));
      setCopiedId(notif.id);
      setTimeout(() => setCopiedId((prev) => (prev === notif.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleOpen(notif: TeamNotification) {
    setBusyId(notif.id);
    try {
      await onOpenRecord(notif);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="ศูนย์การแจ้งเตือนทีมงาน"
    >
      {/* Click outside to close */}
      <button
        type="button"
        className="flex-1 cursor-default"
        onClick={onClose}
        aria-label="ปิดแถบแจ้งเตือน"
      />

      <aside className="relative w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                การแจ้งเตือนทีมงาน
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {unreadCount > 0
                  ? `ยังไม่ได้อ่าน ${unreadCount} รายการ · อัปเดตเรียลไทม์`
                  : 'อ่านครบทุกรายการแล้ว · อัปเดตเรียลไทม์'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              title={devicePrefs.soundEnabled ? 'ปิดเสียงแจ้งเตือน' : 'เปิดเสียงแจ้งเตือน'}
              className={`p-2 rounded-lg border transition-colors ${
                devicePrefs.soundEnabled
                  ? 'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
              }`}
              aria-label={devicePrefs.soundEnabled ? 'ปิดเสียงแจ้งเตือน' : 'เปิดเสียงแจ้งเตือน'}
            >
              {devicePrefs.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Device Alert Toggle Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
            {devicePrefs.browserNotifyEnabled && browserPerm === 'granted' ? (
              <Bell className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            ) : (
              <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span className="truncate">
              {browserPerm === 'unsupported'
                ? 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนพื้นหลัง'
                : browserPerm === 'denied'
                  ? 'แจ้งเตือนเบราว์เซอร์ถูกปิดสิทธิ์'
                  : devicePrefs.browserNotifyEnabled && browserPerm === 'granted'
                    ? 'เปิดแจ้งเตือนบนหน้าจออุปกรณ์นี้แล้ว'
                    : 'เปิดแจ้งเตือนเด้งบนหน้าจอเมื่อมีข้อมูลใหม่'}
            </span>
          </div>
          {browserPerm !== 'unsupported' && browserPerm !== 'denied' && (
            <button
              type="button"
              onClick={onToggleBrowserNotify}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors ${
                devicePrefs.browserNotifyEnabled && browserPerm === 'granted'
                  ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
            >
              {devicePrefs.browserNotifyEnabled && browserPerm === 'granted' ? 'ปิดแจ้งเตือน' : 'เปิดใช้งาน'}
            </button>
          )}
        </div>

        {/* Filter & Mark All Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filterMode === 'unread'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ยังไม่อ่าน ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>อ่านทั้งหมด</span>
            </button>
          )}
        </div>

        {/* Notification Feed */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {visibleItems.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Bell className="w-5 h-5" />
              </div>
              <div className="text-sm font-medium text-slate-700">
                {filterMode === 'unread'
                  ? 'ไม่มีการแจ้งเตือนที่ยังไม่ได้อ่าน'
                  : 'ยังไม่มีการแจ้งเตือนรายการส่งข้อมูลใหม่'}
              </div>
              <p className="text-xs text-slate-500">
                เมื่อมีผู้กรอกแบบฟอร์มส่งข้อมูลเข้ามา ระบบจะแจ้งเตือนที่นี่ทันทีโดยอัตโนมัติ
              </p>
            </div>
          ) : (
            visibleItems.map((notif) => {
              const isHighRiskAlert =
                notif.highRiskFlag && notificationSettings.highlightHighRisk;
              return (
                <article
                  key={notif.id}
                  className={`p-4 space-y-2.5 transition-colors ${
                    notif.isRead ? 'bg-white' : 'bg-teal-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {!notif.isRead && (
                        <span
                          className="w-2 h-2 rounded-full bg-teal-600 shrink-0"
                          aria-label="ยังไม่ได้อ่าน"
                        />
                      )}
                      <span className="text-[11px] font-semibold text-teal-800 whitespace-nowrap">
                        {notif.source === 'public_form'
                          ? 'ผู้รับบริการส่งฟอร์มออนไลน์'
                          : 'เจ้าหน้าที่บันทึกใหม่'}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        {formatSubmissionRefCode(notif.screeningId)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeThaiTime(notif.createdAtMs)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span>{notif.customerName}</span>
                      {isHighRiskAlert && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3" />
                          <span>กลุ่มเสี่ยง 15–29 ปี</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {notif.collectionMethod === 'self'
                        ? 'เก็บสิ่งส่งตรวจด้วยตนเอง (Self-sampling)'
                        : 'เก็บสิ่งส่งตรวจโดยเจ้าหน้าที่'}
                      {notif.clinicName ? ` · ${notif.clinicName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={busyId === notif.id}
                        onClick={() => handleOpen(notif)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-md hover:bg-teal-700 disabled:opacity-60 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{busyId === notif.id ? 'กำลังเปิด...' : 'เปิดดูข้อมูล'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyAlert(notif)}
                        title="คัดลอกข้อความแจ้งเตือนสำหรับส่งต่อใน LINE หรือแชททีม"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        {copiedId === notif.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-700">คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>แชร์ทีม</span>
                          </>
                        )}
                      </button>

                      {hasTeamEmails && (
                        <a
                          href={buildTeamAlertMailto(
                            notificationSettings.teamNotifyEmails,
                            notif,
                          )}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
                          title="ส่งอีเมลสรุปแจ้งทีมงาน"
                        >
                          <Mail className="w-3 h-3" />
                          <span>อีเมล</span>
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(notif.id)}
                          title="ทำเครื่องหมายว่าอ่านแล้ว"
                          className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                          aria-label="ทำเครื่องหมายว่าอ่านแล้ว"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(notif.id)}
                        title="ลบการแจ้งเตือน"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        aria-label="ลบการแจ้งเตือน"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 pb-safe flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 truncate">
            {notificationSettings.lineContactNote
              ? `ช่องทางทีม: ${notificationSettings.lineContactNote}`
              : 'แจ้งเตือนทันทีเมื่อมีการส่งฟอร์มใหม่'}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettingsTab();
            }}
            className="text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
          >
            ตั้งค่าแจ้งเตือน
          </button>
        </div>
      </aside>
    </div>
  );
}
