from __future__ import annotations

from datetime import date
from typing import Any

AUTOMATIC_MODE = "previous_month_to_today"
YEAR_TO_DATE_MODE = "year_start_to_today"
MAY_TO_DATE_MODE = "may_start_to_today"
CUSTOM_MODE = "custom"


def normalize_date_range(value: Any) -> dict[str, str]:
    if value is None:
        return {"mode": AUTOMATIC_MODE}
    if not isinstance(value, dict):
        raise ValueError("Período do relatório inválido.")
    mode = str(value.get("mode") or AUTOMATIC_MODE).strip().lower()
    if mode in {"automatic", AUTOMATIC_MODE}:
        return {"mode": AUTOMATIC_MODE}
    if mode in {"year_to_date", YEAR_TO_DATE_MODE}:
        return {"mode": YEAR_TO_DATE_MODE}
    if mode == MAY_TO_DATE_MODE:
        return {"mode": MAY_TO_DATE_MODE}
    if mode != CUSTOM_MODE:
        raise ValueError("Modo do período do relatório inválido.")
    start = str(value.get("start") or "").strip()
    end = str(value.get("end") or "").strip()
    try:
        start_date = date.fromisoformat(start)
        end_date = date.fromisoformat(end)
    except ValueError as error:
        raise ValueError("Informe as datas inicial e final do relatório.") from error
    if start_date > end_date:
        raise ValueError("A data inicial não pode ser posterior à data final.")
    return {"mode": CUSTOM_MODE, "start": start, "end": end}


def resolve_date_range(
    value: Any,
    today: date | None = None,
) -> tuple[date, date]:
    normalized = normalize_date_range(value)
    current = today or date.today()
    if normalized["mode"] == CUSTOM_MODE:
        return (
            date.fromisoformat(normalized["start"]),
            date.fromisoformat(normalized["end"]),
        )
    if normalized["mode"] == YEAR_TO_DATE_MODE:
        return date(current.year, 1, 1), current
    if normalized["mode"] == MAY_TO_DATE_MODE:
        may_start = date(current.year, 5, 1)
        if current < may_start:
            may_start = date(current.year - 1, 5, 1)
        return may_start, current
    if current.month == 1:
        start = date(current.year - 1, 12, 1)
    else:
        start = date(current.year, current.month - 1, 1)
    return start, current
