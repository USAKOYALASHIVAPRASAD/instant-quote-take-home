"""Request / response models. Money goes out as strings like "338.00"."""
from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# --- request ---

Dimension = Annotated[Decimal, Field(gt=0, allow_inf_nan=False, max_digits=9, decimal_places=2)]


class DimensionsMm(CamelModel):
    length: Dimension
    width: Dimension
    height: Dimension


class QuoteRequest(CamelModel):
    material: str = Field(min_length=1)
    quantity: int = Field(ge=1)
    dimensions_mm: DimensionsMm


# --- catalogue response ---

class MaterialOut(CamelModel):
    code: str
    name: str
    cost_per_cm3: str


class LeadTimeOut(CamelModel):
    code: str
    name: str
    multiplier: str
    days: int


class DiscountOut(CamelModel):
    min_quantity: int
    discount_percent: int


class MaxSizeOut(CamelModel):
    length: int
    width: int
    height: int


class CatalogueResponse(CamelModel):
    currency: str
    materials: list[MaterialOut]
    lead_times: list[LeadTimeOut]
    quantity_discounts: list[DiscountOut]
    max_size_mm: MaxSizeOut
    max_quantity: int


# --- quote response ---

class LineOut(CamelModel):
    code: str
    label: str
    amount: str


class LeadTimeQuoteOut(CamelModel):
    lead_time: str
    name: str
    delivery_days: int
    estimated_delivery: date
    lines: list[LineOut]
    subtotal: str
    total: str
    unit_price: str


class PriceBreakOptionOut(CamelModel):
    lead_time: str
    unit_price: str
    saving_percent: int


class PriceBreakOut(CamelModel):
    quantity: int
    discount_percent: int
    options: list[PriceBreakOptionOut]


class QuoteResponse(CamelModel):
    currency: str
    quantity: int
    volume_cm3: str
    options: list[LeadTimeQuoteOut]
    price_break: PriceBreakOut | None
