from __future__ import annotations

import itertools
import json
import logging
import re
import threading
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any
from starlette.datastructures import UploadFile

import numpy as np
import pandas as pd
import calendar
import unicodedata
import shutil

BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = BACKEND_ROOT / "Datasets" / "Default"

_jobs: dict[str, dict[str, Any]] = {}
_jobs_lock = threading.Lock()
_simulation_lock = threading.Lock()
_logger = logging.getLogger(__name__)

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
PROFILE_NAMES = (
    "Working couple",
    "Family with 3 children",
    "Couple, 1 child and 2 grandparents",
    "Single retiree",
    "Retired couple",
)
CONSUMPTION_PROFILES = {
    "working_couple_2": "ConsumptionProsumer1.csv",
    "family_3_children_5": "ConsumptionProsumer2.csv",
    "couple_child_grandparents_5": "ConsumptionProsumer3.csv",
    "single_retiree_1": "ConsumptionProsumer4.csv",
    "retired_couple_2": "ConsumptionProsumer5.csv",
}


class SimulationBusyError(Exception):
    pass


class SimulationInputError(ValueError):
    pass

def _slugify_simulation_name(name: str) -> str:
    normalized = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", normalized).strip("-_").lower()
    return slug[:48]

def _write_progress_file(status: dict[str, Any]) -> None:
    progress_path = BACKEND_ROOT / "Results" / "current_simulation_status.json"
    progress_path.parent.mkdir(parents=True, exist_ok=True)
    with progress_path.open("w", encoding="utf-8") as file:
        json.dump(status, file)


def _number(value: Any, label: str, minimum: float | None = None) -> float:
    try:
        number = float(str(value).strip().replace(",", "."))
    except (TypeError, ValueError) as error:
        raise SimulationInputError(f"{label} must be a number.") from error
    if not np.isfinite(number) or (minimum is not None and number < minimum):
        requirement = f" and at least {minimum:g}" if minimum is not None else ""
        raise SimulationInputError(f"{label} must be finite{requirement}.")
    return number


def _read_hourly_csv(file, label: str, unit: str, allow_negative=False) -> np.ndarray:
    try:
        if hasattr(file, "seek"):
            file.seek(0)
        first_line = file.readline()
        if isinstance(first_line, bytes):
            first_line = first_line.decode("utf-8-sig", errors="replace")
        sep = ";" if first_line.count(";") >= first_line.count(",") else ","

        if hasattr(file, "seek"): file.seek(0)
        frame = pd.read_csv(file, sep=sep)
    except Exception as error:
        raise SimulationInputError(f"Could not read {label} CSV: {error}") from error

    columns = {str(column).strip().lower(): column for column in frame.columns}
    if "datetime" not in columns or "value" not in columns or len(frame.columns) != 2:
        raise SimulationInputError(
            f"{label} CSV must contain exactly two columns: 'Datetime' and 'Value'."
        )

    dates = pd.to_datetime(frame[columns["datetime"]], errors="coerce")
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

    # Si target_year és de traspàs i series no (8760h), inserim el 29 de febrer copiant el 28 de febrer
    if calendar.isleap(target_year) and len(series) == 8760:
        feb28_mask = (dates.month == 2) & (dates.day == 28)
        feb28_rows = series[feb28_mask].copy()
        insert_pos = int(np.where(feb28_mask)[0][-1]) + 1
        series = np.insert(series, insert_pos, feb28_rows, axis=0)
    elif not calendar.isleap(target_year) and len(series) == 8784:
        keep_mask = ~((dates.month == 2) & (dates.day == 29))
        series = series[keep_mask]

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

    # Generation files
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

    raw_series["Solar"] = solar
    raw_series["Wind"] = wind
    raw_series["BP"] = buying
    raw_series["SP"] = selling

    # Consumption files
    prosumers = configuration["prosumers"]
    process_function = getattr(
        process_consumption_one_prosumer,
        "__wrapped__",
        process_consumption_one_prosumer,
    )

    for index, prosumer in enumerate(prosumers):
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
            consumption_path = DEFAULT_DATASET / filename
            profile = process_function(str(consumption_path))

        elif consumption["source"] == "file":
            consumption_file = uploads.get(f"{prefix}_consumption_file")
            if consumption_file is None:
                raise SimulationInputError(
                    f"Missing consumption CSV for {prosumer_name}."
                )
            profile = _read_hourly_csv(consumption_file.file, "Consumption", "kWh")
            custom_years.add(int(pd.to_datetime(profile[0, 0]).year))
        else:
            raise SimulationInputError(
                f"Invalid consumption source for {prosumer_name}."
            )

        raw_series[f"C{index + 1}"] = profile

        # Tariff files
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

    master_data_map = {
        key: split_into_months(_align_series_year(series, target_year))
        for key, series in raw_series.items()
    }

    return master_data_map

def _build_prosumer_matrix(prosumers):
        
    ids = [str(prosumer.get("id", "")).strip() for prosumer in prosumers]
    if any(not prosumer_id for prosumer_id in ids) or len(set(ids)) != len(ids):
        raise SimulationInputError("Every prosumer must have a unique, non-empty ID.")

    tariff_codes = {
        "fixed": 1,
        "time_of_use": 2,
        "dynamic": 3,
    }

    rows = []
    for prosumer in prosumers:
        tariff = prosumer.get("tariff") or {}
        tariff_type = tariff.get("type")
        if tariff_type not in tariff_codes:
            raise SimulationInputError(
                f"Invalid tariff type for {prosumer.get('id', 'prosumer')}."
            )

        fixed_buy = _number(
            tariff.get("purchasePrice", 0),
            f"{prosumer.get('id')} purchase price",
            0,
        )
        fixed_sell = _number(
            tariff.get("sellingPrice", 0),
            f"{prosumer.get('id')} selling price",
            0,
        )

        tou_buy = []
        tou_sell = []

        periods = tariff.get("periods") or {}

        for period in ("offPeak", "midPeak", "peak"):
            values = periods.get(period) or {}

            tou_buy.append(
                _number(values.get("purchasePrice", 0), f"{prosumer.get('id')} {period} purchase price", 0)
            )
            tou_sell.append(
                _number(values.get("sellingPrice", 0), f"{prosumer.get('id')} {period} selling price", 0)
            )
        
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
    return np.asarray(rows, dtype=float).T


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


def _build_doe(configuration: dict[str, Any], prosumers: list[dict[str, Any]]):
    alternatives = configuration["alternatives"]

    selected_months = alternatives.get("selectedMonths")
    if not isinstance(selected_months, list) or not selected_months:
        raise SimulationInputError("Select at least one month.")
    invalid_months = [month for month in selected_months if month not in MONTHS]
    if invalid_months:
        raise SimulationInputError("One or more selected months are not supported.")
    months = [month for month in MONTHS if month in selected_months]
    if not months:
        raise SimulationInputError("Select at least one month to simulate.")

    selected_p2p = alternatives.get("selectedP2P")
    if not isinstance(selected_p2p, list):
        raise SimulationInputError("Selected P2P methods must be a list.")

    invalid_p2p = [
        method for method in selected_p2p
        if method not in P2P_METHODS
    ]
    if invalid_p2p:
        raise SimulationInputError("One or more P2P methods are not supported.")

    baseline_p2p = configuration["community"].get("p2pRule")
    if baseline_p2p not in P2P_METHODS:
        raise SimulationInputError(
            "The community P2P method is not valid."
        )

    p2p_values = list(dict.fromkeys(P2P_METHODS[method] for method in selected_p2p))
    baseline_p2p = P2P_METHODS[baseline_p2p]
    if baseline_p2p not in p2p_values:
        p2p_values.insert(0, baseline_p2p)
    
    doe = pd.DataFrame(
        itertools.product(months, p2p_values),
        columns=["Month", "P2P Method"],
    )
    doe.index.name = "Experiment_ID"

    return doe, baseline_p2p



def _validate_configuration(
    configuration: dict[str, Any],
    upload_files: dict[str, UploadFile],
) -> None:
    
    data = configuration["data"]
    data_source = data.get("source")
    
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

        consumption = prosumer.get("consumption", {})
        consumption_source = consumption.get("source")

        if consumption_source not in ("profile", "file"):
            raise SimulationInputError(
                f"Invalid consumption source for {prosumer_name}."
            )

        if consumption_source == "file":
            consumption_file = f"{prefix}_consumption_file"
            if consumption_file not in upload_files:
                raise SimulationInputError(
                    f"Upload a consumption CSV file for {prosumer_name}."
                )

        tariff = prosumer.get("tariff", {})

        if tariff.get("type") == "dynamic":
            price_source = tariff.get("priceSource")
            if price_source not in ("example", "custom"):
                raise SimulationInputError(
                    f"Invalid dynamic tariff source for {prosumer_name}."
                )

            if price_source == "custom":
                required_files = {
                    f"{prefix}_purchase_file",
                    f"{prefix}_selling_file",
                }
                if not required_files.issubset(upload_files):
                    raise SimulationInputError(
                        f"Upload both dynamic tariff price files for {prosumer_name}."
                    )

_cancel_events: dict[str, threading.Event] = {}


def _run_simulation(
    simulation_id: str,
    name: str,
    created_at: str,
    doe: pd.DataFrame,
    baseline_p2p: str,
    prosumer_matrix: np.ndarray,
    community_parameters: pd.DataFrame,
    master_data_map: dict[str, Any],
    cancel_event: threading.Event,
):
    sim_dir = BACKEND_ROOT / "Results" / "Results_DOE" / simulation_id
    prosumers_count = int(prosumer_matrix.shape[1])
    scenarios_count = int(len(doe))

    try:
        from CoreModules.doe_engine import fullfactorial_app

        if cancel_event.is_set():
            raise RuntimeError("Simulation cancelled by user.")

        with _jobs_lock:
            _jobs[simulation_id].update(
                status="running",
                total_experiments=scenarios_count,
                prosumers_count=prosumers_count,
            )

        if not cancel_event.is_set():
            _write_progress_file({
                "status": "running",
                "current": 0,
                "total": scenarios_count,
                "start_time": created_at,
            })

        results = fullfactorial_app(
            doe_matrix=doe,
            number_iterations=200,
            prosumer_based_data=prosumer_matrix,
            df_EC_parameters=community_parameters,
            master_data_map=master_data_map,
            seed=10,
            experiment_timestamp=simulation_id,
            cancel_event=cancel_event,
        )

        if cancel_event.is_set():
            raise RuntimeError("Simulation cancelled by user.")

        if not isinstance(results, tuple) or len(results) != 2:
            raise RuntimeError("The simulation engine did not return community and prosumer results.")

        community_results, prosumer_results = results
        if len(community_results) < scenarios_count or len(prosumer_results) < scenarios_count:
            raise RuntimeError("The simulation engine stopped before completing every experiment.")

        sim_dir.mkdir(parents=True, exist_ok=True)
        (sim_dir / "metadata.json").write_text(
            json.dumps(
                {
                    "id": simulation_id,
                    "name": name,
                    "created_at": created_at,
                    "baseline_p2p": baseline_p2p,
                    "prosumers_count": prosumers_count,
                    "scenarios_count": scenarios_count,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

        _write_progress_file({"status": "completed", "current": scenarios_count, "total": scenarios_count})
        with _jobs_lock:
            _jobs[simulation_id].update(
                status="completed",
                current_experiment=scenarios_count,
                progress_percentage=100.0,
            )
    except Exception as error:
        if cancel_event.is_set():
            _logger.info("Community simulation %s was cancelled.", simulation_id)
            shutil.rmtree(sim_dir, ignore_errors=True)
            with _jobs_lock:
                if simulation_id in _jobs:
                    _jobs[simulation_id].update(status="cancelled", error=None)
            try:
                _write_progress_file({"status": "cancelled"})
            except OSError:
                pass
        else:
            _logger.exception("Community simulation %s failed.", simulation_id)
            with _jobs_lock:
                if simulation_id in _jobs:
                    _jobs[simulation_id].update(status="failed", error=str(error))
            try:
                _write_progress_file({"status": "failed", "error": str(error)})
            except OSError:
                _logger.exception("Could not persist failure status for simulation %s.", simulation_id)
    finally:
        with _jobs_lock:
            _cancel_events.pop(simulation_id, None)
        _simulation_lock.release()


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


def start_simulation(configuration: dict[str, Any], upload_files: dict[str, Any]) -> str:
    if not _simulation_lock.acquire(blocking=False):
        raise SimulationBusyError("Another community simulation is already running.")

    simulation_id, name, created_at = _build_simulation_meta(configuration)
    cancel_event = threading.Event()
    prosumers_count = len(configuration.get("prosumers") or [])

    with _jobs_lock:
        _cancel_events[simulation_id] = cancel_event
        _jobs[simulation_id] = {
            "simulation_id": simulation_id,
            "name": name,
            "created_at": created_at,
            "status": "pending",
            "current_experiment": 0,
            "total_experiments": None,
            "prosumers_count": prosumers_count,
            "progress_percentage": 0.0,
            "error": None,
        }

    try:
        _validate_configuration(configuration, upload_files)
        master_data_map = _prepare_inputs(configuration, upload_files)
        prosumer_matrix = _build_prosumer_matrix(configuration["prosumers"])
        community_parameters = _build_community_parameters(configuration["community"])
        doe, baseline_p2p = _build_doe(configuration, configuration["prosumers"])

        with _jobs_lock:
            _jobs[simulation_id].update(
                status="running",
                total_experiments=len(doe),
                prosumers_count=int(prosumer_matrix.shape[1]),
            )

        _write_progress_file({"status": "running", "current": 0, "total": len(doe), "start_time": created_at})

        worker = threading.Thread(
            target=_run_simulation,
            args=(
                simulation_id,
                name,
                created_at,
                doe,
                baseline_p2p,
                prosumer_matrix,
                community_parameters,
                master_data_map,
                cancel_event,
            ),
            name=f"community-simulation-{simulation_id}",
            daemon=True,
        )
        worker.start()
    except Exception:
        with _jobs_lock:
            _jobs.pop(simulation_id, None)
            _cancel_events.pop(simulation_id, None)
        _simulation_lock.release()
        raise

    return simulation_id


def get_simulation_status(simulation_id: str) -> dict[str, Any] | None:
    with _jobs_lock:
        job = _jobs.get(simulation_id)
        if job is None:
            return None
        status = dict(job)
        event = _cancel_events.get(simulation_id)

    if event is not None and event.is_set():
        status["status"] = "cancelled"
        return status

    if status["status"] == "running":
        progress_path = BACKEND_ROOT / "Results" / "current_simulation_status.json"
        if progress_path.exists():
            try:
                with progress_path.open("r", encoding="utf-8") as file:
                    progress = json.load(file)
                if progress.get("status") == "running":
                    current = int(progress.get("current", 0))
                    total = int(progress.get("total", status.get("total_experiments") or 0))
                    status["current_experiment"] = current
                    status["total_experiments"] = total
                    status["progress_percentage"] = (100.0 * current / total) if total else 0.0
            except (ValueError, TypeError, OSError):
                _logger.exception("Could not read progress data for simulation %s.", simulation_id)
    return status


def list_active_simulations() -> list[dict[str, Any]]:
    with _jobs_lock:
        active_ids = [
            sim_id
            for sim_id, job in _jobs.items()
            if job.get("status") in ("pending", "running")
            and not (_cancel_events.get(sim_id) and _cancel_events[sim_id].is_set())
        ]

    active_items: list[dict[str, Any]] = []
    for sim_id in active_ids:
        status = get_simulation_status(sim_id)
        if status and status.get("status") in ("pending", "running"):
            active_items.append({
                "id": status["simulation_id"],
                "name": status["name"],
                "created_at": status["created_at"],
                "status": status["status"],
                "current_experiment": status.get("current_experiment"),
                "total_experiments": status.get("total_experiments"),
                "scenarios_count": status.get("total_experiments"),
                "prosumers_count": status.get("prosumers_count"),
                "progress_percentage": status.get("progress_percentage", 0.0),
            })
    return active_items


def cancel_simulation(simulation_id: str) -> dict[str, Any]:
    with _jobs_lock:
        job = _jobs.get(simulation_id)
        if job is None:
            raise KeyError(f"Simulation '{simulation_id}' not found.")
        if job.get("status") not in ("pending", "running", "cancelling"):
            raise ValueError(f"Simulation '{simulation_id}' is not currently running.")

        event = _cancel_events.get(simulation_id)
        if event is not None:
            event.set()
        job["status"] = "cancelled"
        job["error"] = None
        snapshot = dict(job)

    sim_dir = BACKEND_ROOT / "Results" / "Results_DOE" / simulation_id
    shutil.rmtree(sim_dir, ignore_errors=True)

    try:
        _write_progress_file({"status": "cancelled"})
    except OSError:
        pass

    return snapshot


def validate_upload_name(field_name: str, filename: str) -> None:
    if not filename.lower().endswith(".csv"):
        raise SimulationInputError(f"{field_name} must be a CSV file.")

    if field_name not in ("solar_file", "wind_file") and not re.fullmatch(
        r"prosumer_\d+_(consumption_file|purchase_file|selling_file)",
        field_name,
    ):
        raise SimulationInputError(
            f"Unexpected uploaded file field '{field_name}'."
        )