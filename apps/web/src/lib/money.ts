import {
  CURRENCY_SYMBOL,
  DEFAULT_LOCALE,
  MAX_DECIMAL_PLACES,
  MAX_PAISE_AMOUNT,
  PAISE_PER_RUPEE,
} from '@/config/constants';

const VALID_RUPEE_STRING_REGEX = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
const indianIntegerFormatter = new Intl.NumberFormat(DEFAULT_LOCALE, {
  maximumFractionDigits: 0,
});

/**
 * Parses a rupee string (e.g. "1,23,456.5", "0.01") into integer paise without floating-point math.
 * Returns null for empty, negative, non-numeric, >2 decimals, or overflow inputs.
 */
export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.trim().replaceAll(',', '').replaceAll(' ', '');
  if (!cleaned) {
    return null;
  }

  const normalized = cleaned.startsWith(CURRENCY_SYMBOL)
    ? cleaned.slice(CURRENCY_SYMBOL.length).trim()
    : cleaned;

  if (!VALID_RUPEE_STRING_REGEX.test(normalized)) {
    return null;
  }

  const [wholeRaw = '0', fracRaw = ''] = normalized.split('.');
  const wholePart = wholeRaw === '' ? '0' : wholeRaw;
  const fracPart = fracRaw.padEnd(MAX_DECIMAL_PLACES, '0');

  const totalPaise = BigInt(wholePart) * BigInt(PAISE_PER_RUPEE) + BigInt(fracPart);

  if (totalPaise > BigInt(MAX_PAISE_AMOUNT)) {
    return null;
  }

  return Number(totalPaise);
}

export interface FormatPaiseOptions {
  showSign?: boolean;
  hideDecimalsIfWhole?: boolean;
  symbol?: string;
}

/**
 * Formats integer paise using Indian lakh/crore grouping (e.g. "₹1,23,456.50").
 */
export function formatPaise(paise: number, options: FormatPaiseOptions = {}): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError('Paise value must be a safe integer');
  }

  const symbol = options.symbol ?? CURRENCY_SYMBOL;
  const isNegative = paise < 0;
  const absBig = BigInt(isNegative ? -paise : paise);
  const paisePerRupeeBig = BigInt(PAISE_PER_RUPEE);

  const wholeRupees = absBig / paisePerRupeeBig;
  const remPaise = Number(absBig % paisePerRupeeBig);

  const formattedWhole = indianIntegerFormatter.format(wholeRupees);
  const shouldOmitDecimals = Boolean(options.hideDecimalsIfWhole) && remPaise === 0;
  const decimals = shouldOmitDecimals
    ? ''
    : `.${String(remPaise).padStart(MAX_DECIMAL_PLACES, '0')}`;

  const sign = isNegative ? '-' : options.showSign && paise > 0 ? '+' : '';
  return `${sign}${symbol}${formattedWhole}${decimals}`;
}

/**
 * Formats a user-typed numeric string with Indian grouping while preserving trailing decimals.
 */
export function formatTypingRupees(input: string): string {
  const cleaned = input.replace(/[^\d.]/g, '');
  if (!cleaned) {
    return '';
  }

  const dotIndex = cleaned.indexOf('.');
  if (dotIndex === -1) {
    return indianIntegerFormatter.format(BigInt(cleaned));
  }

  const wholeRaw = cleaned.slice(0, dotIndex);
  const fracRaw = cleaned
    .slice(dotIndex + 1)
    .replaceAll('.', '')
    .slice(0, MAX_DECIMAL_PLACES);
  const formattedWhole = wholeRaw ? indianIntegerFormatter.format(BigInt(wholeRaw)) : '0';

  return `${formattedWhole}.${fracRaw}`;
}

/**
 * Converts integer paise to a formatted rupee input string without floating-point division.
 */
export function paiseToRupeeInputString(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return '';
  }

  const absBig = BigInt(paise);
  const divisor = BigInt(PAISE_PER_RUPEE);
  const whole = indianIntegerFormatter.format(absBig / divisor);
  const rem = Number(absBig % divisor);

  return rem === 0 ? whole : `${whole}.${String(rem).padStart(MAX_DECIMAL_PLACES, '0')}`;
}

/**
 * Evaluates simple integer/decimal `+` / `-` rupee expressions (e.g. "500+250-50")
 * using pure integer paise arithmetic. Returns null if invalid or <= 0.
 */
export function evaluateRupeeExpression(input: string): number | null {
  const cleaned = input.trim().replaceAll(',', '').replaceAll(' ', '');
  if (!cleaned) {
    return null;
  }

  if (!/[+-]/.test(cleaned)) {
    return parseRupeesToPaise(cleaned);
  }

  // Split into signed terms while rejecting leading operators or double operators.
  const tokens = cleaned.match(/[+-]?[^+-]+/g);
  if (!tokens || tokens.join('') !== cleaned || /^[+-]/.test(cleaned)) {
    return null;
  }

  let running = 0n;
  for (const token of tokens) {
    const sign = token.startsWith('-') ? -1n : 1n;
    const rawNum = token.startsWith('+') || token.startsWith('-') ? token.slice(1) : token;
    const paise = parseRupeesToPaise(rawNum);
    if (paise === null) {
      return null;
    }
    running += sign * BigInt(paise);
  }

  if (running < 0n || running > BigInt(MAX_PAISE_AMOUNT)) {
    return null;
  }

  return Number(running);
}
