from datetime import date
from decimal import Decimal

import pytest

from app.catalogue import load_catalogue
from app.errors import QuoteValidationError
from app.pricing import PartConfig, build_quote, money

CAT = load_catalogue()
TODAY = date(2026, 1, 5)


def cfg(material="aluminium-6061", qty=25, l=50, w=40, h=20):
    return PartConfig(material, qty, Decimal(l), Decimal(w), Decimal(h))


def option(quote, code):
    return next(o for o in quote.options if o.lead_time.code == code)


def test_worked_example_standard():
    q = build_quote(cfg(), CAT, TODAY)
    std = option(q, "standard")
    amounts = {l.code: l.amount for l in std.lines}
    assert q.volume_cm3 == 40
    assert amounts["material"] == Decimal("120.00")
    assert amounts["machining"] == Decimal("200.00")
    assert amounts["discount"] == Decimal("-32.00")
    assert amounts["setup"] == Decimal("50.00")
    assert std.total == Decimal("338.00")
    assert std.unit_price == Decimal("13.52")


def test_lead_time_multipliers():
    q = build_quote(cfg(), CAT, TODAY)
    assert option(q, "economy").total == Decimal("304.20")
    assert option(q, "expedited").total == Decimal("507.00")


def test_breakdown_lines_add_up_to_total():
    for qty in (1, 7, 25, 99, 150):
        q = build_quote(cfg(qty=qty, l=33, w=17, h=9), CAT, TODAY)
        for o in q.options:
            assert sum(l.amount for l in o.lines) == o.total


def test_delivery_dates():
    q = build_quote(cfg(), CAT, TODAY)
    assert option(q, "economy").estimated_delivery == date(2026, 1, 15)
    assert option(q, "standard").estimated_delivery == date(2026, 1, 10)
    assert option(q, "expedited").estimated_delivery == date(2026, 1, 7)


@pytest.mark.parametrize(
    "qty,pct",
    [(1, 0), (9, 0), (10, 10), (99, 10), (100, 20), (5000, 20)],
)
def test_discount_tier_boundaries(qty, pct):
    assert CAT.discount_for(qty).discount_percent == pct


def test_no_discount_line_under_ten():
    q = build_quote(cfg(qty=9), CAT, TODAY)
    assert "discount" not in {l.code for l in option(q, "standard").lines}


def test_every_material_prices():
    totals = {m.code: option(build_quote(cfg(material=m.code, qty=1), CAT, TODAY), "standard").total for m in CAT.materials}
    # 40 cm3 each, one part: 40 * rate + 8 + 50
    assert totals == {
        "aluminium-6061": Decimal("62.80"),
        "stainless-304": Decimal("70.00"),
        "brass-c360": Decimal("68.00"),
        "pom": Decimal("60.40"),
    }


def test_rounding_is_half_up_to_cents():
    assert money(Decimal("0.005")) == Decimal("0.01")
    assert money(Decimal("0.004")) == Decimal("0.00")
    assert money(Decimal("2.675")) == Decimal("2.68")  # float would give 2.67


def test_material_line_rounds_half_up():
    # 10 x 10 x 7.5 mm = 0.75 cm3, pom at 0.06 -> 0.045 exactly, so cents round up to 0.05
    q = build_quote(cfg(material="pom", qty=1, l=10, w=10, h="7.5"), CAT, TODAY)
    lines = {l.code: l.amount for l in option(q, "standard").lines}
    assert lines["material"] == Decimal("0.05")


def test_unknown_material():
    with pytest.raises(QuoteValidationError) as e:
        build_quote(cfg(material="unobtainium"), CAT, TODAY)
    assert e.value.fields[0].field == "material"


def test_part_exactly_at_max_size_is_fine():
    build_quote(cfg(l=400, w=400, h=150), CAT, TODAY)


def test_part_too_big_reports_each_axis():
    with pytest.raises(QuoteValidationError) as e:
        build_quote(cfg(l=401, w=10, h=151), CAT, TODAY)
    assert [f.field for f in e.value.fields] == ["dimensionsMm.length", "dimensionsMm.height"]


def test_price_break_close_to_next_tier():
    q = build_quote(cfg(qty=9), CAT, TODAY)
    pb = q.price_break
    assert pb.quantity == 10
    assert pb.discount_percent == 10
    std = next(o for o in pb.options if o.lead_time == "standard")
    # 10 parts: 128.00 - 12.80 + 50 = 165.20 -> 16.52 each; at 9 it's 18.36 each
    assert std.unit_price == Decimal("16.52")
    assert std.saving_percent == 10


def test_price_break_not_offered_when_far_away():
    assert build_quote(cfg(qty=3), CAT, TODAY).price_break is None


def test_no_price_break_after_top_tier():
    assert build_quote(cfg(qty=100), CAT, TODAY).price_break is None


def test_price_break_before_hundred():
    assert build_quote(cfg(qty=85), CAT, TODAY).price_break.quantity == 100
