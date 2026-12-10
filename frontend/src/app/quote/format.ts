// Amounts come from the API as strings like "338.00". The front end only formats them,
// it never does arithmetic on money.
export function formatMoney(amount: string, currency = 'USD'): string {
  const value = Number(amount);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
}

// "2026-12-15" -> "Tue 15 Dec". Built from the parts so the timezone can't shift the day.
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
