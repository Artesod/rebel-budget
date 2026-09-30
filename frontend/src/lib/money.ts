const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Whole dollars for readouts; cents only when the amount has them. */
export const formatMoney = (amount: number) =>
  Number.isInteger(Math.round(amount * 100) / 100) ? whole.format(amount) : exact.format(amount);

export const formatMoneyExact = (amount: number) => exact.format(amount);

/** Matches the backend's weekly-budget ceiling; larger amounts are almost always typos. */
export const MAX_AMOUNT = 1_000_000;

export const parseAmount = (raw: string): number | null => {
  const value = Number(raw.replace(/[$,\s]/g, ''));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
};
