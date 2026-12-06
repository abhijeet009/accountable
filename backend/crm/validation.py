"""Validation messages (spec section 1.4) and the small checks the record modules share."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any
from urllib.parse import urlparse

from pydantic import BaseModel, ValidationError

MESSAGES = {
    "name": "Enter a name for the {kind}.",
    "name_long": "Keep the name to 200 characters or fewer.",
    "stage": "Choose a stage.",
    "value_empty": "Enter a value in US dollars.",
    "value_negative": "Value can't be negative.",
    "probability": "Enter a number from 0 to 100.",
    "email": "Enter an email address like name@company.com.",
    "website": "Enter a web address like company.com.",
    "description": "Describe what happened.",
    "status": "Choose a status.",
    "type": "Choose a type.",
    "date": "Enter a date like 2026-11-29.",
    "datetime": "Enter a date and time.",
    "too_long": "Keep this to {max} characters or fewer.",
    "link": "Choose a contact or a deal for this activity.",
    "organization": "Choose an organization from the list.",
    "contact": "Choose a contact from the list.",
    "deal": "Choose a deal from the list.",
}

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
HOST_RE = re.compile(r"^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")


class ValidationFailed(Exception):
    """Raised with a message for each field. Returned as 422 `{ "errors": {...} }`."""

    def __init__(self, errors: dict[str, str]):
        super().__init__(errors)
        self.errors = errors


class NotFound(Exception):
    pass


def errors_from(exc: ValidationError | Any) -> dict[str, str]:
    """Turn Pydantic errors into one plain message for each field."""
    errors: dict[str, str] = {}
    for err in exc.errors():
        loc = [str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")]
        field = loc[0] if loc else "body"
        message = str(err.get("msg", "Check this value."))
        message = message.removeprefix("Value error, ")
        errors.setdefault(field, message)
    return errors


def validate[M: BaseModel](model: type[M], data: dict[str, Any]) -> M:
    try:
        return model.model_validate(data)
    except ValidationError as exc:
        raise ValidationFailed(errors_from(exc)) from None


def clean(value: Any) -> str | None:
    """Trim text; empty text becomes None."""
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def required_name(value: Any, kind: str) -> str:
    text = clean(value)
    if not text:
        raise ValueError(MESSAGES["name"].format(kind=kind))
    if len(text) > 200:
        raise ValueError(MESSAGES["name_long"])
    return text


def optional_text(value: Any, max_len: int | None = None) -> str | None:
    text = clean(value)
    if text is not None and max_len is not None and len(text) > max_len:
        raise ValueError(MESSAGES["too_long"].format(max=max_len))
    return text


def optional_email(value: Any) -> str | None:
    text = clean(value)
    if text is None:
        return None
    if len(text) > 320 or not EMAIL_RE.match(text):
        raise ValueError(MESSAGES["email"])
    return text


def optional_website(value: Any) -> str | None:
    """A web address, with https:// added if it's missing."""
    text = clean(value)
    if text is None:
        return None
    if not re.match(r"^https?://", text, re.IGNORECASE):
        text = "https://" + text
    host = urlparse(text).hostname or ""
    if " " in text or len(text) > 500 or not HOST_RE.match(host):
        raise ValueError(MESSAGES["website"])
    return text


def choice(
    value: Any, options: tuple[str, ...], message: str, default: str | None = None
) -> str:
    text = clean(value)
    if text is None and default is not None:
        return default
    if text is None or text.lower() not in options:
        raise ValueError(MESSAGES[message])
    return text.lower()


def whole_number(value: Any) -> int | None:
    """An integer from a number or text, or None when empty. Raises on fractions and junk."""
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    # bool is a subclass of int; it falls through to the text check and is rejected.
    if isinstance(value, int) and not isinstance(value, bool):
        return value
    if isinstance(value, float):
        if not value.is_integer():
            raise ValueError
        return int(value)
    text = str(value).strip().replace(",", "").removeprefix("$")
    if not re.fullmatch(r"-?\d+", text):
        raise ValueError
    return int(text)


def deal_value(value: Any) -> int:
    try:
        number = whole_number(value)
    except ValueError:
        raise ValueError(MESSAGES["value_empty"]) from None
    if number is None:
        raise ValueError(MESSAGES["value_empty"])
    if number < 0:
        raise ValueError(MESSAGES["value_negative"])
    return number


def probability(value: Any) -> int | None:
    try:
        number = whole_number(value)
    except ValueError:
        raise ValueError(MESSAGES["probability"]) from None
    if number is not None and not 0 <= number <= 100:
        raise ValueError(MESSAGES["probability"])
    return number


def optional_date(value: Any) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        raise ValueError(MESSAGES["date"]) from None


def optional_datetime(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=None, microsecond=0)
    try:
        parsed = datetime.fromisoformat(str(value).strip())
    except ValueError:
        raise ValueError(MESSAGES["datetime"]) from None
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone().replace(tzinfo=None)
    return parsed.replace(microsecond=0)


def optional_id(value: Any) -> int | None:
    try:
        number = whole_number(value)
    except ValueError:
        raise ValueError("Choose an item from the list.") from None
    return number if number else None
