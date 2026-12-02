/** 1500000 → "1.500.000 ₫" */
export function formatVND(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;
}

/** Short form for tight spaces: 1500000 → "1,5tr", 250000 → "250k". */
export function formatVNDShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1_000_000_000) return `${sign}${trim(a / 1_000_000_000)}tỷ`;
  if (a >= 1_000_000) return `${sign}${trim(a / 1_000_000)}tr`;
  if (a >= 1_000) return `${sign}${trim(a / 1_000)}k`;
  return `${sign}${a}₫`;
}
const trim = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',');

/**
 * Reads what people actually type: "1.500.000", "1,5tr", "1.5 triệu", "500k", "2m", "1 tỷ".
 * Returns undefined when it can't make sense of it.
 */
export function parseVND(input: string): number | undefined {
  const raw = input.trim().toLowerCase().replace(/\s+/g, '').replace(/₫|đ|vnd|dong|đồng/g, '');
  if (!raw) return undefined;
  const m = raw.match(/^(-?[\d.,]+)(k|nghìn|ngàn|tr|triệu|trieu|m|tỷ|ty|b)?$/);
  if (!m) return undefined;
  const unit = m[2];
  let num = m[1];
  if (unit) {
    // With a unit, "," or "." is a decimal point: "1,5tr" / "1.5tr".
    num = num.replace(',', '.');
  } else {
    // Without a unit, "." and "," are thousands separators: "1.500.000".
    num = num.replace(/[.,]/g, '');
  }
  const value = Number(num);
  if (!Number.isFinite(value)) return undefined;
  const mult =
    unit === 'k' || unit === 'nghìn' || unit === 'ngàn'
      ? 1e3
      : unit === 'tr' || unit === 'triệu' || unit === 'trieu' || unit === 'm'
        ? 1e6
        : unit === 'tỷ' || unit === 'ty' || unit === 'b'
          ? 1e9
          : 1;
  return Math.round(value * mult);
}
