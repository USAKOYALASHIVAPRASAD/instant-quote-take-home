from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import pricing
from .catalogue import load_catalogue
from .errors import FieldError, QuoteValidationError, error_body
from .schemas import (
    CatalogueResponse,
    DiscountOut,
    LeadTimeOut,
    LeadTimeQuoteOut,
    LineOut,
    MaterialOut,
    MaxSizeOut,
    PriceBreakOptionOut,
    PriceBreakOut,
    QuoteRequest,
    QuoteResponse,
)

app = FastAPI(title="Instant quote API")

# the Angular dev server runs on another port
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4200"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def _fmt(amount) -> str:
    return f"{amount:.2f}"


def _field_path(loc: tuple) -> str:
    # loc looks like ("body", "dimensionsMm", "length")
    parts = [str(p) for p in loc if p != "body"]
    return ".".join(parts) or "body"


@app.exception_handler(RequestValidationError)
async def on_invalid_request(_: Request, exc: RequestValidationError):
    fields = []
    for err in exc.errors():
        path = _field_path(err["loc"])
        fields.append(FieldError(path, _friendly(err, path)))
    return JSONResponse(
        status_code=422,
        content=error_body("validation_error", "Some of the values are not valid.", fields),
    )


def _friendly(err: dict, path: str) -> str:
    kind = err["type"]
    name = path.split(".")[-1].capitalize()
    if kind == "missing":
        return f"{name} is required."
    if kind in ("greater_than", "greater_than_equal"):
        return f"{name} must be greater than zero." if name != "quantity" else "Quantity must be at least 1."
    if kind in ("int_parsing", "int_from_float", "decimal_parsing", "decimal_type", "int_type"):
        return f"{name} must be a number."
    if kind == "string_too_short":
        return f"{name} is required."
    if kind in ("decimal_max_places", "decimal_max_digits"):
        return f"{name} has too many digits (max 2 decimal places)."
    return err["msg"]


@app.exception_handler(QuoteValidationError)
async def on_quote_error(_: Request, exc: QuoteValidationError):
    return JSONResponse(
        status_code=422,
        content=error_body("validation_error", "Some of the values are not valid.", exc.fields),
    )


@app.get("/api/catalogue", response_model=CatalogueResponse, response_model_by_alias=True)
def get_catalogue():
    c = load_catalogue()
    return CatalogueResponse(
        currency=c.currency,
        materials=[MaterialOut(code=m.code, name=m.name, cost_per_cm3=str(m.cost_per_cm3)) for m in c.materials],
        lead_times=[
            LeadTimeOut(code=l.code, name=l.name, multiplier=str(l.multiplier), days=l.days) for l in c.lead_times
        ],
        quantity_discounts=[
            DiscountOut(min_quantity=t.min_quantity, discount_percent=t.discount_percent) for t in c.discount_tiers
        ],
        max_size_mm=MaxSizeOut(length=c.max_length_mm, width=c.max_width_mm, height=c.max_height_mm),
        max_quantity=pricing.MAX_QUANTITY,
    )


@app.post("/api/quotes", response_model=QuoteResponse, response_model_by_alias=True)
def create_quote(body: QuoteRequest):
    catalogue = load_catalogue()
    config = pricing.PartConfig(
        material=body.material,
        quantity=body.quantity,
        length_mm=body.dimensions_mm.length,
        width_mm=body.dimensions_mm.width,
        height_mm=body.dimensions_mm.height,
    )
    quote = pricing.build_quote(config, catalogue)

    price_break = None
    if quote.price_break:
        pb = quote.price_break
        price_break = PriceBreakOut(
            quantity=pb.quantity,
            discount_percent=pb.discount_percent,
            options=[
                PriceBreakOptionOut(lead_time=o.lead_time, unit_price=_fmt(o.unit_price), saving_percent=int(o.saving_percent))
                for o in pb.options
            ],
        )

    return QuoteResponse(
        currency=catalogue.currency,
        quantity=quote.quantity,
        volume_cm3=f"{quote.volume_cm3:f}",
        options=[
            LeadTimeQuoteOut(
                lead_time=o.lead_time.code,
                name=o.lead_time.name,
                delivery_days=o.lead_time.days,
                estimated_delivery=o.estimated_delivery,
                lines=[LineOut(code=l.code, label=l.label, amount=_fmt(l.amount)) for l in o.lines],
                subtotal=_fmt(o.subtotal),
                total=_fmt(o.total),
                unit_price=_fmt(o.unit_price),
            )
            for o in quote.options
        ],
        price_break=price_break,
    )
