import type { TeamNotification } from '../types/screening';

const DEVICE_PREFS_KEY = 'hpv_dna_device_alert_prefs_v1';

export interface DeviceAlertPreferences {
  soundEnabled: boolean;
  browserNotifyEnabled: boolean;
}

const DEFAULT_DEVICE_PREFS: DeviceAlertPreferences = {
  soundEnabled: true,
  browserNotifyEnabled: false,
};

export function loadDeviceAlertPrefs(): DeviceAlertPreferences {
  try {
    const raw = window.localStorage.getItem(DEVICE_PREFS_KEY);
    if (!raw) return DEFAULT_DEVICE_PREFS;
    const parsed = JSON.parse(raw) as Partial<DeviceAlertPreferences>;
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      browserNotifyEnabled:
        typeof parsed.browserNotifyEnabled === 'boolean' ? parsed.browserNotifyEnabled : false,
    };
  } catch {
    return DEFAULT_DEVICE_PREFS;
  }
}

export function saveDeviceAlertPrefs(prefs: DeviceAlertPreferences): void {
  try {
    window.localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function formatSubmissionRefCode(screeningId: string): string {
  const clean = String(screeningId || '').replace(/[^a-zA-Z0-9]/g, '');
  const tail = clean.slice(-6).toUpperCase() || 'NEW';
  return `HPV-${tail}`;
}

export function formatThaiDateTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const dt = new Date(ms);
  const datePart = new Intl.DateTimeFormat('th-TH', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return `${datePart} เวลา ${timePart} น.`;
}

export function formatRelativeThaiTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'เมื่อสักครู่';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชั่วโมงที่แล้ว`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} วันที่แล้ว`;
  return formatThaiDateTime(ms);
}

export function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, start: 0, dur: 0.14 }, // E5
      { freq: 880.0, start: 0.11, dur: 0.22 }, // A5
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Browser autoplay policy may block audio until user interacts
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showBrowserNotification(
  title: string,
  body: string,
  tag: string,
  onClick?: () => void,
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    const n = new window.Notification(title, {
      body,
      tag,
      requireInteraction: false,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      n.close();
      onClick?.();
    };
  } catch {
    // ignore unsupported environment
  }
}

export function buildTeamAlertShareText(notif: TeamNotification): string {
  const methodLabel =
    notif.collectionMethod === 'self'
      ? 'เก็บตัวอย่างด้วยตนเอง (Self-sampling)'
      : 'เก็บตัวอย่างโดยเจ้าหน้าที่';
  const sourceLabel =
    notif.source === 'public_form' ? 'ผู้รับบริการส่งผ่านแบบฟอร์มออนไลน์' : 'เจ้าหน้าที่ลงทะเบียนใหม่';
  const lines = [
    `[แจ้งเตือนคัดกรอง HPV DNA]`,
    `รหัสอ้างอิง: ${formatSubmissionRefCode(notif.screeningId)}`,
    `ผู้รับบริการ: ${notif.customerName}`,
    notif.clinicName ? `หน่วยบริการ: ${notif.clinicName}` : '',
    `รูปแบบ: ${methodLabel}`,
    `ช่องทาง: ${sourceLabel}`,
    notif.highRiskFlag ? `หมายเหตุ: กลุ่มเสี่ยงสูงอายุ 15–29 ปี` : '',
    `เวลาส่งข้อมูล: ${formatThaiDateTime(notif.createdAtMs)}`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function buildTeamAlertMailto(emailsRaw: string, notif: TeamNotification): string {
  const recipients = emailsRaw
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .join(',');
  const subject = `[แจ้งเตือน HPV DNA] ผู้ลงทะเบียนใหม่ ${notif.customerName} (${formatSubmissionRefCode(notif.screeningId)})`;
  const body = buildTeamAlertShareText(notif);
  return `mailto:${encodeURIComponent(recipients)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
