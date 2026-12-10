"""Pricing rules. Pure functions, no web code in here.

Money handling:
  * everything is Decimal, never float
  * every amount shown on the breakdown is rounded to cents (ROUND_HALF_UP)
    at the moment it is produced, and the totals are sums of those rounded
    lines, so the numbers on screen always add up
  * unit price = total / quantity, rounded once more at the end
"""
import math
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from .catalogue import Catalogue, LeadTime
from .errors import FieldError, QuoteValidationError

CENT = Decimal("0.01")
MAX_QUANTITY = 100_000
# a "close" next tier means we are within this share of the tier's quantity
NUDGE_WINDOW = Decimal("0.2")


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class PartConfig:
    material: str
    quantity: int
    length_mm: Decimal
    width_mm: Decimal
    height_mm: Decimal


@dataclass(frozen=True)
class Line:
    code: str
    label: str
    amount: Decimal


@dataclass(frozen=True)
class LeadTimeQuote:
    lead_time: LeadTime
    estimated_delivery: date
    lines: tuple[Line, ...]
    subtotal: Decimal
    total: Decimal
    unit_price: Decimal


@dataclass(frozen=True)
class PriceBreakOption:
    lead_time: str
    unit_price: Decimal
    saving_percent: Decimal


@dataclass(frozen=True)
class PriceBreak:
    quantity: int
    discount_percent: int
    options: tuple[PriceBreakOption, ...]


@dataclass(frozen=True)
class Quote:
    quantity: int
    volume_cm3: Decimal
    options: tuple[LeadTimeQuote, ...]
    price_break: PriceBreak | None


def validate(config: PartConfig, catalogue: Catalogue) -> None:
    problems: list[FieldError] = []

    if catalogue.material(config.material) is None:
        problems.append(FieldError("material", f"Unknown material '{config.material}'."))

    if config.quantity > MAX_QUANTITY:
        problems.append(FieldError("quantity", f"Quantity can't be more than {MAX_QUANTITY:,}."))

    limits = [
        ("length", config.length_mm, catalogue.max_length_mm),
        ("width", config.width_mm, catalogue.max_width_mm),
        ("height", config.height_mm, catalogue.max_height_mm),
    ]
    for name, value, limit in limits:
        if value > limit:
            problems.append(
                FieldError(f"dimensionsMm.{name}", f"Max {name} is {limit} mm, got {value.normalize():f} mm.")
            )

    if problems:
        raise QuoteValidationError(problems)


def volume_cm3(config: PartConfig) -> Decimal:
    return config.length_mm * config.width_mm * config.height_mm / Decimal(1000)


def _price_for(config: PartConfig, catalogue: Catalogue, lead_time: LeadTime, today: date) -> LeadTimeQuote:
    material = catalogue.material(config.material)
    tier = catalogue.discount_for(config.quantity)
    qty = Decimal(config.quantity)

    material_cost = money(volume_cm3(config) * material.cost_per_cm3 * qty)
    machining = money(catalogue.machining_cost * qty)
    discount = -money((material_cost + machining) * tier.discount_percent / 100)
    setup = money(catalogue.setup_fee)

    subtotal = material_cost + machining + discount + setup
    total = money(subtotal * lead_time.multiplier)
    lead_adjustment = total - subtotal

    lines = [
        Line("material", f"Material ({material.name})", material_cost),
        Line("machining", "CNC machining", machining),
    ]
    if tier.discount_percent:
        lines.append(Line("discount", f"Quantity discount ({tier.discount_percent}%)", discount))
    lines.append(Line("setup", "Setup fee", setup))
    lines.append(Line("leadTime", f"{lead_time.name} lead time (x{lead_time.multiplier.normalize():f})", lead_adjustment))

    return LeadTimeQuote(
        lead_time=lead_time,
        estimated_delivery=today + timedelta(days=lead_time.days),
        lines=tuple(lines),
        subtotal=subtotal,
        total=total,
        unit_price=money(total / qty),
    )


def _price_break(config: PartConfig, catalogue: Catalogue, current: tuple[LeadTimeQuote, ...], today: date):
    tier = catalogue.next_tier(config.quantity)
    if tier is None:
        return None
    missing = tier.min_quantity - config.quantity
    if missing > math.ceil(tier.min_quantity * NUDGE_WINDOW):
        return None

    bigger = PartConfig(config.material, tier.min_quantity, config.length_mm, config.width_mm, config.height_mm)
    options = []
    for now in current:
        later = _price_for(bigger, catalogue, now.lead_time, today)
        saving = (now.unit_price - later.unit_price) / now.unit_price * 100
        options.append(
            PriceBreakOption(now.lead_time.code, later.unit_price, saving.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        )
    return PriceBreak(tier.min_quantity, tier.discount_percent, tuple(options))


def build_quote(config: PartConfig, catalogue: Catalogue, today: date | None = None) -> Quote:
    today = today or date.today()
    validate(config, catalogue)
    options = tuple(_price_for(config, catalogue, lt, today) for lt in catalogue.lead_times)
    return Quote(
        quantity=config.quantity,
        volume_cm3=volume_cm3(config).normalize(),
        options=options,
        price_break=_price_break(config, catalogue, options, today),
    )
