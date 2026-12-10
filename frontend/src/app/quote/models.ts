export interface Material {
  code: string;
  name: string;
  costPerCm3: string;
}

export interface LeadTimeInfo {
  code: string;
  name: string;
  multiplier: string;
  days: number;
}

export interface Catalogue {
  currency: string;
  materials: Material[];
  leadTimes: LeadTimeInfo[];
  quantityDiscounts: { minQuantity: number; discountPercent: number }[];
  maxSizeMm: { length: number; width: number; height: number };
  maxQuantity: number;
}

export interface QuoteRequest {
  material: string;
  quantity: number;
  dimensionsMm: { length: number; width: number; height: number };
}

export interface QuoteLine {
  code: string;
  label: string;
  amount: string;
}

export interface LeadTimeQuote {
  leadTime: string;
  name: string;
  deliveryDays: number;
  estimatedDelivery: string; // yyyy-mm-dd
  lines: QuoteLine[];
  subtotal: string;
  total: string;
  unitPrice: string;
}

export interface PriceBreak {
  quantity: number;
  discountPercent: number;
  options: { leadTime: string; unitPrice: string; savingPercent: number }[];
}

export interface Quote {
  currency: string;
  quantity: number;
  volumeCm3: string;
  options: LeadTimeQuote[];
  priceBreak: PriceBreak | null;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields: ApiFieldError[] };
}
