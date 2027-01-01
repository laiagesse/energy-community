from __future__ import annotations

import calendar
import itertools
import logging
import queue
import re
import threading
import unicodedata
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from starlette.datastructures import UploadFile

from services import db

BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = BACKEND_ROOT / "Datasets" / "Default"

_logger = logging.getLogger(__name__)

# Cua real FIFO i únic fil treballador en segon pla
_simulation_queue: queue.Queue[dict[str, Any]] = queue.Queue()
_worker_thread: threading.Thread | None = None
_worker_lock = threading.Lock()
_events_lock = threading.Lock()
_cancel_events: dict[str, threading.Event] = {}

MONTHS = (
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
)
P2P_METHODS = {
    "market": "Market",
    "one-price": "One price",
    "social": "Social",
    "environmental": "Environmental",
}
CONSUMPTION_PROFILES = {
    "working_couple_2": "ConsumptionProsumer1.csv",
    "family_3_children_5": "ConsumptionProsumer2.csv",
    "couple_child_grandparents_5": "ConsumptionProsumer3.csv",
    "single_retiree_1": "ConsumptionProsumer4.csv",
    "retired_couple_2": "ConsumptionProsumer5.csv",
}


class SimulationInputError(ValueError):
    pass


# ============================================================
# VALIDATION & INPUT PREPARATION
# ============================================================
def validate_upload_name(field_name: str, filename: str) -> None:
    if not filename.lower().endswith(".csv"):
        raise SimulationInputError(f"{field_name} must be a CSV file.")
    if field_name not in ("solar_file", "wind_file") and not re.fullmatch(
        r"prosumer_\d+_(consumption_file|purchase_file|selling_file)",
        field_name,
    ):
        raise SimulationInputError(f"Unexpected uploaded file field '{field_name}'.")


def _slugify_simulation_name(name: str) -> str:
    normalized = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", normalized).strip("-_").lower()[:48]


def _number(value: Any, label: str, minimum: float | None = None) -> float:
    try:
        number = float(str(value).strip().replace(",", "."))
    except (TypeError, ValueError) as error:
        raise SimulationInputError(f"{label} must be a number.") from error
    if not np.isfinite(number) or (minimum is not None and number < minimum):
        requirement = f" and at least {minimum:g}" if minimum is not None else ""
        raise SimulationInputError(f"{label} must be finite{requirement}.")
    return number


def _parse_hourly_dates(raw_dates: pd.Series) -> pd.Series:
    # Fast path: format estàndard YYYY-MM-DD HH:MM:SS
    dates = pd.to_datetime(raw_dates, format="%Y-%m-%d %H:%M:%S", errors="coerce")
    if not dates.isna().any():
        return dates

    # Fallback: per si el CSV ve amb un altre format (ex. dd/mm/YYYY HH:MM o ISO)
    return pd.to_datetime(raw_dates, errors="coerce")

def _read_hourly_csv(file, label: str, unit: str, allow_negative=False) -> np.ndarray:
    try:
        if hasattr(file, "seek"):
            file.seek(0)
        first_line = file.readline()
        if isinstance(first_line, bytes):
            first_line = first_line.decode("utf-8-sig", errors="replace")
        sep = ";" if first_line.count(";") >= first_line.count(",") else ","

        if hasattr(file, "seek"):
            file.seek(0)
        frame = pd.read_csv(file, sep=sep)
    except Exception as error:
        raise SimulationInputError(f"Could not read {label} CSV: {error}") from error

    columns = {str(column).strip().lower(): column for column in frame.columns}
    if "datetime" not in columns or "value" not in columns or len(frame.columns) != 2:
        raise SimulationInputError(
            f"{label} CSV must contain exactly two columns: 'Datetime' and 'Value'."
        )

    dates = _parse_hourly_dates(frame[columns["datetime"]])
    values = pd.to_numeric(frame[columns["value"]], errors="coerce")

    if dates.isna().any() or values.isna().any():
        raise SimulationInputError(f"{label} CSV contains invalid dates or numeric values.")
    if dates.dt.year.nunique() != 1:
        raise SimulationInputError(f"{label} CSV must belong to a single calendar year.")

    year = int(dates.dt.year.iloc[0])
    expected_hours = (366 if calendar.isleap(year) else 365) * 24

    if len(frame) != expected_hours:
        raise SimulationInputError(
            f"{label} CSV must contain {expected_hours:,} hourly records for year {year}."
        )
    if dates.duplicated().any() or not dates.is_monotonic_increasing:
        raise SimulationInputError(f"{label} timestamps must be unique and in ascending order.")
    if not (dates.diff().dropna() == pd.Timedelta(hours=1)).all():
        raise SimulationInputError(f"{label} must contain consecutive hourly timestamps without gaps.")

    numeric_values = values.to_numpy(dtype=float)
    if not np.isfinite(numeric_values).all():
        raise SimulationInputError(f"{label} values must be finite {unit}.")
    if not allow_negative and np.any(numeric_values < 0):
        raise SimulationInputError(f"{label} values must be non-negative {unit}.")

    result = np.empty((len(frame), 2), dtype=object)
    result[:, 0] = dates.to_numpy()
    result[:, 1] = numeric_values
    return result


def _align_series_year(series: np.ndarray, target_year: int) -> np.ndarray:
    """Adapta una sèrie per defecte (2023) a l'any dels fitxers de l'usuari."""
    dates = pd.to_datetime(series[:, 0])
    if int(dates.year[0]) == target_year:
        return series

    if calendar.isleap(target_year) and len(series) == 8760:
        feb28_mask = (dates.month == 2) & (dates.day == 28)
        feb28_rows = series[feb28_mask].copy()
        insert_pos = int(np.where(feb28_mask)[0][-1]) + 1
        series = np.insert(series, insert_pos, feb28_rows, axis=0)
    elif not calendar.isleap(target_year) and len(series) == 8784:
        series = series[~((dates.month == 2) & (dates.day == 29))]

    aligned = series.copy()
    aligned[:, 0] = pd.date_range(
        start=f"{target_year}-01-01 00:00:00",
        periods=len(aligned),
        freq="h",
    ).to_numpy()
    return aligned


def _default_inputs():
    from CoreModules.Data_processing import (
        process_esios_price_data,
        process_ninja_wind_data,
        process_pvgis_data,
    )

    solar = process_pvgis_data(str(DEFAULT_DATASET / "Photovoltaic_generation_data_EU_PVGIS.csv"))
    wind = process_ninja_wind_data(str(DEFAULT_DATASET / "Wind_generation_data_Ninja_database.csv"))
    buying = process_esios_price_data(str(DEFAULT_DATASET / "Spanish_Buying_price_ESIOS.csv"), "Buying Price")
    selling = process_esios_price_data(str(DEFAULT_DATASET / "Spanish_Selling_price_ESIOS.csv"), "Selling Price")
    return solar, wind, buying, selling


def _prepare_inputs(configuration: dict[str, Any], uploads: dict[str, Any]):
    from CoreModules.Data_processing import process_consumption_one_prosumer, split_into_months

    raw_series: dict[str, np.ndarray] = {}
    custom_years: set[int] = set()
    data = configuration["data"]

    if data.get("source") == "custom":
        solar = _read_hourly_csv(uploads["solar_file"].file, "Solar generation", "kWh/kW")
        wind = _read_hourly_csv(uploads["wind_file"].file, "Wind generation", "kWh/kW")
        custom_years.add(int(pd.to_datetime(solar[0, 0]).year))
        custom_years.add(int(pd.to_datetime(wind[0, 0]).year))
        _, _, buying, selling = _default_inputs()
    elif data.get("source") in ("example", "default"):
        solar, wind, buying, selling = _default_inputs()
    else:
        raise SimulationInputError("Select either the example or custom generation data source.")

    raw_series.update({"Solar": solar, "Wind": wind, "BP": buying, "SP": selling})

    process_function = getattr(
        process_consumption_one_prosumer,
        "__wrapped__",
        process_consumption_one_prosumer,
    )

    for index, prosumer in enumerate(configuration["prosumers"]):
        prosumer_name = prosumer.get("id", index + 1)
        prefix = f"prosumer_{index}"
        consumption = prosumer["consumption"]

        if consumption["source"] == "profile":
            profile_id = consumption["profileId"]
            filename = CONSUMPTION_PROFILES.get(profile_id)
            if filename is None:
                raise SimulationInputError(
                    f"Unsupported consumption profile '{profile_id}' for {prosumer_name}."
                )
            profile = process_function(str(DEFAULT_DATASET / filename))
        elif consumption["source"] == "file":
            consumption_file = uploads.get(f"{prefix}_consumption_file")
            if consumption_file is None:
                raise SimulationInputError(f"Missing consumption CSV for {prosumer_name}.")
            profile = _read_hourly_csv(consumption_file.file, "Consumption", "kWh")
            custom_years.add(int(pd.to_datetime(profile[0, 0]).year))
        else:
            raise SimulationInputError(f"Invalid consumption source for {prosumer_name}.")

        raw_series[f"C{index + 1}"] = profile

        tariff = prosumer["tariff"]
        if tariff["type"] == "dynamic" and tariff["priceSource"] == "custom":
            purchase_file = uploads.get(f"{prefix}_purchase_file")
            selling_file = uploads.get(f"{prefix}_selling_file")
            if purchase_file is None or selling_file is None:
                raise SimulationInputError(
                    f"Missing dynamic tariff price files for {prosumer_name}."
                )
            buying_price = _read_hourly_csv(
                purchase_file.file, "Buying price", "€/kWh", allow_negative=True
            )
            selling_price = _read_hourly_csv(
                selling_file.file, "Selling price", "€/kWh", allow_negative=True
            )
            custom_years.add(int(pd.to_datetime(buying_price[0, 0]).year))
            custom_years.add(int(pd.to_datetime(selling_price[0, 0]).year))
            raw_series[f"BP{index + 1}"] = buying_price
            raw_series[f"SP{index + 1}"] = selling_price

    if len(custom_years) > 1:
        years_list = ", ".join(str(y) for y in sorted(custom_years))
        raise SimulationInputError(
            f"All uploaded CSV files must belong to the same calendar year (found: {years_list})."
        )

    target_year = next(iter(custom_years), 2023)
    return {
        key: split_into_months(_align_series_year(series, target_year))
        for key, series in raw_series.items()
    }


def _build_prosumer_matrix(prosumers: list[dict[str, Any]]) -> tuple[np.ndarray, list[str]]:
    ids = [str(prosumer.get("id", "")).strip() for prosumer in prosumers]
    if any(not pid for pid in ids) or len(set(ids)) != len(ids):
        raise SimulationInputError("Every prosumer must have a unique, non-empty ID.")

    tariff_codes = {"fixed": 1, "time_of_use": 2, "dynamic": 3}
    rows = []

    for prosumer in prosumers:
        tariff = prosumer.get("tariff") or {}
        tariff_type = tariff.get("type")
        if tariff_type not in tariff_codes:
            raise SimulationInputError(f"Invalid tariff type for {prosumer.get('id', 'prosumer')}.")

        fixed_buy = _number(tariff.get("purchasePrice", 0), f"{prosumer.get('id')} purchase price", 0)
        fixed_sell = _number(tariff.get("sellingPrice", 0), f"{prosumer.get('id')} selling price", 0)

        periods = tariff.get("periods") or {}
        tou_buy = [
            _number((periods.get(p) or {}).get("purchasePrice", 0), f"{prosumer.get('id')} {p} purchase price", 0)
            for p in ("offPeak", "midPeak", "peak")
        ]
        tou_sell = [
            _number((periods.get(p) or {}).get("sellingPrice", 0), f"{prosumer.get('id')} {p} selling price", 0)
            for p in ("offPeak", "midPeak", "peak")
        ]

        rows.append([
            _number(prosumer.get("alpha"), "Alpha", minimum=0),
            _number(prosumer.get("MPW_PV", 15), "MPW_PV", minimum=0),
            _number(prosumer.get("MPW_WT", 15), "MPW_WT", minimum=0),
            _number(prosumer.get("ME_B", 10), "ME_B", minimum=0),
            _number(prosumer.get("pv", 0), "PV", minimum=0),
            _number(prosumer.get("wind", 0), "Wind", minimum=0),
            _number(prosumer.get("battery", 0), "Battery", minimum=0),
            tariff_codes[tariff_type],
            fixed_buy,
            fixed_sell,
            *tou_buy,
            *tou_sell,
        ])

    if not np.isclose(sum(row[0] for row in rows), 1.0, atol=0.001):
        raise SimulationInputError("The sum of prosumer alpha shares must equal 1.00.")
    return np.asarray(rows, dtype=float).T, ids


def _build_community_parameters(community: dict[str, Any]) -> pd.DataFrame:
    names = [
        "UIC_PV", "UL_PV", "UIC_WT", "UL_WT", "UIC_B", "UL_B",
        "MCH", "MDCH", "PR", "pw_pv_pr", "pw_wt_pr", "ic_pr",
        "BP_charging_allowed", "CO2_eq_upfront_PV", "CO2_eq_upfront_WT",
        "CO2_eq_upfront_batt", "CO2_eq_emission_grid",
    ]
    values = [
        _number(community.get("pvCost"), "Solar PV investment cost", 0),
        _number(community.get("pvLife"), "Solar PV lifetime", 1),
        _number(community.get("windCost"), "Wind investment cost", 0),
        _number(community.get("windLife"), "Wind lifetime", 1),
        _number(community.get("batteryCost"), "Battery investment cost", 0),
        _number(community.get("batteryLife"), "Battery lifetime", 1),
        0.15, 0.15, 1.0,
        _number(community.get("communityPv"), "Community PV capacity", 0),
        _number(community.get("communityWind"), "Community wind capacity", 0),
        _number(community.get("communityBattery"), "Community battery capacity", 0),
        _number(community.get("batteryChargePrice"), "Battery charging threshold", 0),
        1887.0, 1235.0, 55.0, 0.308,
    ]
    return pd.DataFrame({"Value": values}, index=names)


def _build_doe(configuration: dict[str, Any]) -> tuple[pd.DataFrame, str]:
    alternatives = configuration["alternatives"]

    selected_months = alternatives.get("selectedMonths")
    if not isinstance(selected_months, list) or not selected_months:
        raise SimulationInputError("Select at least one month.")
    if any(month not in MONTHS for month in selected_months):
        raise SimulationInputError("One or more selected months are not supported.")
    months = [month for month in MONTHS if month in selected_months]

    selected_p2p = alternatives.get("selectedP2P")
    if not isinstance(selected_p2p, list):
        raise SimulationInputError("Selected P2P methods must be a list.")
    if any(method not in P2P_METHODS for method in selected_p2p):
        raise SimulationInputError("One or more P2P methods are not supported.")

    baseline_p2p = configuration["community"].get("p2pRule")
    if baseline_p2p not in P2P_METHODS:
        raise SimulationInputError("The community P2P method is not valid.")

    p2p_values = list(dict.fromkeys(P2P_METHODS[method] for method in selected_p2p))
    baseline_p2p = P2P_METHODS[baseline_p2p]
    if baseline_p2p not in p2p_values:
        p2p_values.insert(0, baseline_p2p)

    doe = pd.DataFrame(itertools.product(months, p2p_values), columns=["Month", "P2P Method"])
    doe.index.name = "Experiment_ID"
    return doe, baseline_p2p


def _validate_configuration(
    configuration: dict[str, Any],
    upload_files: dict[str, UploadFile],
) -> None:
    data_source = configuration["data"].get("source")
    if data_source not in ("example", "custom"):
        raise SimulationInputError("Select either the example or custom generation data source.")
    if data_source == "custom" and not {"solar_file", "wind_file"}.issubset(upload_files):
        raise SimulationInputError("Upload both solar and wind generation CSV files.")

    prosumers = configuration["prosumers"]
    if not 1 <= len(prosumers) <= 1000:
        raise SimulationInputError("The simulation requires between 1 and 1,000 prosumers.")

    for index, prosumer in enumerate(prosumers):
        prosumer_name = prosumer.get("id", index + 1)
        prefix = f"prosumer_{index}"

        consumption_source = prosumer.get("consumption", {}).get("source")
        if consumption_source not in ("profile", "file"):
            raise SimulationInputError(f"Invalid consumption source for {prosumer_name}.")
        if consumption_source == "file" and f"{prefix}_consumption_file" not in upload_files:
            raise SimulationInputError(f"Upload a consumption CSV file for {prosumer_name}.")

        tariff = prosumer.get("tariff", {})
        if tariff.get("type") == "dynamic":
            price_source = tariff.get("priceSource")
            if price_source not in ("example", "custom"):
                raise SimulationInputError(f"Invalid dynamic tariff source for {prosumer_name}.")
            if price_source == "custom" and not {
                f"{prefix}_purchase_file",
                f"{prefix}_selling_file",
            }.issubset(upload_files):
                raise SimulationInputError(
                    f"Upload both dynamic tariff price files for {prosumer_name}."
                )


def _map_kpis(raw: dict[str, Any], key_map: dict[str, str]) -> dict[str, float | None]:
    mapped: dict[str, float | None] = {}
    for orig_name, value in raw.items():
        api_key = key_map.get(orig_name, orig_name)
        try:
            num = float(value)
            mapped[api_key] = num if np.isfinite(num) else None
        except (TypeError, ValueError):
            mapped[api_key] = None
    return mapped


def _remap_prosumer_keys(
    data: dict[str, dict[str, Any]],
    id_map: dict[str, str],
) -> dict[str, dict[str, Any]]:
    return {
        id_map.get(str(key).strip(), str(key).strip()): value
        for key, value in data.items()
    }


def _build_simulation_meta(configuration: dict[str, Any]) -> tuple[str, str, str]:
    now = datetime.now().astimezone()
    created_at = now.isoformat(timespec="seconds")
    raw_name = str(configuration.get("simulationName") or "").strip()
    name = raw_name or f"Simulation {now.strftime('%Y-%m-%d %H:%M')}"
    slug = _slugify_simulation_name(raw_name)
    short_uid = uuid.uuid4().hex[:6]
    prefix = now.strftime("%Y-%m-%d_%H-%M-%S")
    simulation_id = f"{prefix}_{slug}_{short_uid}" if slug else f"{prefix}_{short_uid}"
    return simulation_id, name, created_at


# ============================================================
# BACKGROUND WORKER & FIFO QUEUE
# ============================================================
def _run_simulation(
    simulation_id: str,
    user_id: str,
    doe: pd.DataFrame,
    baseline_p2p: str,
    prosumer_matrix: np.ndarray,
    prosumer_ids: list[str],
    community_parameters: pd.DataFrame,
    master_data_map: dict[str, Any],
    cancel_event: threading.Event,
) -> None:
    prosumers_count = int(prosumer_matrix.shape[1])
    scenarios_count = int(len(doe))
    unique_p2p = list(dict.fromkeys(str(v).strip() for v in doe["P2P Method"].tolist()))
    p2p_to_exp_id = {p2p: f"experiment_{idx}" for idx, p2p in enumerate(unique_p2p, start=1)}
    prosumer_id_map = {f"P{idx + 1}": pid for idx, pid in enumerate(prosumer_ids)}

    try:
        from CoreModules.doe_engine import fullfactorial_app

        if cancel_event.is_set():
            raise RuntimeError("Simulation cancelled by user.")

        db.update_simulation(
            simulation_id,
            status="running",
            baseline_p2p=baseline_p2p,
            prosumers_count=prosumers_count,
            scenarios_count=scenarios_count,
            total_experiments=scenarios_count,
            current_experiment=0,
            progress_percentage=0.0,
        )

        def _on_experiment_done(
            run_order: int,
            p2p_method: str,
            period: str,
            factors: dict[str, Any],
            comm_mean: dict[str, Any],
            pros_mean: dict[str, dict[str, Any]],
            intermediates_mean: dict[str, dict[str, Any]],
            current_experiment: int,
            total_experiments: int,
        ) -> None:
            if cancel_event.is_set():
                return

            remapped_pros_mean = _remap_prosumer_keys(pros_mean, prosumer_id_map)
            remapped_intermediates = _remap_prosumer_keys(intermediates_mean, prosumer_id_map)

            comm_kpis = _map_kpis(comm_mean, db.COMMUNITY_KPI_KEYS)
            pros_kpis = {
                pid: _map_kpis(kpis, db.PROSUMER_KPI_KEYS)
                for pid, kpis in remapped_pros_mean.items()
            }
            comm_inter = {
                key: sum(float(vals.get(key, 0.0)) for vals in remapped_intermediates.values())
                for key in db.ADDITIVE_INTERMEDIATES + db.FIXED_INTERMEDIATES
            }

            db.save_monthly_experiment_result(
                simulation_id=simulation_id,
                experiment_id=p2p_to_exp_id[p2p_method],
                run_order=run_order,
                p2p_method=p2p_method,
                period=period,
                community_kpis_mean=comm_kpis,
                community_intermediates=comm_inter,
                prosumer_kpis_mean=pros_kpis,
                prosumer_intermediates=remapped_intermediates,
            )

            pct = (100.0 * current_experiment / total_experiments) if total_experiments else 0.0
            db.update_simulation(
                simulation_id,
                current_experiment=current_experiment,
                total_experiments=total_experiments,
                progress_percentage=round(pct, 2),
            )

        fullfactorial_app(
            doe_matrix=doe,
            number_iterations=30,
            prosumer_based_data=prosumer_matrix,
            df_EC_parameters=community_parameters,
            master_data_map=master_data_map,
            seed=10,
            experiment_timestamp=simulation_id,
            cancel_event=cancel_event,
            on_experiment_done=_on_experiment_done,
        )

        if cancel_event.is_set():
            raise RuntimeError("Simulation cancelled by user.")

        for p2p_method in unique_p2p:
            db.compute_and_save_annual_results(simulation_id, p2p_method)

        db.update_simulation(
            simulation_id,
            status="completed",
            current_experiment=scenarios_count,
            progress_percentage=100.0,
            error_message=None,
        )
    except Exception as error:
        if cancel_event.is_set():
            _logger.info("Community simulation %s cancelled and deleted.", simulation_id)
            db.delete_user_simulation(simulation_id, user_id)
        else:
            _logger.exception("Community simulation %s failed.", simulation_id)
            db.update_simulation(simulation_id, status="failed", error_message=str(error))
    finally:
        with _events_lock:
            _cancel_events.pop(simulation_id, None)


def _worker_loop() -> None:
    while True:
        job = _simulation_queue.get()
        simulation_id = job["simulation_id"]
        user_id = job["user_id"]
        cancel_event: threading.Event = job["cancel_event"]

        try:
            if cancel_event.is_set():
                _logger.info("Skipping and deleting cancelled queued simulation %s.", simulation_id)
                db.delete_user_simulation(simulation_id, user_id)
                with _events_lock:
                    _cancel_events.pop(simulation_id, None)
                continue

            _run_simulation(
                simulation_id=simulation_id,
                user_id=user_id,
                doe=job["doe"],
                baseline_p2p=job["baseline_p2p"],
                prosumer_matrix=job["prosumer_matrix"],
                prosumer_ids=job["prosumer_ids"],
                community_parameters=job["community_parameters"],
                master_data_map=job["master_data_map"],
                cancel_event=cancel_event,
            )
        finally:
            _simulation_queue.task_done()


def _ensure_worker_started() -> None:
    global _worker_thread
    with _worker_lock:
        if _worker_thread is None or not _worker_thread.is_alive():
            _worker_thread = threading.Thread(
                target=_worker_loop,
                name="simulation-queue-worker",
                daemon=True,
            )
            _worker_thread.start()


# ============================================================
# PUBLIC SERVICE API
# ============================================================
def start_simulation(
    configuration: dict[str, Any],
    upload_files: dict[str, Any],
    user_id: str,
) -> str:
    db.init_db()
    _validate_configuration(configuration, upload_files)
    master_data_map = _prepare_inputs(configuration, upload_files)
    prosumer_matrix, prosumer_ids = _build_prosumer_matrix(configuration["prosumers"])
    community_parameters = _build_community_parameters(configuration["community"])
    doe, baseline_p2p = _build_doe(configuration)

    simulation_id, name, created_at = _build_simulation_meta(configuration)
    cancel_event = threading.Event()

    db.create_simulation(
        simulation_id=simulation_id,
        name=name,
        created_at=created_at,
        config=configuration,
        prosumers_count=int(prosumer_matrix.shape[1]),
        user_id=user_id,
    )
    db.update_simulation(
        simulation_id,
        status="pending",
        total_experiments=len(doe),
        scenarios_count=len(doe),
        baseline_p2p=baseline_p2p,
    )

    with _events_lock:
        _cancel_events[simulation_id] = cancel_event

    _simulation_queue.put({
        "simulation_id": simulation_id,
        "user_id": user_id,
        "doe": doe,
        "baseline_p2p": baseline_p2p,
        "prosumer_matrix": prosumer_matrix,
        "prosumer_ids": prosumer_ids,
        "community_parameters": community_parameters,
        "master_data_map": master_data_map,
        "cancel_event": cancel_event,
    })
    _ensure_worker_started()

    return simulation_id


def get_simulation_status(simulation_id: str, user_id: str) -> dict[str, Any] | None:
    row = db.get_user_simulation(simulation_id, user_id)
    if row is None:
        return None
    return {
        "simulation_id": row["id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "status": row["status"],
        "current_experiment": row["current_experiment"],
        "total_experiments": row["total_experiments"],
        "prosumers_count": row["prosumers_count"],
        "progress_percentage": row["progress_percentage"],
        "start_time": row["created_at"],
        "error": row["error_message"],
    }


def cancel_simulation(simulation_id: str, user_id: str) -> dict[str, Any]:
    status = get_simulation_status(simulation_id, user_id)
    if status is None:
        raise KeyError(f"Simulation '{simulation_id}' not found.")
    if status["status"] not in ("pending", "running"):
        raise ValueError(f"Simulation '{simulation_id}' is not currently running.")

    with _events_lock:
        event = _cancel_events.get(simulation_id)
        if event is not None:
            event.set()

    # Si encara estava a la cua (pending), s'esborra a l'instant de la BD
    # i el worker la saltarà quan li toqui gràcies a event.set()
    if status["status"] == "pending" or event is None:
        db.delete_user_simulation(simulation_id, user_id)
        with _events_lock:
            _cancel_events.pop(simulation_id, None)

    return status