import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TitleCasePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, Subject, catchError, map, merge, of, startWith, switchMap, tap, timer } from 'rxjs';
import { Breakdown } from './breakdown';
import { LeadTimeOptions } from './lead-time-options';
import { ApiErrorBody, Catalogue, Quote, QuoteRequest } from './models';
import { QuoteApi } from './quote-api';
import { atMost, maxTwoDecimals, positive, wholeNumber } from './validators';
import { formatMoney } from './format';

export const DEBOUNCE_MS = 400;
const DEFAULT_LEAD_TIME = 'standard';

type Outcome =
  | { kind: 'invalid' }
  | { kind: 'quote'; quote: Quote }
  | { kind: 'rejected'; fields: { field: string; message: string }[] }
  | { kind: 'failed' };

@Component({
  selector: 'app-quote-page',
  imports: [ReactiveFormsModule, TitleCasePipe, LeadTimeOptions, Breakdown],
  templateUrl: './quote-page.html',
  styleUrl: './quote-page.css',
})
export class QuotePage {
  private api = inject(QuoteApi);
  private destroyRef = inject(DestroyRef);

  readonly dims = ['length', 'width', 'height'] as const;

  catalogue = signal<Catalogue | null>(null);
  catalogueError = signal(false);
  quote = signal<Quote | null>(null);
  loading = signal(false);
  requestError = signal<string | null>(null);
  selectedLeadTime = signal(DEFAULT_LEAD_TIME);

  form = new FormGroup({
    material: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    quantity: new FormControl<number | null>(1, {
      validators: [
        Validators.required,
        wholeNumber(),
        positive(),
        atMost(() => this.catalogue()?.maxQuantity ?? null),
      ],
    }),
    dimensionsMm: new FormGroup({
      length: this.dimension('length'),
      width: this.dimension('width'),
      height: this.dimension('height'),
    }),
  });

  selectedOption = computed(() => {
    const q = this.quote();
    return q?.options.find((o) => o.leadTime === this.selectedLeadTime()) ?? q?.options[0] ?? null;
  });

  // the "order a few more and save" hint, for the lead time that's currently selected
  nudge = computed(() => {
    const q = this.quote();
    const sel = this.selectedOption();
    if (!q?.priceBreak || !sel) return null;
    const option = q.priceBreak.options.find((o) => o.leadTime === sel.leadTime);
    if (!option) return null;
    return {
      quantity: q.priceBreak.quantity,
      unitPrice: formatMoney(option.unitPrice, q.currency),
      savingPercent: option.savingPercent,
    };
  });

  private retry$ = new Subject<void>();

  constructor() {
    this.loadCatalogue();
  }

  private dimension(name: 'length' | 'width' | 'height') {
    return new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        positive(),
        maxTwoDecimals(),
        atMost(() => this.catalogue()?.maxSizeMm[name] ?? null),
      ],
    });
  }

  loadCatalogue() {
    this.catalogueError.set(false);
    this.api.getCatalogue().subscribe({
      next: (c) => {
        this.catalogue.set(c);
        this.restoreFromUrl(c);
        this.startPricing();
      },
      error: () => this.catalogueError.set(true),
    });
  }

  private pricingStarted = false;

  private startPricing() {
    if (this.pricingStarted) return;
    this.pricingStarted = true;

    merge(this.form.valueChanges, this.retry$)
      .pipe(
        startWith(null),
        tap(() => this.onEdit()),
        // switchMap on both levels: a newer edit throws away the pending timer
        // and cancels the request that is still in flight, so an old answer can never land
        switchMap(() => timer(DEBOUNCE_MS).pipe(switchMap(() => this.requestQuote()))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => this.show(outcome));
  }

  private onEdit() {
    this.requestError.set(null);
    if (this.form.invalid) {
      // nothing sensible to price, don't keep showing the old numbers
      this.quote.set(null);
      this.loading.set(false);
    } else {
      this.loading.set(true);
    }
    this.syncUrl();
  }

  private requestQuote(): Observable<Outcome> {
    if (this.form.invalid) return of({ kind: 'invalid' });
    const v = this.form.getRawValue();
    const body: QuoteRequest = {
      material: v.material,
      quantity: v.quantity!,
      dimensionsMm: { length: v.dimensionsMm.length!, width: v.dimensionsMm.width!, height: v.dimensionsMm.height! },
    };
    return this.api.createQuote(body).pipe(
      map((quote): Outcome => ({ kind: 'quote', quote })),
      catchError((err: HttpErrorResponse) => {
        const body = err.error as ApiErrorBody | null;
        if (err.status === 422 && body?.error?.fields?.length) {
          return of<Outcome>({ kind: 'rejected', fields: body.error.fields });
        }
        return of<Outcome>({ kind: 'failed' });
      }),
    );
  }

  private show(outcome: Outcome) {
    this.loading.set(false);
    switch (outcome.kind) {
      case 'quote':
        this.quote.set(outcome.quote);
        break;
      case 'invalid':
        this.quote.set(null);
        break;
      case 'rejected':
        this.quote.set(null);
        this.applyServerErrors(outcome.fields);
        break;
      case 'failed':
        this.requestError.set("We couldn't get a price just now. Please check your connection and try again.");
        break;
    }
  }

  private applyServerErrors(fields: { field: string; message: string }[]) {
    const unmatched: string[] = [];
    for (const f of fields) {
      const control = this.form.get(f.field);
      if (control) {
        control.setErrors({ server: f.message });
        control.markAsTouched();
      } else {
        unmatched.push(f.message);
      }
    }
    if (unmatched.length) this.requestError.set(unmatched.join(' '));
  }

  retry() {
    this.retry$.next();
  }

  selectLeadTime(code: string) {
    this.selectedLeadTime.set(code);
    this.syncUrl();
  }

  applyNudge(quantity: number) {
    this.form.controls.quantity.setValue(quantity);
  }

  // --- validation messages ---

  showError(path: string): boolean {
    const c = this.form.get(path);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  messageFor(path: string): string {
    const c = this.form.get(path);
    if (!c || !this.showError(path)) return '';
    const e = c.errors ?? {};
    const label = path.split('.').pop()!;
    const name = label.charAt(0).toUpperCase() + label.slice(1);
    if (e['server']) return e['server'];
    if (e['required']) return path === 'material' ? 'Choose a material.' : `${name} is required.`;
    if (e['whole']) return 'Quantity must be a whole number.';
    if (e['positive']) return `${name} must be more than 0.`;
    if (e['decimals']) return `${name} can have at most 2 decimal places.`;
    if (e['max']) {
      const unit = path === 'quantity' ? '' : ' mm';
      return `${name} can be at most ${e['max'].limit}${unit}.`;
    }
    return 'This value is not valid.';
  }

  // --- keep the form in the address bar so a refresh or shared link brings it back ---

  private syncUrl() {
    const v = this.form.getRawValue();
    const params = new URLSearchParams();
    const add = (key: string, value: unknown) => {
      if (value !== null && value !== undefined && value !== '') params.set(key, String(value));
    };
    add('material', v.material);
    add('qty', v.quantity);
    add('l', v.dimensionsMm.length);
    add('w', v.dimensionsMm.width);
    add('h', v.dimensionsMm.height);
    add('lead', this.selectedLeadTime());
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`);
  }

  private restoreFromUrl(c: Catalogue) {
    const params = new URLSearchParams(window.location.search);
    const num = (key: string) => {
      const raw = params.get(key);
      return raw !== null && raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : null;
    };

    const material = params.get('material');
    const known = c.materials.some((m) => m.code === material);
    const lead = params.get('lead');

    this.form.setValue({
      material: known ? material! : (c.materials[0]?.code ?? ''),
      quantity: num('qty') ?? 1,
      dimensionsMm: { length: num('l'), width: num('w'), height: num('h') },
    });
    if (lead && c.leadTimes.some((l) => l.code === lead)) this.selectedLeadTime.set(lead);
    // limits come from the catalogue, so check again now that it's here
    this.form.updateValueAndValidity();
  }
}
