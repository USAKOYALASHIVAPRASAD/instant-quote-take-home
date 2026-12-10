import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

GOOD = {"material": "aluminium-6061", "quantity": 25, "dimensionsMm": {"length": 50, "width": 40, "height": 20}}


def post(**changes):
    body = {**GOOD, **changes}
    return client.post("/api/quotes", json=body)


def test_catalogue():
    r = client.get("/api/catalogue")
    assert r.status_code == 200
    data = r.json()
    assert [m["code"] for m in data["materials"]] == ["aluminium-6061", "stainless-304", "brass-c360", "pom"]
    assert data["maxSizeMm"] == {"length": 400, "width": 400, "height": 150}
    assert [l["code"] for l in data["leadTimes"]] == ["economy", "standard", "expedited"]


def test_quote_worked_example():
    r = post()
    assert r.status_code == 200
    body = r.json()
    std = next(o for o in body["options"] if o["leadTime"] == "standard")
    assert std["total"] == "338.00"
    assert std["unitPrice"] == "13.52"
    assert std["deliveryDays"] == 5
    assert len(body["options"]) == 3
    assert body["priceBreak"] is None


def test_price_break_in_response():
    body = post(quantity=9).json()
    assert body["priceBreak"]["quantity"] == 10


def fields_of(response):
    return {f["field"]: f["message"] for f in response.json()["error"]["fields"]}


@pytest.mark.parametrize("qty", [0, -3])
def test_bad_quantity(qty):
    r = post(quantity=qty)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"
    assert "quantity" in fields_of(r)


def test_fractional_quantity_rejected():
    assert "quantity" in fields_of(post(quantity=2.5))


def test_quantity_over_limit():
    assert "quantity" in fields_of(post(quantity=100_001))


@pytest.mark.parametrize("value", [0, -5])
def test_bad_dimension(value):
    r = post(dimensionsMm={"length": value, "width": 40, "height": 20})
    assert r.status_code == 422
    assert "dimensionsMm.length" in fields_of(r)


def test_missing_dimension():
    r = post(dimensionsMm={"length": 50, "width": 40})
    assert "dimensionsMm.height" in fields_of(r)


def test_missing_body_fields():
    r = client.post("/api/quotes", json={})
    assert r.status_code == 422
    assert {"material", "quantity", "dimensionsMm"} <= set(fields_of(r))


def test_unknown_material():
    r = post(material="gold")
    assert r.status_code == 422
    assert "material" in fields_of(r)


def test_too_large():
    r = post(dimensionsMm={"length": 500, "width": 40, "height": 20})
    assert r.status_code == 422
    assert "Max length is 400 mm" in fields_of(r)["dimensionsMm.length"]


def test_text_instead_of_number():
    assert "dimensionsMm.width" in fields_of(post(dimensionsMm={"length": 5, "width": "abc", "height": 2}))


def test_malformed_json_still_uses_error_shape():
    r = client.post("/api/quotes", content="{nope", headers={"Content-Type": "application/json"})
    assert r.status_code == 422
    assert "error" in r.json()
