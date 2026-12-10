import { Component } from '@angular/core';
import { QuotePage } from './quote/quote-page';

@Component({
  selector: 'app-root',
  imports: [QuotePage],
  template: `
    <header class="top">
      <h1>Instant quote</h1>
      <p>CNC machined parts. Pick a material, enter the size and quantity, and see the price.</p>
    </header>
    <app-quote-page />
  `,
})
export class App {}
