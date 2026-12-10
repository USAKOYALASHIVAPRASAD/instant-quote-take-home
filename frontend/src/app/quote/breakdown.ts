import { Component, input } from '@angular/core';
import { LeadTimeQuote } from './models';
import { formatMoney } from './format';

@Component({
  selector: 'app-breakdown',
  template: `
    <h3>{{ option().name }} price breakdown</h3>
    <table>
      <tbody>
        @for (line of option().lines; track line.code) {
          <tr>
            <td>{{ line.label }}</td>
            <td class="amount">{{ money(line.amount) }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="total">
          <th scope="row">Total</th>
          <td class="amount">{{ money(option().total) }}</td>
        </tr>
        <tr>
          <th scope="row">Per part ({{ quantity() }})</th>
          <td class="amount">{{ money(option().unitPrice) }}</td>
        </tr>
      </tfoot>
    </table>
  `,
  styles: `
    h3 { margin: 0 0 0.5rem; font-size: 1.05rem; }
    table { width: 100%; border-collapse: collapse; }
    td, th { padding: 0.4rem 0; border-bottom: 1px solid #e3e7ee; text-align: left; font-weight: normal; }
    .amount { text-align: right; font-variant-numeric: tabular-nums; }
    .total th, .total td { font-weight: 700; font-size: 1.1rem; }
  `,
})
export class Breakdown {
  option = input.required<LeadTimeQuote>();
  quantity = input.required<number>();
  currency = input('USD');

  money(v: string) {
    return formatMoney(v, this.currency());
  }
}
