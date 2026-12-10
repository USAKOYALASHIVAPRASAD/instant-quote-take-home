import { Component, input, output } from '@angular/core';
import { LeadTimeQuote } from './models';
import { formatDate, formatMoney } from './format';

@Component({
  selector: 'app-lead-time-options',
  template: `
    <div class="options" role="radiogroup" aria-label="Lead time">
      @for (o of options(); track o.leadTime) {
        <button
          type="button"
          role="radio"
          class="option"
          [class.selected]="o.leadTime === selected()"
          [attr.aria-checked]="o.leadTime === selected()"
          (click)="pick.emit(o.leadTime)"
        >
          <span class="name">{{ o.name }}</span>
          <span class="total">{{ money(o.total) }}</span>
          <span class="unit">{{ money(o.unitPrice) }} per part</span>
          <span class="date">Arrives {{ date(o.estimatedDelivery) }}</span>
          <span class="days">{{ o.deliveryDays }} days</span>
        </button>
      }
    </div>
  `,
  styles: `
    .options { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; }
    .option {
      display: flex; flex-direction: column; gap: 0.2rem; text-align: left;
      padding: 0.8rem; border: 2px solid #cfd4dc; border-radius: 8px; background: #fff;
      font: inherit; cursor: pointer;
    }
    .option:hover { border-color: #7b8aa5; }
    .option.selected { border-color: #1b5fd1; background: #f0f5ff; }
    .name { font-weight: 600; }
    .total { font-size: 1.4rem; font-weight: 700; }
    .unit, .date, .days { font-size: 0.85rem; color: #4a5568; }
    @media (max-width: 640px) { .options { grid-template-columns: 1fr; } }
  `,
})
export class LeadTimeOptions {
  options = input.required<LeadTimeQuote[]>();
  selected = input.required<string>();
  currency = input('USD');
  pick = output<string>();

  money(v: string) {
    return formatMoney(v, this.currency());
  }
  date(v: string) {
    return formatDate(v);
  }
}
