from __future__ import annotations

import io
import json
import math
import re
from typing import Any

import pandas as pd
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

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


# ============================================================
# EXCEL EXPORT (RAW DB VALUES, SINGLE HEADER ROW)
# ============================================================
RULE_LABELS = {
    "market": "Market price",
    "market price": "Market price",
    "one-price": "Single price",
    "one price": "Single price",
    "single price": "Single price",
    "social": "Social priority",
    "social priority": "Social priority",
    "environmental": "Environmental priority",
    "environmental priority": "Environmental priority",
}

# Ordre i etiquetes preferides; qualsevol clau extra de la BD també s'exporta al final tal qual.
COMMUNITY_KPI_LABELS: list[tuple[str, str]] = [
    ("totalFinalBill", "Community final electricity bill (€)"),
    ("totalSaved", "Total saved (€)"),
    ("baselinePovertyHelp", "Baseline poverty help (avg. households)"),
    ("totalInvested", "Total invested (€)"),
    ("profit", "Community profit"),
    ("payback", "Community payback time"),
    ("totalLoad", "Community electricity consumption (kWh)"),
    ("selfSufficiency", "Self-sufficiency"),
    ("gridDependency", "Grid dependency"),
    ("selfConsumption", "Direct self-consumption"),
    ("energySurplus", "Total energy surplus (kWh)"),
    ("p2pSurplus", "P2P surplus exchange"),
    ("fairness", "Fairness index"),
    ("selfSufficiencyGap", "Self-sufficiency gap"),
    ("avoidedEmissions", "Avoided emissions (kg CO₂ eq)"),
    ("environmentalImpact", "Environmental impact vs. grid"),
    ("carbonPaybackTime", "Carbon payback time"),
    ("carbonDebt", "Upfront carbon debt (kg CO₂ eq)"),
]

PROSUMER_KPI_LABELS: list[tuple[str, str]] = [
    ("totalLoad", "Total consumption (kWh)"),
    ("selfSufficiency", "Self-sufficiency"),
    ("selfConsumption", "Direct self-consumption"),
    ("gridDependency", "Grid dependency"),
    ("energySurplus", "Energy surplus (kWh)"),
    ("sharedEnergy", "Net grid balance (kWh)"),
    ("netP2p", "Net P2P balance (kWh)"),
    ("p2pParticipation", "Total P2P exchanged (kWh)"),
    ("p2pDeficit", "P2P deficit coverage"),
    ("p2pSurplus", "P2P surplus traded"),
    ("finalBill", "Final electricity bill (€)"),
    ("saved", "Total saved (€)"),
    ("totalInvested", "Total invested (€)"),
    ("annualProfit", "Prosumer profit"),
    ("payback", "Payback time"),
    ("billReduction", "Bill reduction (%)"),
    ("gainAppropriation", "EC gain appropriation"),
    ("savingsAppropriation", "Community savings share"),
    ("investmentContribution", "Investment contribution"),
    ("avoidedEmissions", "Avoided emissions (kg CO₂ eq)"),
    ("environmentalImpact", "Environmental impact"),
    ("carbonDebt", "Upfront carbon debt (kg CO₂ eq)"),
    ("carbonPayback", "Carbon payback time"),
]

HEADER_FILL = PatternFill(start_color="2F6B3B", end_color="2F6B3B", fill_type="solid")
HEADER_FONT = Font(color="FFFFFF", bold=True)
SECTION_FONT = Font(color="1E4A27", bold=True, size=11)


def _format_rule_label(raw_rule: Any) -> str:
    text = str(raw_rule or "").strip()
    return RULE_LABELS.get(text.lower(), text.replace("_", " ").replace("-", " ").title() or "—")


def _format_period_label(period_id: str, is_annual: bool) -> str:
    return "Annual" if is_annual or str(period_id).lower() == "annual" else str(period_id).capitalize()


def _sanitize_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", (name or "simulation").strip())
    return cleaned.strip("_").lower() or "simulation"


def _style_header_row(ws, row_idx: int, num_cols: int, fill: PatternFill = HEADER_FILL) -> None:
    for col_idx in range(1, num_cols + 1):
        cell = ws.cell(row=row_idx, column=col_idx)
        cell.fill = fill
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def _auto_adjust_columns(
    writer: pd.ExcelWriter,
    sheet_name: str,
    df: pd.DataFrame,
    freeze_cell: str = "A2",
) -> None:
    ws = writer.sheets[sheet_name]
    ws.freeze_panes = freeze_cell
    for col_idx, col_name in enumerate(df.columns, start=1):
        max_len = len(str(col_name))
        if not df.empty:
            sample_max = max((len(str(v)) for v in df[col_name].dropna()), default=0)
            max_len = max(max_len, sample_max)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 4, 42)


def _write_raw_kpi_sheet(
    writer: pd.ExcelWriter,
    sheet_name: str,
    df: pd.DataFrame,
) -> None:
    """Escriu un full Excel amb una sola fila de capçalera i valors en brut de la BD."""
    if df.empty:
        df_empty = pd.DataFrame({"Info": [f"No {sheet_name.lower()} results available"]})
        df_empty.to_excel(writer, sheet_name=sheet_name, index=False)
        _style_header_row(writer.sheets[sheet_name], 1, 1)
        _auto_adjust_columns(writer, sheet_name, df_empty, freeze_cell="A2")
        return

    df.to_excel(writer, sheet_name=sheet_name, index=False, startrow=0)
    ws = writer.sheets[sheet_name]
    _style_header_row(ws, 1, len(df.columns))
    ws.row_dimensions[1].height = 28
    _auto_adjust_columns(writer, sheet_name, df, freeze_cell="A2")


def _format_file_or_default(
    source_mode: str,
    filename: Any,
    default_label: str = "Default dataset (built-in)",
) -> str:
    clean_name = str(filename or "").strip()
    if clean_name:
        return f"Custom CSV · {clean_name}"
    if str(source_mode or "").lower() in {"custom", "file", "upload"}:
        return "Custom CSV (filename not recorded)"
    return default_label


def _format_tariff_details(tariff: dict[str, Any]) -> str:
    """Mostra el tipus de tarifa amb els seus valors (€/kWh) o els noms dels fitxers CSV."""
    if not isinstance(tariff, dict) or not tariff:
        return "—"

    t_type = str(tariff.get("type") or "").strip().lower()

    if t_type in {"fixed", "1"}:
        parts = []
        buy = tariff.get("purchasePrice") or tariff.get("buyPrice") or tariff.get("price")
        sell = tariff.get("sellingPrice") or tariff.get("sellPrice") or tariff.get("surplusPrice")
        if buy not in (None, ""):
            parts.append(f"Buy: {buy} €/kWh")
        if sell not in (None, ""):
            parts.append(f"Sell: {sell} €/kWh")
        return f"Fixed ({', '.join(parts)})" if parts else "Fixed"

    if t_type in {"tou", "time-of-use", "time_of_use", "2"}:
        parts = []
        periods = tariff.get("periods")
        if isinstance(periods, dict) and periods:
            for key, label in [
                ("offPeak", "Off-peak"),
                ("midPeak", "Mid-peak"),
                ("peak", "Peak"),
            ]:
                p_data = periods.get(key)
                if isinstance(p_data, dict):
                    buy = p_data.get("purchasePrice")
                    sell = p_data.get("sellingPrice")
                    sub = []
                    if buy not in (None, ""):
                        sub.append(f"buy {buy}")
                    if sell not in (None, ""):
                        sub.append(f"sell {sell}")
                    if sub:
                        parts.append(f"{label}: {' / '.join(sub)} €/kWh")
        if not parts:
            for key, label in [
                ("peakPrice", "Peak"),
                ("valleyPrice", "Valley"),
                ("flatPrice", "Flat"),
                ("offPeakPrice", "Off-peak"),
                ("sellingPrice", "Sell"),
            ]:
                val = tariff.get(key)
                if val not in (None, ""):
                    parts.append(f"{label}: {val} €/kWh")
        if not parts:
            skip = {"type", "periods", "purchaseFile", "sellingFile", "purchaseFileName", "sellingFileName"}
            for k, v in tariff.items():
                if k not in skip and v not in (None, "", []):
                    parts.append(f"{k}: {v}")
        return f"Time-of-use ({', '.join(parts)})" if parts else "Time-of-use"

    if t_type in {"dynamic", "3"}:
        buy_file = tariff.get("purchaseFileName") or tariff.get("purchase_file") or tariff.get("purchaseFile")
        sell_file = tariff.get("sellingFileName") or tariff.get("selling_file") or tariff.get("sellingFile")
        parts = []
        if buy_file:
            parts.append(f"Buy CSV: {buy_file}")
        if sell_file:
            parts.append(f"Sell CSV: {sell_file}")
        return f"Dynamic ({', '.join(parts)})" if parts else "Dynamic (custom CSV files)"

    return str(tariff.get("type")).capitalize()

def _format_consumption_source(consumption: Any) -> str:
    """Mostra el nom del perfil o el nom del fitxer CSV de consum."""
    if not isinstance(consumption, dict):
        return str(consumption) if consumption else "—"

    src = str(consumption.get("source") or "").strip().lower()
    if src in {"file", "custom", "upload"}:
        fname = (
            consumption.get("fileName")
            or consumption.get("filename")
            or consumption.get("file_name")
            or (consumption.get("file") if isinstance(consumption.get("file"), str) else None)
        )
        return f"CSV · {fname}" if fname else "Custom CSV (filename not recorded)"

    profile = (
        consumption.get("profileId")
        or consumption.get("profile")
        or consumption.get("profileName")
        or consumption.get("profile_name")
        or consumption.get("preset")
        or consumption.get("name")
    )
    if profile:
        return f"Profile · {profile}"
    return src.capitalize() if src else "—"

def _build_friendly_config_rows(
    config_dict: dict[str, Any],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Construeix dues taules llegibles: configuració general i taula de prosumers."""
    general_rows: list[dict[str, Any]] = []

    data_cfg = config_dict.get("data") or {}
    if isinstance(data_cfg, dict):
        data_source = str(data_cfg.get("source", "default"))
        solar_name = (
            data_cfg.get("solarFileName")
            or data_cfg.get("solar_file")
            or data_cfg.get("solarFile")
        )
        wind_name = (
            data_cfg.get("windFileName")
            or data_cfg.get("wind_file")
            or data_cfg.get("windFile")
        )
        general_rows.append({
            "Section": "Energy Generation Data",
            "Setting": "Solar production",
            "Value": _format_file_or_default(data_source, solar_name),
        })
        general_rows.append({
            "Section": "Energy Generation Data",
            "Setting": "Wind production",
            "Value": _format_file_or_default(data_source, wind_name),
        })

    comm_cfg = config_dict.get("community") or {}
    if isinstance(comm_cfg, dict):
        comm_map = [
            ("communityPv", "Solar PV capacity (kW)"),
            ("communityWind", "Wind capacity (kW)"),
            ("communityBattery", "Shared battery capacity (kWh)"),
            ("pvCost", "Solar PV investment cost (€/kW)"),
            ("windCost", "Wind investment cost (€/kW)"),
            ("batteryCost", "Battery investment cost (€/kWh)"),
            ("pvLife", "Solar PV lifespan (years)"),
            ("windLife", "Wind lifespan (years)"),
            ("batteryLife", "Battery lifespan (years)"),
            ("batteryChargePrice", "Max battery grid charge price (€/kWh)"),
            ("p2pRule", "Baseline energy sharing rule"),
        ]
        for key, label in comm_map:
            if key in comm_cfg:
                val = _format_rule_label(comm_cfg[key]) if key == "p2pRule" else comm_cfg[key]
                general_rows.append({"Section": "Community", "Setting": label, "Value": val})

    alt_cfg = config_dict.get("alternatives") or {}
    if isinstance(alt_cfg, dict):
        months = alt_cfg.get("selectedMonths") or alt_cfg.get("months")
        if isinstance(months, list) and months:
            general_rows.append({
                "Section": "Scenarios",
                "Setting": "Simulated months",
                "Value": ", ".join(str(m).capitalize() for m in months),
            })
        p2p_rules = alt_cfg.get("selectedP2P") or alt_cfg.get("p2pRules")
        if isinstance(p2p_rules, list) and p2p_rules:
            general_rows.append({
                "Section": "Scenarios",
                "Setting": "Compared energy sharing rules",
                "Value": ", ".join(_format_rule_label(r) for r in p2p_rules),
            })

    prosumer_table: list[dict[str, Any]] = []
    for idx, p in enumerate(config_dict.get("prosumers") or [], start=1):
        if not isinstance(p, dict):
            continue
        tariff = p.get("tariff") or {}
        consumption = p.get("consumption") or {}
        prosumer_table.append({
            "Prosumer": p.get("id") or p.get("name") or f"Prosumer {idx}",
            "Allocation coeff. (α)": p.get("alpha") or p.get("coefficient"),
            "Consumption source": _format_consumption_source(consumption),
            "Solar PV (kW)": p.get("pv") if not isinstance(p.get("pv"), dict) else p["pv"].get("power"),
            "Wind (kW)": p.get("wind") if not isinstance(p.get("wind"), dict) else p["wind"].get("power"),
            "Battery (kWh)": p.get("battery") if not isinstance(p.get("battery"), dict) else p["battery"].get("capacity"),
            "Tariff": _format_tariff_details(tariff),
        })

    return general_rows, prosumer_table


def _map_kpi_row(
    base: dict[str, Any],
    raw_kpis: dict[str, Any],
    kpi_labels: list[tuple[str, str]],
) -> dict[str, Any]:
    """Exporta els valors en brut tal com estan a la BD, sense netejar ni filtrar."""
    row = dict(base)
    used_keys: set[str] = set()
    for key, label in kpi_labels:
        if key in raw_kpis:
            row[label] = _to_json_number(raw_kpis[key])
            used_keys.add(key)
    for key, val in raw_kpis.items():
        if key not in used_keys:
            row[key] = _to_json_number(val)
    return row


def export_simulation_excel(simulation_id: str, user_id: str) -> tuple[io.BytesIO, str]:
    """
    Genera un fitxer Excel (.xlsx) amb els valors en brut de la BD:
    Summary, Community, Prosumers i Configuration.
    """
    sim_row = db.get_user_simulation(simulation_id, user_id)
    if sim_row is None:
        raise FileNotFoundError(f"No s'ha trobat la simulació: {simulation_id}")
    simulation = dict(sim_row)

    exp_rows = db.get_simulation_experiment_rows(simulation_id)
    experiments_map: dict[str, str] = {}
    for row in exp_rows:
        exp_id = row["experiment_id"]
        if exp_id not in experiments_map:
            experiments_map[exp_id] = str(row["p2p_method"]).strip()

    baseline_raw = (simulation.get("baseline_p2p") or "Market").strip()
    baseline_label = _format_rule_label(baseline_raw)

    community_records: list[tuple[tuple, dict[str, Any]]] = []
    prosumer_records: list[tuple[tuple, dict[str, Any]]] = []
    month_set: set[str] = set()
    prosumer_ids: set[str] = set()

    for exp_id, p2p_method in experiments_map.items():
        rule_label = _format_rule_label(p2p_method)
        is_baseline = p2p_method.lower() == baseline_raw.lower()
        rule_sort = (0 if is_baseline else 1, rule_label)

        for r in db.get_community_kpi_rows(simulation_id, exp_id):
            is_annual = bool(r["is_annual"])
            period_id = r["period"]
            if not is_annual:
                month_set.add(period_id.lower())
            period_label = _format_period_label(period_id, is_annual)
            base = {
                "Energy sharing rule": f"{rule_label} (Baseline)" if is_baseline else rule_label,
                "Period": period_label,
            }
            raw_kpis = json.loads(r["kpis_json"])
            row_dict = _map_kpi_row(base, raw_kpis, COMMUNITY_KPI_LABELS)
            sort_key = (0 if is_annual else 1, MONTH_RANK.get(period_id.lower(), 50), rule_sort)
            community_records.append((sort_key, row_dict))

        for r in db.get_prosumer_kpi_rows(simulation_id, exp_id):
            is_annual = bool(r["is_annual"])
            period_id = r["period"]
            pid = r["prosumer_id"]
            prosumer_ids.add(pid)
            period_label = _format_period_label(period_id, is_annual)
            base = {
                "Energy sharing rule": f"{rule_label} (Baseline)" if is_baseline else rule_label,
                "Period": period_label,
                "Prosumer": pid,
            }
            raw_kpis = json.loads(r["kpis_json"])
            row_dict = _map_kpi_row(base, raw_kpis, PROSUMER_KPI_LABELS)
            sort_key = (0 if is_annual else 1, MONTH_RANK.get(period_id.lower(), 50), rule_sort, pid)
            prosumer_records.append((sort_key, row_dict))

    community_records.sort(key=lambda item: item[0])
    prosumer_records.sort(key=lambda item: item[0])

    df_comm = pd.DataFrame([row for _, row in community_records]) if community_records else pd.DataFrame()
    df_pros = pd.DataFrame([row for _, row in prosumer_records]) if prosumer_records else pd.DataFrame()

    config_raw = simulation.get("config_json")
    if isinstance(config_raw, str):
        try:
            config_dict = json.loads(config_raw)
        except json.JSONDecodeError:
            config_dict = {}
    elif isinstance(config_raw, dict):
        config_dict = config_raw
    else:
        config_dict = {}

    ordered_months = sorted(month_set, key=lambda m: MONTH_RANK.get(m, 50))
    months_text = ", ".join(m.capitalize() for m in ordered_months) if ordered_months else "—"
    rules_text = ", ".join(_format_rule_label(m) for m in experiments_map.values()) if experiments_map else "—"

    df_overview = pd.DataFrame([
        {"Detail": "Simulation name", "Value": simulation.get("name") or simulation_id},
        {"Detail": "Execution date", "Value": simulation.get("created_at", "")},
        {"Detail": "Baseline energy sharing rule", "Value": baseline_label},
        {"Detail": "Energy sharing rules compared", "Value": rules_text},
        {"Detail": "Simulated periods", "Value": months_text},
        {"Detail": "Number of prosumers", "Value": len(prosumer_ids) or simulation.get("prosumers_count", "")},
    ])

    general_cfg_rows, prosumer_cfg_rows = _build_friendly_config_rows(config_dict)
    df_cfg_general = (
        pd.DataFrame(general_cfg_rows)
        if general_cfg_rows
        else pd.DataFrame([{"Section": "Configuration", "Setting": "Details", "Value": "Not available"}])
    )
    df_cfg_pros = pd.DataFrame(prosumer_cfg_rows) if prosumer_cfg_rows else pd.DataFrame()

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        # 1. Summary
        df_overview.to_excel(writer, sheet_name="Summary", index=False, startrow=0)
        ws_sum = writer.sheets["Summary"]
        _style_header_row(ws_sum, 1, len(df_overview.columns))
        ws_sum.column_dimensions["A"].width = 32
        ws_sum.column_dimensions["B"].width = 52
        ws_sum.freeze_panes = "A2"

        # 2. Community (valors en brut, una sola capçalera)
        _write_raw_kpi_sheet(writer, "Community", df_comm)

        # 3. Prosumers (valors en brut, una sola capçalera)
        _write_raw_kpi_sheet(writer, "Prosumers", df_pros)

        # 4. Configuration
        df_cfg_general.to_excel(writer, sheet_name="Configuration", index=False, startrow=0)
        ws_cfg = writer.sheets["Configuration"]
        _style_header_row(ws_cfg, 1, len(df_cfg_general.columns))
        _auto_adjust_columns(writer, "Configuration", df_cfg_general)

        if not df_cfg_pros.empty:
            pros_title_row = len(df_cfg_general) + 3
            ws_cfg.cell(row=pros_title_row, column=1, value="Prosumers").font = SECTION_FONT
            pros_start = pros_title_row + 1
            df_cfg_pros.to_excel(writer, sheet_name="Configuration", index=False, startrow=pros_start - 1)
            _style_header_row(ws_cfg, pros_start, len(df_cfg_pros.columns))
            for col_idx, col_name in enumerate(df_cfg_pros.columns, start=1):
                col_letter = get_column_letter(col_idx)
                sample_max = max((len(str(v)) for v in df_cfg_pros[col_name].dropna()), default=0)
                curr_w = ws_cfg.column_dimensions[col_letter].width or 12
                ws_cfg.column_dimensions[col_letter].width = max(
                    curr_w,
                    min(max(len(str(col_name)), sample_max) + 4, 42),
                )

    output.seek(0)
    safe_name = _sanitize_filename(simulation.get("name") or simulation_id)
    filename = f"{safe_name}_results.xlsx"
    return output, filename