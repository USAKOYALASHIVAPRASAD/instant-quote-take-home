"""Loads the pricing catalogue from catalogue.json.

All the numbers live in the json file so they can be changed without
touching code. Money values are parsed as Decimal straight from the strings.
"""
import json
from dataclasses import dataclass
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

CATALOGUE_FILE = Path(__file__).parent / "catalogue.json"


@dataclass(frozen=True)
class Material:
    code: str
    name: str
    cost_per_cm3: Decimal


@dataclass(frozen=True)
class DiscountTier:
    min_quantity: int
    discount_percent: int


@dataclass(frozen=True)
class LeadTime:
    code: str
    name: str
    multiplier: Decimal
    days: int


@dataclass(frozen=True)
class Catalogue:
    currency: str
    materials: tuple[Material, ...]
    setup_fee: Decimal
    machining_cost: Decimal
    max_length_mm: int
    max_width_mm: int
    max_height_mm: int
    discount_tiers: tuple[DiscountTier, ...]
    lead_times: tuple[LeadTime, ...]

    def material(self, code: str) -> Material | None:
        return next((m for m in self.materials if m.code == code), None)

    def discount_for(self, quantity: int) -> DiscountTier:
        eligible = [t for t in self.discount_tiers if t.min_quantity <= quantity]
        return max(eligible, key=lambda t: t.min_quantity)

    def next_tier(self, quantity: int) -> DiscountTier | None:
        later = [t for t in self.discount_tiers if t.min_quantity > quantity]
        return min(later, key=lambda t: t.min_quantity) if later else None


def parse_catalogue(raw: dict) -> Catalogue:
    machining = raw["machining"]
    size = machining["maxSizeMm"]
    return Catalogue(
        currency=raw["currency"],
        materials=tuple(
            Material(m["code"], m["name"], Decimal(m["costPerCm3"]))
            for m in raw["materials"]
        ),
        setup_fee=Decimal(machining["setupFee"]),
        machining_cost=Decimal(machining["machiningCost"]),
        max_length_mm=size["length"],
        max_width_mm=size["width"],
        max_height_mm=size["height"],
        discount_tiers=tuple(
            DiscountTier(t["minQuantity"], t["discountPercent"])
            for t in raw["quantityDiscounts"]
        ),
        lead_times=tuple(
            LeadTime(l["code"], l["name"], Decimal(l["multiplier"]), l["days"])
            for l in raw["leadTimes"]
        ),
    )


@lru_cache(maxsize=1)
def load_catalogue() -> Catalogue:
    with open(CATALOGUE_FILE, encoding="utf-8") as f:
        return parse_catalogue(json.load(f))
