import type { DieType, RollTableBlock } from './types';

export const DIE_SIDES: Record<DieType, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
};

export interface TableRollOutcome {
  dieValue: number;
  rowIndex: number;
  rollLabel: string;
  result: string;
}

/**
 * Parses a roll label such as `"1"`, `"1-2"`, `"3–4"`, or `"6+"` into an inclusive `[min, max]` range.
 */
export function parseRollRange(label: string): [number, number] | null {
  const clean = label.trim().replace(/[\u2013\u2014]/g, '-');
  if (!clean) return null;

  const rangeMatch = /^(\d{1,3})\s*-\s*(\d{1,3})$/.exec(clean);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return a <= b ? [a, b] : [b, a];
  }

  const plusMatch = /^(\d{1,3})\+$/.exec(clean);
  if (plusMatch) {
    return [Number(plusMatch[1]), 999];
  }

  const singleMatch = /^(\d{1,3})$/.exec(clean);
  if (singleMatch) {
    const v = Number(singleMatch[1]);
    return [v, v];
  }

  return null;
}

/**
 * Rolls a die for a RollTableBlock and resolves the matching entry (or modulo fallback if labels are non-numeric).
 */
export function rollOnTable(
  block: Pick<RollTableBlock, 'die' | 'rows'>,
  rng: () => number = Math.random,
): TableRollOutcome {
  const sides = DIE_SIDES[block.die] ?? 6;
  const r = rng();
  const clampedR = Number.isFinite(r) ? Math.max(0, Math.min(0.9999999, r)) : 0;
  const dieValue = Math.floor(clampedR * sides) + 1;

  if (block.rows.length === 0) {
    return {
      dieValue,
      rowIndex: -1,
      rollLabel: String(dieValue),
      result: 'No table entries.',
    };
  }

  let matchedIdx = block.rows.findIndex((row) => {
    const range = parseRollRange(row.roll);
    return range !== null && dieValue >= range[0] && dieValue <= range[1];
  });

  if (matchedIdx < 0) {
    matchedIdx = (dieValue - 1) % block.rows.length;
  }

  const row = block.rows[matchedIdx];
  return {
    dieValue,
    rowIndex: matchedIdx,
    rollLabel: row.roll,
    result: row.result,
  };
}
