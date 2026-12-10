import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEBOUNCE_MS, QuotePage } from './quote-page';
import { catalogue, quote } from './test-data';

describe('QuotePage', () => {
  let fixture: ComponentFixture<QuotePage>;
  let http: HttpTestingController;
  let el: HTMLElement;

  async function create(search = '') {
    window.history.replaceState({}, '', '/' + search);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(QuotePage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne('/api/catalogue').flush(catalogue);
    fixture.detectChanges();
  }

  function type(id: string, value: string) {
    const input = el.querySelector<HTMLInputElement>('#' + id)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function fillValid(qty = '25') {
    type('length', '50');
    type('width', '40');
    type('height', '20');
    type('quantity', qty);
  }

  function wait(ms = DEBOUNCE_MS) {
    vi.advanceTimersByTime(ms);
    fixture.detectChanges();
  }

  function quoteRequests(): TestRequest[] {
    return http.match((r) => r.url === '/api/quotes');
  }

  const text = () => el.textContent ?? '';

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    http.verify();
    window.history.replaceState({}, '', '/');
  });

  it('lists the materials from the catalogue', async () => {
    await create();
    const options = Array.from(el.querySelectorAll('#material option')).map((o) => o.textContent);
    expect(options).toEqual(['Aluminium 6061', 'POM (Delrin)']);
  });

  it('does not ask for a price until the form is valid', async () => {
    await create();
    wait();
    expect(quoteRequests()).toHaveLength(0);
    expect(text()).toContain('Fill in the material');
  });

  it('sends one request after typing stops, not one per keystroke', async () => {
    await create();
    type('length', '5');
    type('length', '50');
    type('width', '40');
    type('height', '20');
    wait(DEBOUNCE_MS - 50);
    expect(quoteRequests()).toHaveLength(0);

    wait(100);
    const reqs = quoteRequests();
    expect(reqs).toHaveLength(1);
    expect(reqs[0].request.body).toEqual({
      material: 'aluminium-6061',
      quantity: 1,
      dimensionsMm: { length: 50, width: 40, height: 20 },
    });
    reqs[0].flush(quote());
  });

  it('shows the three lead times side by side with total, unit price and date', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush(quote());
    fixture.detectChanges();

    const cards = el.querySelectorAll('app-lead-time-options .option');
    expect(cards).toHaveLength(3);
    const standard = cards[1].textContent!;
    expect(standard).toContain('$338.00');
    expect(standard).toContain('$13.52 per part');
    expect(standard).toContain('Tue 15 Dec');
  });

  it('shows the breakdown of the selected option and switches when another is picked', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush(quote());
    fixture.detectChanges();

    const breakdown = () => el.querySelector('app-breakdown')!.textContent!;
    expect(breakdown()).toContain('Standard price breakdown');
    expect(breakdown()).toContain('Setup fee');
    expect(breakdown()).toContain('-$32.00');

    el.querySelectorAll<HTMLButtonElement>('.option')[2].click();
    fixture.detectChanges();
    expect(breakdown()).toContain('Expedited price breakdown');
  });

  it('cancels the old request and only shows the answer for the latest values', async () => {
    await create();
    fillValid('25');
    wait();
    const [first] = quoteRequests();
    expect(first.request.body.quantity).toBe(25);

    // edit again before the first answer is back
    type('quantity', '30');
    wait();
    expect(first.cancelled).toBe(true);

    const [second] = quoteRequests();
    expect(second.request.body.quantity).toBe(30);
    second.flush(quote('400.00', 30));
    fixture.detectChanges();

    expect(text()).toContain('$400.00');
    expect(text()).not.toContain('$338.00');
  });

  it('fades the old price while a new one is loading', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush(quote());
    fixture.detectChanges();
    expect(el.querySelector('.stale')).toBeNull();

    type('quantity', '26');
    expect(el.querySelector('.stale')).not.toBeNull();
    expect(text()).toContain('Updating price');
  });

  it('clears the price and shows messages when a value becomes invalid', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush(quote());
    fixture.detectChanges();

    type('length', '0');
    wait();
    expect(quoteRequests()).toHaveLength(0);
    expect(el.querySelector('app-lead-time-options')).toBeNull();
    expect(text()).toContain('Length must be more than 0.');
  });

  it.each([
    ['length', '401', 'Length can be at most 400 mm.'],
    ['height', '151', 'Height can be at most 150 mm.'],
    ['width', '1.234', 'Width can have at most 2 decimal places.'],
    ['quantity', '2.5', 'Quantity must be a whole number.'],
    ['quantity', '0', 'Quantity must be more than 0.'],
    ['quantity', '', 'Quantity is required.'],
  ])('client-side message for %s = "%s"', async (field, value, message) => {
    await create();
    type(field, value);
    expect(text()).toContain(message);
  });

  it('puts an error from the API next to the field it is about', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush(
      {
        error: {
          code: 'validation_error',
          message: 'Some of the values are not valid.',
          fields: [{ field: 'dimensionsMm.width', message: 'Max width is 400 mm, got 40 mm.' }],
        },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    fixture.detectChanges();

    const widthField = el.querySelector('#width')!.parentElement!;
    expect(widthField.textContent).toContain('Max width is 400 mm');
    const lengthField = el.querySelector('#length')!.parentElement!;
    expect(lengthField.textContent).not.toContain('Max');
  });

  it('shows a retry option when the server is unreachable, and retries', async () => {
    await create();
    fillValid();
    wait();
    quoteRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(text()).toContain("couldn't get a price");

    el.querySelector<HTMLButtonElement>('.banner button')!.click();
    wait();
    const retry = quoteRequests();
    expect(retry).toHaveLength(1);
    retry[0].flush(quote());
    fixture.detectChanges();
    expect(text()).not.toContain("couldn't get a price");
    expect(text()).toContain('$338.00');
  });

  it('offers a way to reload when the catalogue fails to load', async () => {
    window.history.replaceState({}, '', '/');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(QuotePage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne('/api/catalogue').flush('x', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(text()).toContain("Couldn't load the material list");

    el.querySelector<HTMLButtonElement>('.banner button')!.click();
    http.expectOne('/api/catalogue').flush(catalogue);
    fixture.detectChanges();
    expect(el.querySelectorAll('#material option')).toHaveLength(2);
  });

  it('suggests the next discount tier and applies it on click', async () => {
    await create();
    fillValid('9');
    wait();
    const q = quote('165.20', 9);
    q.priceBreak = {
      quantity: 10,
      discountPercent: 10,
      options: [
        { leadTime: 'economy', unitPrice: '14.87', savingPercent: 10 },
        { leadTime: 'standard', unitPrice: '16.52', savingPercent: 10 },
        { leadTime: 'expedited', unitPrice: '24.78', savingPercent: 10 },
      ],
    };
    quoteRequests()[0].flush(q);
    fixture.detectChanges();

    expect(el.querySelector('.nudge')!.textContent).toContain('Order 10 and pay $16.52 per part (save 10%)');

    el.querySelector<HTMLButtonElement>('.nudge button')!.click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#quantity')!.value).toBe('10');
    wait();
    expect(quoteRequests()[0].request.body.quantity).toBe(10);
  });

  it('puts the form in the address bar', async () => {
    await create();
    fillValid('25');
    wait();
    quoteRequests()[0].flush(quote());
    expect(window.location.search).toBe('?material=aluminium-6061&qty=25&l=50&w=40&h=20&lead=standard');
  });

  it('restores the form and price from the address bar', async () => {
    await create('?material=pom&qty=12&l=10&w=20&h=30&lead=expedited');
    expect(el.querySelector<HTMLSelectElement>('#material')!.value).toBe('pom');
    expect(el.querySelector<HTMLInputElement>('#quantity')!.value).toBe('12');
    expect(el.querySelector<HTMLInputElement>('#width')!.value).toBe('20');

    wait();
    const [req] = quoteRequests();
    expect(req.request.body).toEqual({ material: 'pom', quantity: 12, dimensionsMm: { length: 10, width: 20, height: 30 } });
    req.flush(quote());
    fixture.detectChanges();
    expect(el.querySelector('app-breakdown')!.textContent).toContain('Expedited');
  });

  it('ignores junk in the address bar', async () => {
    await create('?material=gold&qty=abc&l=-&w=&h=x&lead=warp');
    expect(el.querySelector<HTMLSelectElement>('#material')!.value).toBe('aluminium-6061');
    expect(el.querySelector<HTMLInputElement>('#quantity')!.value).toBe('1');
    wait();
    expect(quoteRequests()).toHaveLength(0);
  });
});
