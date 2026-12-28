from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import sqlite3
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DB_PATH = PROJECT_ROOT / "data" / "app.db"

MONTH_IDS = {
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
}

COMMUNITY_KPI_KEYS = {
    "Community Self-Sufficiency": "selfSufficiency",
    "Community total consumption in kWh": "totalLoad",
    "Community total energy surplus in kWh": "energySurplus",
    "Community P2P trading index in surplus": "p2pSurplus",
    "Community Profit in %": "profit",
    "Community Payback time": "payback",
    "Community total invested in €": "totalInvested",
    "Self-sufficiency difference between prosumers": "selfSufficiencyGap",
    "Community Grid Dependency": "gridDependency",
    "Community Self-Consumption": "selfConsumption",
    "Community total final bill in €": "totalFinalBill",
    "Community total saved in €": "totalSaved",
    "Fairness index": "fairness",
    "Baseline poverty help": "baselinePovertyHelp",
    "Avoided emissions (Kg CO2 eq)": "avoidedEmissions",
    "Enviromental impact": "environmentalImpact",
    "Upfront carbon debt (Kg CO2 eq)": "carbonDebt",
    "TOTAL carbon payback time": "carbonPaybackTime",
}

PROSUMER_KPI_KEYS = {
    "Self-Consumption Ratio": "selfConsumption",
    "Self-Sufficiency Ratio": "selfSufficiency",
    "Grid Dependency": "gridDependency",
    "Net P2P Balance in KWh per simulated period": "netP2p",
    "P2P Participation in KWh per simulated period": "p2pParticipation",
    "Shared energy in KWH (G2P-P2G) per simulated period": "sharedEnergy",
    "Total consumption in kWh": "totalLoad",
    "Energy surplus in kWh": "energySurplus",
    "P2P trading index in deficit": "p2pDeficit",
    "P2P trading index in surplus": "p2pSurplus",
    "Total final bill in €": "finalBill",
    "Saved by entering community €": "saved",
    "Profit in %": "annualProfit",
    "Total invested in €": "totalInvested",
    "Profit PV in %": "profitPv",
    "Profit WT in %": "profitWt",
    "Profit batteries in %": "profitBattery",
    "Payback time": "payback",
    "Payback time PV": "paybackPv",
    "Payback time WT": "paybackWt",
    "Payback time BATT": "paybackBattery",
    "Bill reduction in %": "billReduction",
    "EC gain appropiation": "gainAppropriation",
    "EC savings appropiation": "savingsAppropriation",
    "Contribution into EC investment": "investmentContribution",
    "Avoided emissions (Kg CO2 eq)": "avoidedEmissions",
    "Enviromental impact": "environmentalImpact",
    "Upfront carbon debt (Kg CO2 eq)": "carbonDebt",
    "TOTAL carbon payback time": "carbonPayback",
    "PV carbon payback time": "pvPayback",
    "WT carbon payback time": "wtPayback",
    "BATT carbon payback time": "batteryPayback",
}

ADDITIVE_INTERMEDIATES = (
    "E_total", "own_consump", "batt_discharge", "batt_charge",
    "P2G", "G2P", "P2P_received", "P2P_given", "net_final_bill",
    "saved_money", "profit_due_to_P2P", "PV_profit", "WT_profit",
    "bat_profit", "battery_disch_own_consump", "battery_disch_P2P",
    "battery_charge_own_generation", "battery_charge_grid",
    "hypothetical_consumption_cost", "generation_PV", "generation_WT",
    "total_load", "energy_surplus", "energy_deficit",
    "period_hardware_emissions", "period_previous_emissions",
    "period_current_grid_emissions", "period_total_emissions",
    "period_carbon_savings",
)

FIXED_INTERMEDIATES = (
    "invested_pv", "invested_wt", "invested_bat", "total_invested",
    "envi_upfront_PV", "envi_upfront_WT", "envi_upfront_BATT", "total_upfront",
)


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                name TEXT,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS simulations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                status TEXT NOT NULL,
                progress_percentage REAL NOT NULL DEFAULT 0.0,
                current_experiment INTEGER NOT NULL DEFAULT 0,
                total_experiments INTEGER,
                error_message TEXT,
                baseline_p2p TEXT,
                prosumers_count INTEGER,
                scenarios_count INTEGER,
                period_type TEXT NOT NULL DEFAULT 'month',
                config_json TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS experiment_community_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                simulation_id TEXT NOT NULL,
                experiment_id TEXT NOT NULL,
                run_order INTEGER,
                p2p_method TEXT NOT NULL,
                period TEXT NOT NULL,
                is_annual INTEGER NOT NULL DEFAULT 0,
                kpis_json TEXT NOT NULL,
                intermediates_json TEXT NOT NULL,
                UNIQUE(simulation_id, p2p_method, period),
                FOREIGN KEY (simulation_id) REFERENCES simulations(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS experiment_prosumer_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                simulation_id TEXT NOT NULL,
                experiment_id TEXT NOT NULL,
                run_order INTEGER,
                p2p_method TEXT NOT NULL,
                period TEXT NOT NULL,
                is_annual INTEGER NOT NULL DEFAULT 0,
                prosumer_id TEXT NOT NULL,
                kpis_json TEXT NOT NULL,
                intermediates_json TEXT NOT NULL,
                UNIQUE(simulation_id, p2p_method, period, prosumer_id),
                FOREIGN KEY (simulation_id) REFERENCES simulations(id) ON DELETE CASCADE
            );
            """
        )


def mark_orphaned_simulations_failed() -> None:
    """Marca com a failed les simulacions que han quedat penjades en reiniciar el servidor."""
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE simulations
            SET status = 'failed',
                error_message = COALESCE(error_message, 'Simulation interrupted by server restart.'),
                updated_at = ?
            WHERE status IN ('pending', 'running')
            """,
            (_now_iso(),),
        )


# ============================================================
# USERS
# ============================================================
def _hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 100_000)
    return f"{salt}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 100_000)
    return hmac.compare_digest(dk.hex(), expected_hex)


def create_user(name: str, email: str, password: str) -> dict[str, Any]:
    init_db()
    clean_email = email.strip().lower()
    user_id = uuid.uuid4().hex
    created_at = _now_iso()
    password_hash = _hash_password(password)

    with get_connection() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone():
            raise ValueError("An account with this email already exists.")
        conn.execute(
            """
            INSERT INTO users (id, email, name, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (user_id, clean_email, name.strip(), password_hash, created_at),
        )

    return {"id": user_id, "name": name.strip(), "email": clean_email, "created_at": created_at}


def authenticate_user(email: str, password: str) -> dict[str, Any] | None:
    init_db()
    clean_email = email.strip().lower()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()
    if row is None or not _verify_password(password, row["password_hash"]):
        return None
    return {"id": row["id"], "name": row["name"], "email": row["email"], "created_at": row["created_at"]}


def get_user_by_id(user_id: str) -> dict[str, Any] | None:
    init_db()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, name, email, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    if row is None:
        return None
    return {"id": row["id"], "name": row["name"], "email": row["email"], "created_at": row["created_at"]}


# ============================================================
# SIMULATIONS CRUD
# ============================================================
def create_simulation(
    simulation_id: str,
    name: str,
    created_at: str,
    config: dict[str, Any],
    prosumers_count: int,
    user_id: str,
) -> None:
    if not user_id or not user_id.strip():
        raise ValueError("user_id is required to create a simulation.")
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO simulations (
                id, user_id, name, created_at, updated_at, status,
                prosumers_count, config_json
            ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            (
                simulation_id,
                user_id.strip(),
                name,
                created_at,
                created_at,
                prosumers_count,
                json.dumps(config, ensure_ascii=False),
            ),
        )


def update_simulation(simulation_id: str, **fields: Any) -> None:
    if not fields:
        return
    fields["updated_at"] = _now_iso()
    columns = ", ".join(f"{key} = ?" for key in fields)
    values = list(fields.values()) + [simulation_id]
    with get_connection() as conn:
        conn.execute(f"UPDATE simulations SET {columns} WHERE id = ?", values)


def get_user_simulation(simulation_id: str, user_id: str) -> sqlite3.Row | None:
    init_db()
    with get_connection() as conn:
        return conn.execute(
            "SELECT * FROM simulations WHERE id = ? AND user_id = ?",
            (simulation_id, user_id),
        ).fetchone()


def list_user_simulations(user_id: str) -> list[sqlite3.Row]:
    """Retorna en una sola consulta les simulacions actives i completades de l'usuari."""
    init_db()
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT id, name, created_at, status, baseline_p2p, prosumers_count,
                   scenarios_count, current_experiment, total_experiments,
                   progress_percentage
            FROM simulations
            WHERE user_id = ? AND status IN ('pending', 'running', 'completed')
            ORDER BY
                CASE WHEN status IN ('pending', 'running') THEN 0 ELSE 1 END,
                created_at DESC
            """,
            (user_id,),
        ).fetchall()


def delete_user_simulation(simulation_id: str, user_id: str) -> int:
    init_db()
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM simulations WHERE id = ? AND user_id = ?",
            (simulation_id, user_id),
        )
        return cursor.rowcount


# ============================================================
# EXPERIMENT RESULTS (READ / WRITE / ANNUAL AGGREGATION)
# ============================================================
def save_monthly_experiment_result(
    simulation_id: str,
    experiment_id: str,
    run_order: int,
    p2p_method: str,
    period: str,
    community_kpis_mean: dict[str, float | None],
    community_intermediates: dict[str, float],
    prosumer_kpis_mean: dict[str, dict[str, float | None]],
    prosumer_intermediates: dict[str, dict[str, float]],
) -> None:
    period_id = period.strip().lower()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO experiment_community_results (
                simulation_id, experiment_id, run_order, p2p_method,
                period, is_annual, kpis_json, intermediates_json
            ) VALUES (?, ?, ?, ?, ?, 0, ?, ?)
            """,
            (
                simulation_id, experiment_id, run_order, p2p_method, period_id,
                json.dumps(community_kpis_mean, ensure_ascii=False),
                json.dumps(community_intermediates, ensure_ascii=False),
            ),
        )
        for prosumer_id, kpis in prosumer_kpis_mean.items():
            conn.execute(
                """
                INSERT OR REPLACE INTO experiment_prosumer_results (
                    simulation_id, experiment_id, run_order, p2p_method,
                    period, is_annual, prosumer_id, kpis_json, intermediates_json
                ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
                """,
                (
                    simulation_id, experiment_id, run_order, p2p_method, period_id,
                    prosumer_id,
                    json.dumps(kpis, ensure_ascii=False),
                    json.dumps(prosumer_intermediates.get(prosumer_id, {}), ensure_ascii=False),
                ),
            )


def get_simulation_experiment_rows(simulation_id: str) -> list[sqlite3.Row]:
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT experiment_id, run_order, p2p_method, period, is_annual
            FROM experiment_community_results
            WHERE simulation_id = ?
            ORDER BY p2p_method, is_annual
            """,
            (simulation_id,),
        ).fetchall()


def get_community_kpi_rows(simulation_id: str, experiment_id: str) -> list[sqlite3.Row]:
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT period, is_annual, kpis_json
            FROM experiment_community_results
            WHERE simulation_id = ? AND experiment_id = ?
            """,
            (simulation_id, experiment_id),
        ).fetchall()


def get_prosumer_kpi_rows(simulation_id: str, experiment_id: str) -> list[sqlite3.Row]:
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT period, is_annual, prosumer_id, kpis_json
            FROM experiment_prosumer_results
            WHERE simulation_id = ? AND experiment_id = ?
            ORDER BY prosumer_id
            """,
            (simulation_id, experiment_id),
        ).fetchall()


def _safe_div(num: float, den: float) -> float:
    return num / den if den != 0 else 0.0


def _payback(invested: float, profit: float) -> float:
    return invested / profit if invested > 1 and abs(profit) > 1e-5 else 0.0


def compute_and_save_annual_results(simulation_id: str, p2p_method: str) -> bool:
    """Quan un p2p_method té els 12 mesos, suma les dades intermèdies i desa l'anual exacte."""
    with get_connection() as conn:
        comm_rows = conn.execute(
            """
            SELECT * FROM experiment_community_results
            WHERE simulation_id = ? AND p2p_method = ? AND is_annual = 0
            """,
            (simulation_id, p2p_method),
        ).fetchall()

        if not MONTH_IDS.issubset({row["period"] for row in comm_rows}):
            return False

        pros_rows = conn.execute(
            """
            SELECT * FROM experiment_prosumer_results
            WHERE simulation_id = ? AND p2p_method = ? AND is_annual = 0
            """,
            (simulation_id, p2p_method),
        ).fetchall()

        experiment_id = comm_rows[0]["experiment_id"]

        by_prosumer: dict[str, list[dict[str, float]]] = {}
        for row in pros_rows:
            by_prosumer.setdefault(row["prosumer_id"], []).append(
                json.loads(row["intermediates_json"])
            )

        prosumer_ids = sorted(by_prosumer.keys())
        num_prosumers = len(prosumer_ids)

        annual_pros_inter: dict[str, dict[str, float]] = {}
        for pid in prosumer_ids:
            rows = by_prosumer[pid]
            agg = {key: sum(float(r.get(key, 0.0)) for r in rows) for key in ADDITIVE_INTERMEDIATES}
            for key in FIXED_INTERMEDIATES:
                agg[key] = float(rows[0].get(key, 0.0))
            annual_pros_inter[pid] = agg

        total_net_revenue = sum(-v["net_final_bill"] for v in annual_pros_inter.values())
        total_saved = sum(v["saved_money"] for v in annual_pros_inter.values())
        total_invested_all = sum(v["total_invested"] for v in annual_pros_inter.values())

        annual_pros_kpis: dict[str, dict[str, float]] = {}
        self_suff_list: list[float] = []
        x_m_list: list[float] = []

        for pid, d in annual_pros_inter.items():
            net_revenue = -d["net_final_bill"]
            total_profit = d["PV_profit"] + d["WT_profit"] + d["bat_profit"]
            ss = _safe_div(d["own_consump"] + d["battery_disch_own_consump"], d["total_load"])
            self_suff_list.append(ss)
            x_m_list.append(_safe_div(d["saved_money"], d["E_total"]))

            annual_pros_kpis[pid] = {
                "selfConsumption": round(_safe_div(d["own_consump"], d["E_total"]), 4),
                "selfSufficiency": round(ss, 4),
                "gridDependency": round(_safe_div(d["G2P"], d["total_load"]), 4),
                "netP2p": d["P2P_given"] - d["P2P_received"],
                "p2pParticipation": d["P2P_given"] + d["P2P_received"],
                "sharedEnergy": d["G2P"] - d["P2G"],
                "totalLoad": d["total_load"],
                "energySurplus": d["energy_surplus"],
                "p2pDeficit": round(_safe_div(d["P2P_received"], d["energy_deficit"]), 4) if d["energy_deficit"] > 0 else 0.0,
                "p2pSurplus": round(_safe_div(d["P2P_given"], d["energy_surplus"]), 4) if d["energy_surplus"] > 0 else 0.0,
                "finalBill": d["net_final_bill"],
                "saved": d["saved_money"],
                "totalInvested": d["total_invested"],
                "annualProfit": round(_safe_div(total_profit, d["total_invested"]), 4),
                "profitPv": round(_safe_div(d["PV_profit"], d["invested_pv"]), 4),
                "profitWt": round(_safe_div(d["WT_profit"], d["invested_wt"]), 4),
                "profitBattery": round(_safe_div(d["bat_profit"], d["invested_bat"]), 4),
                "payback": round(_payback(d["total_invested"], total_profit), 4),
                "paybackPv": _payback(d["invested_pv"], d["PV_profit"]),
                "paybackWt": _payback(d["invested_wt"], d["WT_profit"]),
                "paybackBattery": _payback(d["invested_bat"], d["bat_profit"]),
                "billReduction": 100.0 - round(_safe_div(d["net_final_bill"] * 100.0, d["hypothetical_consumption_cost"]), 4),
                "gainAppropriation": round(_safe_div(net_revenue, total_net_revenue), 4),
                "savingsAppropriation": round(_safe_div(d["saved_money"], total_saved), 4),
                "investmentContribution": round(_safe_div(d["total_invested"], total_invested_all), 4),
                "avoidedEmissions": d["period_previous_emissions"] - d["period_hardware_emissions"] - d["period_current_grid_emissions"],
                "environmentalImpact": round(_safe_div(d["period_total_emissions"], d["period_previous_emissions"]), 4),
                "carbonDebt": d["total_upfront"],
                "carbonPayback": round(_safe_div(d["total_upfront"], d["period_carbon_savings"]), 4),
                "pvPayback": round(_safe_div(d["envi_upfront_PV"], d["generation_PV"] * 0.308), 4),
                "wtPayback": round(_safe_div(d["envi_upfront_WT"], d["generation_WT"] * 0.308), 4),
                "batteryPayback": round(
                    _safe_div(d["envi_upfront_BATT"], (d["batt_discharge"] - d["battery_charge_grid"]) * 0.308), 4
                ),
            }

        comm_inter = {
            key: sum(v.get(key, 0.0) for v in annual_pros_inter.values())
            for key in ADDITIVE_INTERMEDIATES + FIXED_INTERMEDIATES
        }
        comm_profit_eur = comm_inter["PV_profit"] + comm_inter["WT_profit"] + comm_inter["bat_profit"]
        sum_xm_sq = sum(x * x for x in x_m_list)
        fairness = (1.0 / num_prosumers) * ((sum(x_m_list) ** 2) / sum_xm_sq) if sum_xm_sq != 0 else 0.0
        mean_hyp_cost = _safe_div(comm_inter["hypothetical_consumption_cost"], num_prosumers)

        annual_comm_kpis = {
            "selfSufficiency": round(_safe_div(comm_inter["own_consump"] + comm_inter["battery_disch_own_consump"], comm_inter["total_load"]), 4),
            "totalLoad": comm_inter["total_load"],
            "energySurplus": comm_inter["energy_surplus"],
            "p2pSurplus": round(_safe_div(comm_inter["P2P_given"], comm_inter["energy_surplus"]), 4) if comm_inter["energy_surplus"] > 0 else 0.0,
            "profit": round(_safe_div(comm_profit_eur, comm_inter["total_invested"]), 4),
            "payback": round(_payback(comm_inter["total_invested"], comm_profit_eur), 4),
            "totalInvested": comm_inter["total_invested"],
            "selfSufficiencyGap": (max(self_suff_list) - min(self_suff_list)) if self_suff_list else 0.0,
            "gridDependency": round(_safe_div(comm_inter["G2P"], comm_inter["total_load"]), 4),
            "selfConsumption": round(_safe_div(comm_inter["own_consump"], comm_inter["E_total"]), 4),
            "totalFinalBill": comm_inter["net_final_bill"],
            "totalSaved": comm_inter["saved_money"],
            "fairness": fairness,
            "baselinePovertyHelp": _safe_div(comm_inter["saved_money"], mean_hyp_cost),
            "avoidedEmissions": comm_inter["period_previous_emissions"] - comm_inter["period_hardware_emissions"] - comm_inter["period_current_grid_emissions"],
            "environmentalImpact": _safe_div(comm_inter["period_total_emissions"], comm_inter["period_previous_emissions"]),
            "carbonDebt": comm_inter["total_upfront"],
            "carbonPaybackTime": _safe_div(comm_inter["total_upfront"], comm_inter["period_carbon_savings"]),
        }

        conn.execute(
            """
            INSERT OR REPLACE INTO experiment_community_results (
                simulation_id, experiment_id, run_order, p2p_method,
                period, is_annual, kpis_json, intermediates_json
            ) VALUES (?, ?, NULL, ?, 'annual', 1, ?, ?)
            """,
            (
                simulation_id, experiment_id, p2p_method,
                json.dumps(annual_comm_kpis, ensure_ascii=False),
                json.dumps(comm_inter, ensure_ascii=False),
            ),
        )
        for pid, kpis in annual_pros_kpis.items():
            conn.execute(
                """
                INSERT OR REPLACE INTO experiment_prosumer_results (
                    simulation_id, experiment_id, run_order, p2p_method,
                    period, is_annual, prosumer_id, kpis_json, intermediates_json
                ) VALUES (?, ?, NULL, ?, 'annual', 1, ?, ?, ?)
                """,
                (
                    simulation_id, experiment_id, p2p_method, pid,
                    json.dumps(kpis, ensure_ascii=False),
                    json.dumps(annual_pros_inter[pid], ensure_ascii=False),
                ),
            )
    return True