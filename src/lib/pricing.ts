export interface PriceTiers {
  daily_price: number;
  weekly_price: number | null;
  monthly_price: number | null;
  deposit_amount: number;
}

/**
 * Client-side ESTIMATE that mirrors public.calc_rental_price(). The database remains the source of
 * truth: the booking stores the price it calculates, never a price sent from the browser.
 */
export function estimateRental(t: PriceTiers, days: number) {
  if (days <= 0) return null;
  let rest = days;
  let total = 0;
  if (t.monthly_price && rest >= 30) { total += Math.floor(rest / 30) * t.monthly_price; rest %= 30; }
  if (t.weekly_price && rest >= 7) { total += Math.floor(rest / 7) * t.weekly_price; rest %= 7; }
  total += rest * t.daily_price;
  total = Math.min(total, days * t.daily_price);
  return { subtotal: total, deposit: t.deposit_amount, total: total + t.deposit_amount, perDay: Math.round(total / days) };
}
