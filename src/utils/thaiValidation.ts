import type { SignatureStroke } from '../types/screening';

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatThaiNationalId(raw: string): string {
  const d = digitsOnly(raw).slice(0, 13);
  if (d.length <= 1) return d;
  if (d.length <= 5) return `${d.slice(0, 1)}-${d.slice(1)}`;
  if (d.length <= 10) return `${d.slice(0, 1)}-${d.slice(1, 5)}-${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 1)}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10)}`;
  return `${d.slice(0, 1)}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d.slice(12)}`;
}

export function validateThaiNationalIdChecksum(id: string): boolean {
  const clean = digitsOnly(id);
  if (clean.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(clean[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(clean[12]);
}

export function calculateAgeFromBirthDate(birthDateStr: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return 0;
  const [y, m, d] = birthDateStr.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return Math.max(0, Math.min(120, age));
}

export function formatThaiDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const buddhistYear = y + 543;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${buddhistYear}`;
}

export function getLocalTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysSinceIsoDate(isoDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 0;
  const [y, m, d] = isoDate.split('-').map(Number);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.max(0, Math.floor((todayUtc - targetUtc) / 86_400_000));
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

export function addYearsToIsoDate(isoDate: string, years: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetYear = y + years;
  const maxDayInMonth = new Date(targetYear, m, 0).getDate();
  const safeDay = Math.min(d, maxDayInMonth);
  return `${targetYear}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function formatThaiDateLong(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(dt);
}

export interface HpvFollowUpSchedule {
  baseDateIso: string;
  isEstimatedFromToday: boolean;
  specimenDeadlineIso: string;
  labResultFollowUpIso: string;
  nextScreening1YearIso: string;
  nextScreening5YearIso: string;
  recommendedYears: 1 | 5;
  recommendedNextIso: string;
}

export function calculateHpvFollowUpSchedule(params: {
  collectionDate: string;
  collectionMethod: 'staff' | 'self';
  highRiskAge15To29: boolean;
}): HpvFollowUpSchedule {
  const hasCollectionDate = /^\d{4}-\d{2}-\d{2}$/.test(params.collectionDate);
  const baseDateIso = hasCollectionDate ? params.collectionDate : getLocalTodayIsoDate();
  const specimenDeadlineIso =
    params.collectionMethod === 'self' ? addDaysToIsoDate(baseDateIso, 7) : '';
  const labResultFollowUpIso = addDaysToIsoDate(baseDateIso, 14);
  const nextScreening1YearIso = addYearsToIsoDate(baseDateIso, 1);
  const nextScreening5YearIso = addYearsToIsoDate(baseDateIso, 5);
  const recommendedYears: 1 | 5 = params.highRiskAge15To29 ? 1 : 5;
  const recommendedNextIso =
    recommendedYears === 1 ? nextScreening1YearIso : nextScreening5YearIso;

  return {
    baseDateIso,
    isEstimatedFromToday: !hasCollectionDate,
    specimenDeadlineIso,
    labResultFollowUpIso,
    nextScreening1YearIso,
    nextScreening5YearIso,
    recommendedYears,
    recommendedNextIso,
  };
}

export function parseStrokes(serialized: string): SignatureStroke[] {
  if (!serialized) return [];
  try {
    const parsed = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (stroke): stroke is SignatureStroke =>
        Array.isArray(stroke) &&
        stroke.every(
          (pt) =>
            Array.isArray(pt) &&
            pt.length === 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number',
        ),
    );
  } catch {
    return [];
  }
}

export function serializeStrokesBounded(strokes: SignatureStroke[], maxChars = 7500): string {
  if (strokes.length === 0) return '';
  const rounded = strokes.map((stroke) =>
    stroke.map(([x, y]) => [Math.round(x), Math.round(y)] as [number, number]),
  );
  let json = JSON.stringify(rounded);
  if (json.length <= maxChars) return json;

  // Downsample points per stroke if signature is unusually dense
  const downsampled = rounded.map((stroke) => {
    if (stroke.length <= 4) return stroke;
    return stroke.filter((_, idx) => idx === 0 || idx === stroke.length - 1 || idx % 2 === 0);
  });
  json = JSON.stringify(downsampled);
  if (json.length <= maxChars) return json;

  // Final safeguard: trim oldest strokes until within budget
  const copy = [...downsampled];
  while (copy.length > 1 && JSON.stringify(copy).length > maxChars) {
    copy.shift();
  }
  return JSON.stringify(copy).slice(0, maxChars);
}

export function strokesToSvgPaths(strokes: SignatureStroke[]): string[] {
  return strokes
    .filter((s) => s.length > 0)
    .map((stroke) => {
      if (stroke.length === 1) {
        const [x, y] = stroke[0];
        return `M ${x} ${y} L ${x + 0.5} ${y + 0.5}`;
      }
      return stroke
        .map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`)
        .join(' ');
    });
}
