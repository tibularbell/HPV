// Standard Code 128B encoder returning bar rectangles for crisp vector SVG rendering

const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', // 0..7
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', // 8..15
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', // 16..23
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', // 24..31
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 32..39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', // 40..47
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', // 48..55
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', // 56..63
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', // 64..71
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 72..79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', // 80..87
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', // 88..95
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', // 96..103
  '211214', '211232', '2331112', // 104 (Start B), 105 (Start C), 106 (Stop)
];

export interface Barcode128Result {
  sanitizedText: string;
  bars: { x: number; width: number }[];
  totalWidth: number;
}

export function sanitizeForCode128B(input: string): string {
  // Keep printable ASCII 32..126; fallback to 'HPV-SPECIMEN' if empty after sanitization
  const ascii = input
    .trim()
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join('')
    .slice(0, 32);
  return ascii || 'HPV-SPECIMEN';
}

export function encodeCode128B(rawText: string): Barcode128Result {
  const sanitizedText = sanitizeForCode128B(rawText);
  const startCode = 104; // Code 128B
  const stopCode = 106;

  const codes: number[] = [startCode];
  let checksum = startCode;

  for (let i = 0; i < sanitizedText.length; i++) {
    const val = sanitizedText.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  const checkDigit = checksum % 103;
  codes.push(checkDigit);
  codes.push(stopCode);

  const quietZone = 6;
  let cursor = quietZone;
  const bars: { x: number; width: number }[] = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j++) {
      const moduleWidth = Number(pattern[j]);
      // Even indices (0, 2, 4, ...) are dark bars; odd indices are spaces
      if (j % 2 === 0) {
        bars.push({ x: cursor, width: moduleWidth });
      }
      cursor += moduleWidth;
    }
  }

  return {
    sanitizedText,
    bars,
    totalWidth: cursor + quietZone,
  };
}
