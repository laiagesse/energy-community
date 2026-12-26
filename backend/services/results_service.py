from __future__ import annotations

import json
import math
from typing import Any

from services import db

MONTH_ORDER = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
]
MONTH_RANK = {month: idx for idx, month in enumerate(MONTH_ORDER)}


def _to_json_number(value: Any):
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return int(number) if number.is_integer() else number


def _period_sort_key(period_id: str, is_annual: bool) -> tuple[int, int, str]:
    if is_annual or period_id == "annual":
        return (1, 99, period_id)
    return (0, MONTH_RANK.get(period_id.lower(), 50), period_id)


def _format_kpi_dict(raw: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {key: {"value": _to_json_number(val)} for key, val in raw.items()}


def list_simulations(user_id: str) -> dict[str, Any]:
    """Llista en una sola crida les simulacions actives i completades de l'usuari."""
    rows = db.list_user_simulations(user_id)
    items = [
        {
            "id": row["id"],
            "name": row["name"],
            "created_at": row["created_at"],
            "status": row["status"],
            "baseline_p2p": row["baseline_p2p"],
            "prosumers_count": row["prosumers_count"],
            "scenarios_count": row["scenarios_count"],
            "current_experiment": row["current_experiment"],
            "total_experiments": row["total_experiments"],
            "progress_percentage": row["progress_percentage"],
        }
        for row in rows
    ]
    return {
        "simulations": [item["id"] for item in items],
        "items": items,
    }


def get_experiments(simulation_id: str | None, user_id: str) -> dict[str, Any]:
    if not simulation_id:
        return {
            "simulation_id": None,
            "experiments": [],
            "message": "No hi ha cap simulació seleccionada.",
        }

    sim = db.get_user_simulation(simulation_id, user_id)
    if sim is None:
        raise FileNotFoundError(f"No s'ha trobat la simulació: {simulation_id}")

    rows = db.get_simulation_experiment_rows(simulation_id)
    grouped: dict[str, dict[str, Any]] = {}

    for row in rows:
        exp_id = row["experiment_id"]
        if exp_id not in grouped:
            grouped[exp_id] = {
                "id": exp_id,
                "name": str(row["p2p_method"]).strip(),
                "p2p_method": str(row["p2p_method"]).strip(),
                "run_orders": {},
                "available_periods": [],
                "period_type": sim["period_type"] or "month",
            }
        entry = grouped[exp_id]
        period_id = row["period"]
        is_annual = bool(row["is_annual"])
        period_label = "Annual" if is_annual else period_id.capitalize()
        if not is_annual and row["run_order"] is not None:
            entry["run_orders"][period_label] = int(row["run_order"])
        entry["available_periods"].append({
            "id": period_id,
            "label": period_label,
            "derived": is_annual,
            "_sort": _period_sort_key(period_id, is_annual),
        })

    baseline_p2p = (sim["baseline_p2p"] or "Market").strip()
    experiments = list(grouped.values())

    for exp in experiments:
        exp["available_periods"].sort(key=lambda item: item["_sort"])
        for period in exp["available_periods"]:
            period.pop("_sort", None)
        exp["is_baseline"] = exp["p2p_method"].lower() == baseline_p2p.lower()

    experiments.sort(key=lambda item: (not item["is_baseline"], item["name"]))

    return {
        "simulation_id": simulation_id,
        "simulation_name": sim["name"],
        "created_at": sim["created_at"],
        "baseline_p2p": baseline_p2p,
        "experiments": [
            {
                "id": item["id"],
                "name": item["name"],
                "is_baseline": item["is_baseline"],
                "run_orders": item["run_orders"],
                "available_periods": item["available_periods"],
                "period_type": item["period_type"],
            }
            for item in experiments
        ],
        "period_type": sim["period_type"] or "month",
    }


def get_experiment_community_kpis(
    simulation_id: str,
    experiment_id: str,
    user_id: str,
) -> dict[str, Any]:
    sim = db.get_user_simulation(simulation_id, user_id)
    if sim is None:
        raise FileNotFoundError(f"No s'ha trobat la simulació: {simulation_id}")

    rows = db.get_community_kpi_rows(simulation_id, experiment_id)
    if not rows:
        raise ValueError(f"Experiment no trobat: {experiment_id}")

    sorted_rows = sorted(
        rows,
        key=lambda r: _period_sort_key(r["period"], bool(r["is_annual"])),
    )
    periods = [
        {
            "id": row["period"],
            "label": "Annual" if row["is_annual"] else row["period"].capitalize(),
            "kpis": _format_kpi_dict(json.loads(row["kpis_json"])),
        }
        for row in sorted_rows
    ]

    return {
        "simulation_id": simulation_id,
        "experiment_id": experiment_id,
        "type": "community",
        "period_type": sim["period_type"] or "month",
        "periods": periods,
    }


def get_experiment_prosumer_kpis(
    simulation_id: str,
    experiment_id: str,
    user_id: str,
) -> dict[str, Any]:
    sim = db.get_user_simulation(simulation_id, user_id)
    if sim is None:
        raise FileNotFoundError(f"No s'ha trobat la simulació: {simulation_id}")

    rows = db.get_prosumer_kpi_rows(simulation_id, experiment_id)
    if not rows:
        raise ValueError(f"Experiment no trobat: {experiment_id}")

    by_period: dict[str, dict[str, Any]] = {}
    for row in rows:
        period_id = row["period"]
        is_annual = bool(row["is_annual"])
        if period_id not in by_period:
            by_period[period_id] = {
                "id": period_id,
                "label": "Annual" if is_annual else period_id.capitalize(),
                "is_annual": is_annual,
                "prosumers": {},
            }
        by_period[period_id]["prosumers"][row["prosumer_id"]] = _format_kpi_dict(
            json.loads(row["kpis_json"])
        )

    ordered_periods = sorted(
        by_period.values(),
        key=lambda p: _period_sort_key(p["id"], p["is_annual"]),
    )
    for period in ordered_periods:
        period.pop("is_annual", None)

    return {
        "simulation_id": simulation_id,
        "experiment_id": experiment_id,
        "type": "prosumers",
        "period_type": sim["period_type"] or "month",
        "periods": ordered_periods,
    }


def delete_simulation(simulation_id: str, user_id: str) -> None:
    if not simulation_id or simulation_id.startswith("."):
        raise ValueError(f"Identificador de simulació no vàlid: {simulation_id}")
    if db.delete_user_simulation(simulation_id, user_id) == 0:
        raise FileNotFoundError(f"No s'ha trobat la simulació: {simulation_id}")