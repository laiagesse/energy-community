from __future__ import annotations

import itertools
import json
import logging
import re
import tempfile
import threading
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = BACKEND_ROOT / "Datasets" / "Default"
MAX_EXPERIMENTS = 600
MAX_UPLOAD_SIZE = 20 * 1024 * 1024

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


class SimulationBusyError(Exception):
    pass


class SimulationInputError(ValueError):
    pass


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


def _read_hourly_csv(path: Path, label: str, unit: str) -> np.ndarray:
    try:
        frame = pd.read_csv(path, sep=";")
    except Exception as error:
        raise SimulationInputError(f"Could not read {label} CSV: {error}") from error

    columns = {str(column).strip().lower(): column for column in frame.columns}
    if "datetime" not in columns or "value" not in columns or len(frame.columns) != 2:
        raise SimulationInputError(
            f"{label} CSV must contain exactly the columns 'datetime' and 'value', separated by semicolons."
        )

    dates = pd.to_datetime(frame[columns["datetime"]], errors="coerce")
    values = pd.to_numeric(frame[columns["value"]], errors="coerce")
    if dates.isna().any() or values.isna().any():
        raise SimulationInputError(f"{label} CSV contains invalid dates or numeric values.")
    if len(frame) != 8760 or dates.dt.year.nunique() != 1 or int(dates.dt.year.iloc[0]) != 2023:
        raise SimulationInputError(f"{label} CSV must contain 8,760 hourly records for calendar year 2023.")
    if dates.duplicated().any() or not dates.is_monotonic_increasing:
        raise SimulationInputError(f"{label} timestamps must be unique and in ascending order.")
    if not (dates.diff().dropna() == pd.Timedelta(hours=1)).all():
        raise SimulationInputError(f"{label} must contain consecutive hourly timestamps.")
    numeric_values = values.to_numpy(dtype=float)
    if not np.isfinite(numeric_values).all():
        raise SimulationInputError(f"{label} values must be finite {unit}.")
    if np.any(numeric_values < 0):
        raise SimulationInputError(f"{label} values must be non-negative {unit}.")

    result = np.empty((len(frame), 2), dtype=object)
    result[:, 0] = dates.to_numpy()
    result[:, 1] = numeric_values
    return result


def _read_consumption(path: Path) -> np.ndarray:
    from CoreModules.Data_processing import process_consumption_one_prosumer

    try:
        values = process_consumption_one_prosumer(str(path))
    except Exception as error:
        raise SimulationInputError(f"Could not process consumption CSV '{path.name}': {error}") from error
    if len(values) != 8760:
        raise SimulationInputError(
            f"Consumption CSV '{path.name}' must cover all of 2023 and produce 8,760 hourly records."
        )
    return values


def _default_inputs():
    from CoreModules.Data_processing import (
        loading_all_consumptions,
        process_esios_price_data,
        process_ninja_wind_data,
        process_pvgis_data,
    )

    solar = process_pvgis_data(str(DEFAULT_DATASET / "Photovoltaic_generation_data_EU_PVGIS.csv"))
    wind = process_ninja_wind_data(str(DEFAULT_DATASET / "Wind_generation_data_Ninja_database.csv"))
    buying = process_esios_price_data(str(DEFAULT_DATASET / "Spanish_Buying_price_ESIOS.csv"), "Buying Price")
    selling = process_esios_price_data(str(DEFAULT_DATASET / "Spanish_Selling_price_ESIOS.csv"), "Selling Price")
    consumptions = loading_all_consumptions(
        str(DEFAULT_DATASET / "ConsumptionProsumer"),
        5,
    )
    return solar, wind, buying, selling, consumptions


def _profile_index(value: Any, fallback_index: int) -> int:
    normalized = str(value or "").lower()
    for index, name in enumerate(PROFILE_NAMES):
        if name.lower() in normalized:
            return index
    if not normalized:
        return fallback_index % len(PROFILE_NAMES)
    raise SimulationInputError(
        f"Unsupported example consumption profile '{value}'. Select one of the supplied example profiles or upload a CSV."
    )


def _prepare_inputs(configuration: dict[str, Any], uploads: dict[str, Path]):
    from CoreModules.Data_processing import split_into_months

    data = configuration["data"]
    prosumers = configuration["prosumers"]
    if not 1 <= len(prosumers) <= 1000:
        raise SimulationInputError("The simulation requires between 1 and 1,000 prosumers.")

    if data.get("source") == "custom":
        if "solar_file" not in uploads or "wind_file" not in uploads:
            raise SimulationInputError("Upload both solar and wind generation CSV files.")
        solar = _read_hourly_csv(uploads["solar_file"], "Solar generation", "kWh/kW")
        wind = _read_hourly_csv(uploads["wind_file"], "Wind generation", "kWh/kW")
        _, _, buying, selling, default_consumptions = _default_inputs()
    elif data.get("source") in ("example", "default"):
        solar, wind, buying, selling, default_consumptions = _default_inputs()
    else:
        raise SimulationInputError("Select either the example or custom generation data source.")

    master_data_map = {
        "Solar": split_into_months(solar),
        "Wind": split_into_months(wind),
        "BP": split_into_months(buying),
        "SP": split_into_months(selling),
    }

    for index, prosumer in enumerate(prosumers):
        consumption_path = uploads.get(f"prosumer_{index}_consumption")
        if consumption_path is not None:
            profile = _read_consumption(consumption_path)
        else:
            profile_index = _profile_index(prosumer.get("consumption"), index)
            profile = default_consumptions[profile_index]
        master_data_map[f"C{index + 1}"] = split_into_months(profile)

        if prosumer.get("tariff") == "Dynamic" and prosumer.get("tariffDetails", {}).get("dynamicSource") == "upload":
            buy_path = uploads.get(f"prosumer_{index}_buy")
            sell_path = uploads.get(f"prosumer_{index}_sell")
            if buy_path is None or sell_path is None:
                raise SimulationInputError(f"Upload both dynamic tariff price files for {prosumer.get('id', index + 1)}.")
            master_data_map[f"BP{index + 1}"] = split_into_months(
                _read_hourly_csv(buy_path, "Buying price", "€/kWh")
            )
            master_data_map[f"SP{index + 1}"] = split_into_months(
                _read_hourly_csv(sell_path, "Selling price", "€/kWh")
            )

    return master_data_map


def _build_prosumer_matrix(prosumers: list[dict[str, Any]]) -> np.ndarray:
    ids = [str(prosumer.get("id", "")).strip() for prosumer in prosumers]
    if any(not prosumer_id for prosumer_id in ids) or len(set(ids)) != len(ids):
        raise SimulationInputError("Every prosumer must have a unique, non-empty ID.")

    rows = []
    for index, prosumer in enumerate(prosumers):
        tariff_name = prosumer.get("tariff")
        tariff_code = {"Fixed": 1, "Time-of-use": 2, "Dynamic": 3}.get(tariff_name)
        if tariff_code is None:
            raise SimulationInputError(f"Unsupported tariff for {prosumer.get('id', index + 1)}.")

        details = prosumer.get("tariffDetails") or {}
        fixed_buy = _number(details.get("buy", 0.1699), f"{prosumer.get('id')} purchase price", 0)
        fixed_sell = _number(details.get("sell", 0.08), f"{prosumer.get('id')} selling price", 0)
        tou_buy = []
        tou_sell = []
        default_prices = {
            "Off-peak": (0.1279, 0.07),
            "Mid-peak": (0.1677, 0.08),
            "Peak": (0.2186, 0.10),
        }
        for period in ("Off-peak", "Mid-peak", "Peak"):
            values = details.get(period) or {}
            default_buy, default_sell = default_prices[period]
            tou_buy.append(_number(values.get("purchasePrice", default_buy), f"{prosumer.get('id')} {period} purchase price", 0))
            tou_sell.append(_number(values.get("sellingPrice", default_sell), f"{prosumer.get('id')} {period} selling price", 0))

        rows.append([
            _number(prosumer.get("alpha"), f"{prosumer.get('id')} alpha", 0),
            _number(prosumer.get("MPW_PV", 15), f"{prosumer.get('id')} maximum PV capacity", 0),
            _number(prosumer.get("MPW_WT", 15), f"{prosumer.get('id')} maximum wind capacity", 0),
            _number(prosumer.get("ME_B", 10), f"{prosumer.get('id')} maximum battery capacity", 0),
            _number(prosumer.get("pv"), f"{prosumer.get('id')} PV capacity", 0),
            _number(prosumer.get("wind"), f"{prosumer.get('id')} wind capacity", 0),
            _number(prosumer.get("battery"), f"{prosumer.get('id')} battery capacity", 0),
            tariff_code,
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
    costs = [
        _number(community.get("pvCost"), "Solar PV investment cost", 0),
        _number(community.get("windCost"), "Wind investment cost", 0),
        _number(community.get("batteryCost"), "Battery investment cost", 0),
    ]
    if any(cost <= 0 for cost in costs):
        raise SimulationInputError("Technology investment costs must be greater than 0.")
    values = [
        costs[0],
        _number(community.get("pvLife"), "Solar PV lifetime", 1),
        costs[1],
        _number(community.get("windLife"), "Wind lifetime", 1),
        costs[2],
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
    community = configuration["community"]

    selected_months = alternatives.get("selectedMonths") or []
    if alternatives.get("months"):
        if not isinstance(selected_months, list):
            raise SimulationInputError("Selected months must be a list.")
        invalid_months = [month for month in selected_months if month not in MONTHS]
        if invalid_months:
            raise SimulationInputError("One or more selected months are not supported.")
        months = [month for month in MONTHS if month in selected_months]
        if not months:
            raise SimulationInputError("Select at least one month to simulate.")
    else:
        months = list(MONTHS)

    p2p_values = (
        [P2P_METHODS[item] for item in alternatives.get("selectedP2P", []) if item in P2P_METHODS]
        if alternatives.get("p2p")
        else [P2P_METHODS.get(community.get("p2pRule"), "Market")]
    )
    if not p2p_values:
        raise SimulationInputError("Select at least one energy-sharing rule.")

    factor_levels = {
        "Month": months,
        "P2P Method": p2p_values,
        "Battery": [0],
        "Tariff": [0],
        "Consumption": [0],
        "PV Installed": [0],
        "WT Installed": [0],
    }
    level_master = {}

    for enabled, rows_key, factor, community_field, prosumer_field, ref_name in (
        ("pv", "pvRows", "PV Installed", "communityPv", "pv", "pw_pv_pr"),
        ("wind", "windRows", "WT Installed", "communityWind", "wind", "pw_wt_pr"),
        ("battery", "batteryRows", "Battery", "communityBattery", "battery", "ic_pr"),
    ):
        if not alternatives.get(enabled):
            continue
        rows = alternatives.get(rows_key) or []
        configured = [row for row in rows if not row.get("isBase")]
        if not configured:
            continue
        factor_levels[factor] = [0, *range(1, len(configured) + 1)]
        level_master[factor] = {}
        for level_id, row in enumerate(configured, start=1):
            values = row.get("values") or []
            if len(values) != len(prosumers):
                raise SimulationInputError(f"{factor} alternative '{row.get('label', level_id)}' does not match the prosumer count.")
            level_master[factor][level_id] = {
                ref_name: _number(row.get("community"), f"{factor} community value", 0),
                **{
                    f"Prosumer_{index + 1}": _number(value, f"{factor} value for {prosumer.get('id')}", 0)
                    for index, (value, prosumer) in enumerate(zip(values, prosumers))
                },
            }

    for enabled, key, factor in (
        ("price", "priceVariance", "Tariff"),
        ("consumption", "consumptionVariance", "Consumption"),
    ):
        if not alternatives.get(enabled):
            continue
        variance = _number(alternatives.get(key), f"{factor} variation", 1)
        if variance > 100:
            raise SimulationInputError(f"{factor} variation cannot exceed 100%.")
        factor_levels[factor] = [1, 2, 3]
        level_master[factor] = {
            1: round(1 - variance / 100, 2),
            2: 1.0,
            3: round(1 + variance / 100, 2),
        }

    experiment_count = 1
    for values in factor_levels.values():
        experiment_count *= len(values)
    if experiment_count > MAX_EXPERIMENTS:
        raise SimulationInputError(
            f"This configuration creates {experiment_count} experiments; the supported maximum is {MAX_EXPERIMENTS}."
        )

    columns = list(factor_levels)
    doe = pd.DataFrame(
        itertools.product(*(factor_levels[column] for column in columns)),
        columns=columns,
    )
    doe.index.name = "Experiment_ID"
    return doe, level_master


def _validate_configuration(
    configuration: dict[str, Any],
    upload_bytes: dict[str, tuple[str, bytes]],
) -> None:
    data = configuration["data"]
    if data.get("source") not in ("example", "default", "custom"):
        raise SimulationInputError("Select either the example or custom generation data source.")
    if data.get("source") == "custom" and not {"solar_file", "wind_file"}.issubset(upload_bytes):
        raise SimulationInputError("Upload both solar and wind generation CSV files.")

    prosumers = configuration["prosumers"]
    if not 1 <= len(prosumers) <= 1000:
        raise SimulationInputError("The simulation requires between 1 and 1,000 prosumers.")
    _build_prosumer_matrix(prosumers)
    _build_community_parameters(configuration["community"])
    _build_doe(configuration, prosumers)

    for index, prosumer in enumerate(prosumers):
        if prosumer.get("tariff") == "Dynamic" and prosumer.get("tariffDetails", {}).get("dynamicSource") == "upload":
            if not {f"prosumer_{index}_buy", f"prosumer_{index}_sell"}.issubset(upload_bytes):
                raise SimulationInputError(
                    f"Upload both dynamic tariff price files for {prosumer.get('id', index + 1)}."
                )


def _run_simulation(simulation_id: str, configuration: dict[str, Any], upload_bytes: dict[str, tuple[str, bytes]]):
    try:
        with tempfile.TemporaryDirectory(prefix=f"wizard-{simulation_id}-", dir=BACKEND_ROOT) as temp_dir:
            uploads: dict[str, Path] = {}
            for field_name, (filename, contents) in upload_bytes.items():
                safe_filename = Path(filename).name
                destination = Path(temp_dir) / f"{field_name}_{safe_filename}"
                destination.write_bytes(contents)
                uploads[field_name] = destination

            master_data_map = _prepare_inputs(configuration, uploads)
            prosumer_matrix = _build_prosumer_matrix(configuration["prosumers"])
            community_parameters = _build_community_parameters(configuration["community"])
            doe, level_master = _build_doe(configuration, configuration["prosumers"])

            from CoreModules.doe_engine import fullfactorial_app

            experiment_timestamp = (
                datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
                + "_"
                + simulation_id[:8]
            )
            with _jobs_lock:
                _jobs[simulation_id].update(
                    status="running",
                    total_experiments=len(doe),
                    experiment_timestamp=experiment_timestamp,
                    result_id=experiment_timestamp,
                )
            _write_progress_file({
                "status": "running",
                "current": 0,
                "total": len(doe),
                "start_time": datetime.now().isoformat(timespec="seconds"),
            })

            results = fullfactorial_app(
                doe_matrix=doe,
                level_master_dict=level_master,
                number_iterations=200,
                prosumer_based_data=prosumer_matrix,
                df_EC_parameters=community_parameters,
                master_data_map=master_data_map,
                seed=10,
                experiment_timestamp=experiment_timestamp,
            )
            if not isinstance(results, tuple) or len(results) != 2:
                raise RuntimeError("The simulation engine did not return community and prosumer results.")
            if len(results[0]) < len(doe) or len(results[1]) < len(doe):
                raise RuntimeError("The simulation engine stopped before completing every experiment.")

        _write_progress_file({"status": "completed"})
        with _jobs_lock:
            _jobs[simulation_id].update(
                status="completed",
                current_experiment=_jobs[simulation_id].get("total_experiments", 0),
                progress_percentage=100.0,
            )
    except Exception as error:
        _logger.exception("Community simulation %s failed.", simulation_id)
        with _jobs_lock:
            _jobs[simulation_id].update(status="failed", error=str(error))
        try:
            _write_progress_file({"status": "failed", "error": str(error)})
        except OSError:
            _logger.exception("Could not persist failure status for simulation %s.", simulation_id)
    finally:
        _simulation_lock.release()


def start_simulation(
    configuration: dict[str, Any],
    upload_bytes: dict[str, tuple[str, bytes]],
) -> str:
    _validate_configuration(configuration, upload_bytes)
    if not _simulation_lock.acquire(blocking=False):
        raise SimulationBusyError("Another community simulation is already running.")

    simulation_id = str(uuid.uuid4())
    with _jobs_lock:
        _jobs[simulation_id] = {
            "simulation_id": simulation_id,
            "status": "pending",
            "current_experiment": 0,
            "total_experiments": None,
            "progress_percentage": 0.0,
            "error": None,
        }

    try:
        progress_path = BACKEND_ROOT / "Results" / "current_simulation_status.json"
        if progress_path.exists():
            try:
                with progress_path.open("r", encoding="utf-8") as file:
                    previous_status = json.load(file)
            except (OSError, json.JSONDecodeError) as error:
                raise SimulationInputError("The backend simulation status file could not be read.") from error
            if previous_status.get("status") == "running":
                raise SimulationBusyError("A simulation is already running in the backend.")
        try:
            _write_progress_file({
                "status": "running",
                "current": 0,
                "total": None,
                "start_time": datetime.now().isoformat(timespec="seconds"),
            })
        except OSError as error:
            raise SimulationInputError("The backend simulation status could not be initialized.") from error
        worker = threading.Thread(
            target=_run_simulation,
            args=(simulation_id, configuration, upload_bytes),
            name=f"community-simulation-{simulation_id}",
            daemon=True,
        )
        worker.start()
    except Exception:
        with _jobs_lock:
            _jobs.pop(simulation_id, None)
        _simulation_lock.release()
        raise
    return simulation_id


def get_simulation_status(simulation_id: str) -> dict[str, Any] | None:
    with _jobs_lock:
        job = _jobs.get(simulation_id)
        if job is None:
            return None
        status = dict(job)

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


def validate_upload_name(field_name: str, filename: str) -> None:
    if not filename.lower().endswith(".csv"):
        raise SimulationInputError(f"{field_name} must be a CSV file.")
    if field_name not in ("solar_file", "wind_file") and not re.fullmatch(
        r"prosumer_\d+_(consumption|buy|sell)", field_name
    ):
        raise SimulationInputError(f"Unexpected uploaded file field '{field_name}'.")
