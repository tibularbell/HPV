import { Eraser, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SignaturePoint, SignatureStroke } from '../types/screening';
import { parseStrokes, serializeStrokesBounded } from '../utils/thaiValidation';

interface SignaturePadProps {
  label: string;
  roleLabel: string;
  value: string;
  onChange: (serializedStrokes: string) => void;
  signerName: string;
  onSignerNameChange: (name: string) => void;
  disabled?: boolean;
  disabledHint?: string;
}

const CANVAS_WIDTH = 360;
const CANVAS_HEIGHT = 120;

export function SignaturePad({
  label,
  roleLabel,
  value,
  onChange,
  signerName,
  onSignerNameChange,
  disabled = false,
  disabledHint,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<SignatureStroke[]>(() => parseStrokes(value));
  const strokesRef = useRef<SignatureStroke[]>(strokes);
  const activeStrokeRef = useRef<SignatureStroke | null>(null);
  const isDrawingRef = useRef(false);

  // Sync external reset or loaded record
  useEffect(() => {
    const parsed = parseStrokes(value);
    strokesRef.current = parsed;
    setStrokes(parsed);
  }, [value]);

  // Redraw canvas whenever strokes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle baseline guide
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(16, CANVAS_HEIGHT - 24);
    ctx.lineTo(CANVAS_WIDTH - 16, CANVAS_HEIGHT - 24);
    ctx.stroke();
    ctx.restore();

    // Render strokes
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of strokes) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0][0], stroke[0][1]);
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0][0] + 0.5, stroke[0][1] + 0.5);
      } else {
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i][0], stroke[i][1]);
        }
      }
      ctx.stroke();
    }
  }, [strokes]);

  function getScaledPoint(e: React.PointerEvent<HTMLCanvasElement>): SignaturePoint {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return [
      Math.max(0, Math.min(CANVAS_WIDTH, (e.clientX - rect.left) * scaleX)),
      Math.max(0, Math.min(CANVAS_HEIGHT, (e.clientY - rect.top) * scaleY)),
    ];
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getScaledPoint(e);
    const newStroke: SignatureStroke = [pt];
    activeStrokeRef.current = newStroke;
    const next = [...strokesRef.current, newStroke];
    strokesRef.current = next;
    setStrokes(next);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || disabled || !activeStrokeRef.current) return;
    const pt = getScaledPoint(e);
    const current = activeStrokeRef.current;
    const last = current[current.length - 1];
    // Skip redundant sub-2px jitter to keep stroke arrays lean
    if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2.2) {
      return;
    }
    const updatedStroke = [...current, pt];
    activeStrokeRef.current = updatedStroke;
    const prev = strokesRef.current;
    const next = prev.length === 0 ? [updatedStroke] : [...prev.slice(0, -1), updatedStroke];
    strokesRef.current = next;
    setStrokes(next);
  }

  function finishStroke() {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    activeStrokeRef.current = null;
    onChange(serializeStrokesBounded(strokesRef.current));
  }

  function handleUndo() {
    if (disabled || strokesRef.current.length === 0) return;
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
    onChange(serializeStrokesBounded(next));
  }

  function handleClear() {
    if (disabled) return;
    strokesRef.current = [];
    setStrokes([]);
    onChange('');
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-sm font-semibold text-slate-900">{label}</span>
          <span className="text-xs text-slate-500 ml-1.5">({roleLabel})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={disabled || strokes.length === 0}
            className="inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            title="ย้อนกลับ 1 เส้น"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ย้อนกลับ</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || strokes.length === 0}
            className="inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            title="ล้างลายเซ็น"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>ล้าง</span>
          </button>
        </div>
      </div>

      <div
        className={`relative rounded-lg border ${
          disabled
            ? 'border-slate-200 bg-slate-100/70'
            : 'border-slate-300 bg-white hover:border-teal-500/60'
        } overflow-hidden transition-colors`}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full h-[144px] sm:h-[120px] block touch-none ${
            disabled ? 'cursor-not-allowed' : 'cursor-crosshair'
          }`}
        />
        {strokes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center">
            <span className="text-xs text-slate-400">
              {disabled && disabledHint ? disabledHint : 'เซ็นชื่อในกรอบนี้ (รองรับเมาส์และนิ้วสัมผัส)'}
            </span>
          </div>
        )}
      </div>

      <div>
        <input
          type="text"
          value={signerName}
          onChange={(e) => onSignerNameChange(e.target.value)}
          disabled={disabled}
          maxLength={150}
          placeholder={`พิมพ์ชื่อ-นามสกุลกำกับ (${roleLabel})`}
          className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-500 transition-colors"
        />
      </div>
    </div>
  );
}
