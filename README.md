# Instant quote for CNC parts

Small take-home project: a FastAPI service that prices a machined part, and an Angular form that shows the price for each lead time while you type.

```
backend/    FastAPI + pytest
frontend/   Angular + vitest
```

## What you need

- Python 3.11 or newer
- Node 22.22+ (or 24). Angular 22 refuses older Node versions. Note: the team is on Angular 15 in production, I went with the current version because the brief said that was fine.

## Run the API

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Docs page for poking at it: http://localhost:8000/docs

Tests:

```bash
pytest
```

## Run the front end

In a second terminal (API must be running on 8000):

```bash
cd frontend
npm install
npm start
```

Open http://localhost:4200. The dev server proxies `/api` to port 8000 (see `proxy.conf.json`), so there's no CORS setup.

Tests and a production build:

```bash
npm test -- --watch=false
npm run build
```

## API

`GET /api/catalogue` returns materials, lead times, discount tiers, max part size and max quantity.

`POST /api/quotes`

```json
{ "material": "aluminium-6061", "quantity": 25, "dimensionsMm": { "length": 50, "width": 40, "height": 20 } }
```

Returns one entry per lead time with the line items, subtotal, total, unit price and delivery date, plus an optional `priceBreak` when the next discount tier is close. Money is sent as strings (`"338.00"`).

Anything wrong with the input comes back as 422 in one shape:

```json
{ "error": { "code": "validation_error", "message": "...", "fields": [ { "field": "dimensionsMm.length", "message": "Max length is 400 mm, got 500 mm." } ] } }
```

`field` matches the path in the request body, which is how the form knows which input to put the message under.

## Where the prices come from

All the numbers are in `backend/app/catalogue.json`. Change a rate or a tier there and restart. The rules that use them are in `backend/app/pricing.py`, which has no web code in it.

## How I approached it

**Money.** Everything is `Decimal`, parsed from strings, never float. Each line on the breakdown is rounded to cents (half up) when it's calculated, and totals are sums of those rounded lines, so what's on screen always adds up. Unit price is total / quantity rounded to cents. For the example in the brief this gives 338.00 and 13.52, as expected. The lead time multiplier is applied to the whole subtotal (including the setup fee) and shown as its own line.

**What the front end knows.** Not much. It never calculates a price, it only formats the strings the API sends. It does some quick checks (required, positive, whole quantity, max size) so you get a message without waiting, but the max values come from `/api/catalogue` rather than being copied into the Angular code, and the API checks everything again. If the API rejects a field, the message shows up under that field.

**Typing, waiting, failing.** Edits go through a 400 ms timer, then one request. A newer edit throws away the timer and cancels the request in flight (`switchMap`), so an old answer can't overwrite a newer one. While a new price loads, the old one is greyed out with an "Updating price" note. If the form turns invalid the price is removed instead of left on screen. A failed request shows a message with a retry button.

**Refresh / sharing.** The form values and the selected lead time are kept in the query string (`?material=pom&qty=12&l=10&w=20&h=30&lead=standard`), so a refresh or a copied link brings back the same price.

**Price break hint.** If the quantity is within 20% of the next tier's quantity, the API includes what the unit price would be at that tier and the form shows "Order 10 and pay 16.52 per part (save 10%)" with a button that sets the quantity.

## Assumptions

- Volume is the bounding box, length x width x height in mm divided by 1000 to get cm3.
- The quantity discount applies to material and machining, not the setup fee ("applied to the per-part costs").
- The setup fee is charged once and also gets the lead time multiplier. The brief doesn't say either way.
- Delivery dates count calendar days from today (server date), weekends included.
- Dimensions can have decimals up to 2 places. Quantity must be a whole number, at most 100,000 (a number I picked).
- A part exactly at the max size (400 x 400 x 150) is accepted. Orientation isn't considered, so 150 x 400 x 400 is rejected.
- The price break hint percentage is the drop in unit price (setup fee included), so it can differ a bit from the tier's discount.
- Validation problems that pydantic catches (wrong type, zero, missing) stop the request before the max size check runs, so someone can get a second round of messages after fixing the first.

## Trade-offs

- Money as strings keeps it exact but the front end has to parse them to format. It's only for display.
- The catalogue is a json file read once per process. Fine for fixed data, would need a reload or a real store otherwise.
- The price break nudge costs the API a few extra price calculations per request. It's cheap here.
- I didn't check in a real browser on a phone beyond the CSS breakpoints. Layout switches to one column under 760px.

## With more time

- Browser tests (Playwright) for the whole flow with the real API.
- A contract test so the Angular models can't drift from the API schema (generate types from the OpenAPI doc).
- Working-day delivery dates, and a note when the cut-off for same-day dispatch has passed.
- Rate limiting and a cache for identical quote requests.
- Accessibility pass with a screen reader on the radio-style lead time cards.
