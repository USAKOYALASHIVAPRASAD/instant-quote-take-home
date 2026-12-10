"""One error shape for every failure the API returns:

    {"error": {"code": "...", "message": "...", "fields": [{"field": "...", "message": "..."}]}}

`field` uses the same path as the request body, e.g. "dimensionsMm.length",
so the front end can hang the message on the right input.
"""
from dataclasses import dataclass, field


@dataclass
class FieldError:
    field: str
    message: str


class QuoteValidationError(Exception):
    def __init__(self, fields: list[FieldError]):
        super().__init__("; ".join(f"{f.field}: {f.message}" for f in fields))
        self.fields = fields


def error_body(code: str, message: str, fields: list[FieldError] | None = None) -> dict:
    return {
        "error": {
            "code": code,
            "message": message,
            "fields": [{"field": f.field, "message": f.message} for f in fields or []],
        }
    }
