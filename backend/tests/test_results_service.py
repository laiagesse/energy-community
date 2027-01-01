from io import BytesIO
import pandas as pd
import pytest

from services import db, results_service


def _seed_completed_simulation(user_id: str, sim_id: str = "sim-exp") -> None:
    config = {
        "data": {"source": "custom", "solarFileName": "solar_2024.csv", "windFileName": "wind_2024.csv"},
        "community": {"p2pRule": "social", "communityPv": 10, "pvCost": 1200},
        "prosumers": [
            {
                "id": "Casa_A",
                "alpha": 1.0,
                "pv": 5,
                "consumption": {"source": "file", "fileName": "casa_a.csv"},
                "tariff": {"type": "fixed", "purchasePrice": 0.18, "sellingPrice": 0.08},
            }
        ],
        "alternatives": {"months": ["january", "february"], "p2pRules": ["social", "market"]},
    }
    db.create_simulation(
        simulation_id=sim_id,
        name="Test Export",
        created_at="2027-01-01T10:00:00+01:00",
        config=config,
        prosumers_count=1,
        user_id=user_id,
    )
    db.update_simulation(sim_id, status="completed", baseline_p2p="Social")

    db.save_monthly_experiment_result(
        sim_id, "experiment_1", 0, "Market", "january",
        {"selfSufficiency": 0.35, "totalLoad": 100.0}, {},
        {"Casa_A": {"selfSufficiency": 0.35, "finalBill": 40.0}}, {},
    )
    db.save_monthly_experiment_result(
        sim_id, "experiment_2", 1, "Social", "february",
        {"selfSufficiency": 0.45, "totalLoad": 110.0}, {},
        {"Casa_A": {"selfSufficiency": 0.45, "finalBill": 35.0}}, {},
    )
    db.save_monthly_experiment_result(
        sim_id, "experiment_2", 0, "Social", "january",
        {"selfSufficiency": 0.50, "totalLoad": 100.0}, {},
        {"Casa_A": {"selfSufficiency": 0.50, "finalBill": 32.0}}, {},
    )


def test_experiments_orders_baseline_first_and_months(temp_db):
    user = db.create_user("Test", "res@test.com", "Pass123!")
    _seed_completed_simulation(user["id"])

    exps = results_service.get_experiments("sim-exp", user["id"])
    assert exps["baseline_p2p"] == "Social"
    assert exps["experiments"][0]["name"] == "Social"
    assert exps["experiments"][0]["is_baseline"] is True
    assert [p["id"] for p in exps["experiments"][0]["available_periods"]] == ["january", "february"]
    assert exps["experiments"][1]["name"] == "Market"
    assert exps["experiments"][1]["is_baseline"] is False


def test_get_community_and_prosumer_kpis(temp_db):
    user = db.create_user("Test", "kpis@test.com", "Pass123!")
    _seed_completed_simulation(user["id"], sim_id="sim-kpis")

    comm_data = results_service.get_experiment_community_kpis("sim-kpis", "experiment_2", user["id"])
    assert comm_data["type"] == "community"
    assert [p["id"] for p in comm_data["periods"]] == ["january", "february"]
    jan_comm = next(p for p in comm_data["periods"] if p["id"] == "january")
    assert jan_comm["label"] == "January"
    assert jan_comm["kpis"]["selfSufficiency"]["value"] == 0.50
    assert jan_comm["kpis"]["totalLoad"]["value"] == 100

    pros_data = results_service.get_experiment_prosumer_kpis("sim-kpis", "experiment_2", user["id"])
    assert pros_data["type"] == "prosumers"
    jan_pros = next(p for p in pros_data["periods"] if p["id"] == "january")
    assert jan_pros["prosumers"]["Casa_A"]["selfSufficiency"]["value"] == 0.50
    assert jan_pros["prosumers"]["Casa_A"]["finalBill"]["value"] == 32


def test_kpis_reject_wrong_owner_missing_sim_or_missing_exp(temp_db):
    user_a = db.create_user("A", "owner_a@test.com", "Pass123!")
    user_b = db.create_user("B", "owner_b@test.com", "Pass123!")
    _seed_completed_simulation(user_a["id"], sim_id="sim-owned")

    with pytest.raises(FileNotFoundError):
        results_service.get_experiment_community_kpis("sim-owned", "experiment_1", user_b["id"])
    with pytest.raises(FileNotFoundError):
        results_service.get_experiment_prosumer_kpis("sim-inexistent", "experiment_1", user_a["id"])
    with pytest.raises(ValueError):
        results_service.get_experiment_community_kpis("sim-owned", "experiment_999", user_a["id"])
    with pytest.raises(ValueError):
        results_service.get_experiment_prosumer_kpis("sim-owned", "experiment_999", user_a["id"])


def test_excel_export_has_expected_sheets_and_content(temp_db):
    user = db.create_user("Test", "xls@test.com", "Pass123!")
    _seed_completed_simulation(user["id"], sim_id="sim-xls")

    stream, filename = results_service.export_simulation_excel("sim-xls", user["id"])
    assert filename == "test_export_results.xlsx"

    raw_bytes = stream.read()
    excel_file = pd.ExcelFile(BytesIO(raw_bytes))
    assert excel_file.sheet_names == ["Summary", "Community", "Prosumers", "Configuration"]

    df_summary = pd.read_excel(BytesIO(raw_bytes), sheet_name="Summary")
    assert "Test Export" in df_summary["Value"].astype(str).tolist()

    df_comm = pd.read_excel(BytesIO(raw_bytes), sheet_name="Community")
    assert len(df_comm) == 3
    assert "Self-sufficiency" in df_comm.columns

    df_pros = pd.read_excel(BytesIO(raw_bytes), sheet_name="Prosumers")
    assert len(df_pros) == 3
    assert "Casa_A" in df_pros["Prosumer"].tolist()

    df_cfg = pd.read_excel(BytesIO(raw_bytes), sheet_name="Configuration")
    assert "Custom CSV · solar_2024.csv" in df_cfg["Value"].astype(str).tolist()


def test_delete_simulation_validates_id_and_cascades(temp_db):
    user = db.create_user("Test", "cascade@test.com", "Pass123!")
    _seed_completed_simulation(user["id"], sim_id="sim-del")

    with pytest.raises(ValueError):
        results_service.delete_simulation(".hidden", user["id"])

    with db.get_connection() as conn:
        assert conn.execute(
            "SELECT COUNT(*) FROM experiment_community_results WHERE simulation_id = ?",
            ("sim-del",),
        ).fetchone()[0] == 3
        assert conn.execute(
            "SELECT COUNT(*) FROM experiment_prosumer_results WHERE simulation_id = ?",
            ("sim-del",),
        ).fetchone()[0] == 3

    results_service.delete_simulation("sim-del", user["id"])

    with db.get_connection() as conn:
        assert conn.execute("SELECT COUNT(*) FROM simulations WHERE id = ?", ("sim-del",)).fetchone()[0] == 0
        assert conn.execute(
            "SELECT COUNT(*) FROM experiment_community_results WHERE simulation_id = ?",
            ("sim-del",),
        ).fetchone()[0] == 0
        assert conn.execute(
            "SELECT COUNT(*) FROM experiment_prosumer_results WHERE simulation_id = ?",
            ("sim-del",),
        ).fetchone()[0] == 0