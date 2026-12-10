import { Catalogue, LeadTimeQuote, Quote } from './models';

export const catalogue: Catalogue = {
  currency: 'USD',
  materials: [
    { code: 'aluminium-6061', name: 'Aluminium 6061', costPerCm3: '0.12' },
    { code: 'pom', name: 'POM (Delrin)', costPerCm3: '0.06' },
  ],
  leadTimes: [
    { code: 'economy', name: 'Economy', multiplier: '0.9', days: 10 },
    { code: 'standard', name: 'Standard', multiplier: '1.0', days: 5 },
    { code: 'expedited', name: 'Expedited', multiplier: '1.5', days: 2 },
  ],
  quantityDiscounts: [
    { minQuantity: 1, discountPercent: 0 },
    { minQuantity: 10, discountPercent: 10 },
    { minQuantity: 100, discountPercent: 20 },
  ],
  maxSizeMm: { length: 400, width: 400, height: 150 },
  maxQuantity: 100000,
};

function option(leadTime: string, name: string, total: string, unit: string, days: number, date: string): LeadTimeQuote {
  return {
    leadTime,
    name,
    deliveryDays: days,
    estimatedDelivery: date,
    lines: [
      { code: 'material', label: 'Material (Aluminium 6061)', amount: '120.00' },
      { code: 'machining', label: 'CNC machining', amount: '200.00' },
      { code: 'discount', label: 'Quantity discount (10%)', amount: '-32.00' },
      { code: 'setup', label: 'Setup fee', amount: '50.00' },
      { code: 'leadTime', label: `${name} lead time`, amount: '0.00' },
    ],
    subtotal: '338.00',
    total,
    unitPrice: unit,
  };
}

// the worked example from the brief: 50 x 40 x 20, qty 25
export function quote(total = '338.00', quantity = 25): Quote {
  return {
    currency: 'USD',
    quantity,
    volumeCm3: '40',
    options: [
      option('economy', 'Economy', '304.20', '12.17', 10, '2026-12-20'),
      option('standard', 'Standard', total, '13.52', 5, '2026-12-15'),
      option('expedited', 'Expedited', '507.00', '20.28', 2, '2026-12-12'),
    ],
    priceBreak: null,
  };
}
