import io
import threading
import numpy as np
import pandas as pd
import pytest

from CoreModules import doe_engine
from services import db, wizard_simulation_service as ws


def test_validate_upload_name():
    ws.validate_upload_name("solar_file", "solar.csv")
    ws.validate_upload_name("prosumer_0_consumption_file", "p1.CSV")
    ws.validate_upload_name("prosumer_2_purchase_file", "buy.csv")
    ws.validate_upload_name("prosumer_2_selling_file", "sell.csv")

    with pytest.raises(ws.SimulationInputError):
        ws.validate_upload_name("solar_file", "solar.xlsx")
    with pytest.raises(ws.SimulationInputError):
        ws.validate_upload_name("camp_desconegut", "data.csv")


def test_number_helper_handles_commas_and_rejects_invalid():
    assert ws._number("1,25", "Alpha", minimum=0) == 1.25
    with pytest.raises(ws.SimulationInputError):
        ws._number(-0.1, "Alpha", minimum=0)
    with pytest.raises(ws.SimulationInputError):
        ws._number("nan", "Alpha", minimum=0)
    with pytest.raises(ws.SimulationInputError):
        ws._number("abc", "Alpha", minimum=0)


def test_align_series_year_leap_and_non_leap():
    dates_2023 = pd.date_range("2023-01-01 00:00:00", periods=8760, freq="h")
    s_2023 = np.empty((8760, 2), dtype=object)
    s_2023[:, 0] = dates_2023.to_numpy()
    s_2023[:, 1] = np.ones(8760)

    aligned_2024 = ws._align_series_year(s_2023, 2024)
    assert len(aligned_2024) == 8784
    assert pd.to_datetime(aligned_2024[0, 0]).year == 2024

    back_2023 = ws._align_series_year(aligned_2024, 2023)
    assert len(back_2023) == 8760
    assert pd.to_datetime(back_2023[0, 0]).year == 2023

def test_read_hourly_csv_rejects_incomplete_year():
    content = "Datetime,Value\n2023-01-01 00:00:00,1.0\n2023-01-01 01:00:00,2.0\n"
    with pytest.raises(ws.SimulationInputError, match="8,760"):
        ws._read_hourly_csv(io.StringIO(content), "Test", "kWh")


def test_build_prosumer_matrix_validations():
    dup_ids = [
        {"id": "P1", "alpha": 0.5, "tariff": {"type": "fixed"}},
        {"id": "P1", "alpha": 0.5, "tariff": {"type": "fixed"}},
    ]
    with pytest.raises(ws.SimulationInputError, match="unique"):
        ws._build_prosumer_matrix(dup_ids)

    bad_alpha = [
        {"id": "P1", "alpha": 0.4, "tariff": {"type": "fixed"}},
        {"id": "P2", "alpha": 0.4, "tariff": {"type": "fixed"}},
    ]
    with pytest.raises(ws.SimulationInputError, match="1.00"):
        ws._build_prosumer_matrix(bad_alpha)

    bad_tariff = [{"id": "P1", "alpha": 1.0, "tariff": {"type": "inventada"}}]
    with pytest.raises(ws.SimulationInputError, match="tariff"):
        ws._build_prosumer_matrix(bad_tariff)

    ok_prosumers = [
        {"id": "Casa_1", "alpha": 0.6, "pv": 3, "tariff": {"type": "fixed", "purchasePrice": 0.2}},
        {"id": "Casa_2", "alpha": 0.4, "battery": 5, "tariff": {"type": "time_of_use"}},
    ]
    matrix, ids = ws._build_prosumer_matrix(ok_prosumers)
    assert matrix.shape == (16, 2)
    assert ids == ["Casa_1", "Casa_2"]
    assert matrix[7, 0] == 1  # fixed
    assert matrix[7, 1] == 2  # time_of_use


def test_build_community_parameters():
    params = ws._build_community_parameters({
        "pvCost": 1200, "pvLife": 25,
        "windCost": 1500, "windLife": 20,
        "batteryCost": 500, "batteryLife": 12,
        "communityPv": 10, "communityWind": 0,
        "communityBattery": 15, "batteryChargePrice": 0.08,
    })
    assert params.loc["UIC_PV", "Value"] == 1200
    assert params.loc["pw_pv_pr", "Value"] == 10
    assert params.loc["BP_charging_allowed", "Value"] == 0.08


def test_build_doe_includes_baseline_and_orders_months():
    config = {
        "community": {"p2pRule": "market"},
        "alternatives": {
            "selectedMonths": ["july", "january"],
            "selectedP2P": ["social"],
        },
    }
    doe, baseline = ws._build_doe(config)
    assert baseline == "Market"
    assert len(doe) == 4
    assert doe["Month"].tolist() == ["january", "january", "july", "july"]
    assert set(doe["P2P Method"].tolist()) == {"Market", "Social"}

    with pytest.raises(ws.SimulationInputError, match="month"):
        ws._build_doe({"community": {"p2pRule": "market"}, "alternatives": {"selectedMonths": [], "selectedP2P": []}})


def test_validate_configuration_requires_custom_files():
    cfg_custom = {
        "data": {"source": "custom"},
        "prosumers": [{"id": "P1", "consumption": {"source": "profile"}, "tariff": {"type": "fixed"}}],
    }
    with pytest.raises(ws.SimulationInputError, match="solar and wind"):
        ws._validate_configuration(cfg_custom, {})

    cfg_dyn = {
        "data": {"source": "example"},
        "prosumers": [{"id": "P1", "consumption": {"source": "profile"}, "tariff": {"type": "dynamic", "priceSource": "custom"}}],
    }
    with pytest.raises(ws.SimulationInputError, match="dynamic tariff"):
        ws._validate_configuration(cfg_dyn, {})


def test_map_kpis_and_remap_prosumer_keys():
    mapped = ws._map_kpis(
        {"Community Self-Sufficiency": 0.42, "Unknown": float("inf"), "Bad": "x"},
        db.COMMUNITY_KPI_KEYS,
    )
    assert mapped["selfSufficiency"] == 0.42
    assert mapped["Unknown"] is None
    assert mapped["Bad"] is None

    remapped = ws._remap_prosumer_keys({"P1": {"a": 1}, "P2": {"a": 2}}, {"P1": "Casa_A", "P2": "Casa_B"})
    assert list(remapped.keys()) == ["Casa_A", "Casa_B"]


def test_run_simulation_saves_results_and_completes(temp_db, monkeypatch):
    user = db.create_user("Worker", "worker@test.com", "Pass123!")
    db.create_simulation("sim-run", "Run Test", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])

    def fake_fullfactorial_app(doe_matrix, on_experiment_done=None, **kwargs):
        on_experiment_done(
            run_order=0,
            p2p_method="Market",
            period="january",
            factors={},
            comm_mean={"Community Self-Sufficiency": 0.55},
            pros_mean={"P1": {"Self-Sufficiency Ratio": 0.55}},
            intermediates_mean={"P1": {k: 0.0 for k in db.ADDITIVE_INTERMEDIATES + db.FIXED_INTERMEDIATES}},
            current_experiment=1,
            total_experiments=1,
        )

    monkeypatch.setattr(doe_engine, "fullfactorial_app", fake_fullfactorial_app)

    doe = pd.DataFrame([{"Month": "january", "P2P Method": "Market"}])
    ws._run_simulation(
        simulation_id="sim-run",
        user_id=user["id"],
        doe=doe,
        baseline_p2p="Market",
        prosumer_matrix=np.zeros((16, 1)),
        prosumer_ids=["Casa_A"],
        community_parameters=pd.DataFrame({"Value": []}),
        master_data_map={},
        cancel_event=threading.Event(),
    )

    sim = db.get_user_simulation("sim-run", user["id"])
    assert sim["status"] == "completed"
    assert sim["progress_percentage"] == 100.0
    rows = db.get_community_kpi_rows("sim-run", "experiment_1")
    assert len(rows) == 1
    assert rows[0]["period"] == "january"


def test_run_simulation_deletes_when_cancelled(temp_db, monkeypatch):
    user = db.create_user("Cancel", "cancel@test.com", "Pass123!")
    db.create_simulation("sim-cancel", "Cancel Test", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])

    cancel_event = threading.Event()
    cancel_event.set()

    ws._run_simulation(
        simulation_id="sim-cancel",
        user_id=user["id"],
        doe=pd.DataFrame([{"Month": "january", "P2P Method": "Market"}]),
        baseline_p2p="Market",
        prosumer_matrix=np.zeros((16, 1)),
        prosumer_ids=["Casa_A"],
        community_parameters=pd.DataFrame({"Value": []}),
        master_data_map={},
        cancel_event=cancel_event,
    )

    assert db.get_user_simulation("sim-cancel", user["id"]) is None


def test_fullfactorial_app_respects_cancel_event():
    cancel = threading.Event()
    cancel.set()
    doe = pd.DataFrame([{"Month": "january", "P2P Method": "Market"}])

    with pytest.raises(RuntimeError, match="cancelled"):
        doe_engine.fullfactorial_app(
            doe_matrix=doe,
            number_iterations=1,
            prosumer_based_data=None,
            df_EC_parameters=None,
            master_data_map=None,
            seed=1,
            cancel_event=cancel,
        )

def test_fullfactorial_app_filters_months_and_uses_callback_without_excel(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)

    captured_months = {}
    callback_calls = []

    def fake_corr(master_data_map):
        return {}

    def fake_day_counts(master_data_map):
        return {"january": 31, "february": 28, "july": 31}

    def fake_tensors(n_days_by_month, master_data_map, corr):
        captured_months["keys"] = set(n_days_by_month.keys())
        return {
            m: [np.zeros((1, d * 24)) for _ in range(5)]
            for m, d in n_days_by_month.items()
        }

    def fake_time_matrix(num_prosumers, time_periods, *args, **kwargs):
        return np.zeros((num_prosumers, 6, time_periods)), None

    def fake_twin(*args, **kwargs):
        return None, None, None, None, None

    def fake_kpis(*args, **kwargs):
        kpis = pd.DataFrame({"Self-Sufficiency Ratio": [0.5]}, index=["P1"])
        empty = pd.DataFrame(index=["P1"])
        inter = pd.DataFrame({"total_load": [100.0]}, index=["P1"])
        community = {"Community Self-Sufficiency": 0.5}
        return kpis, community, empty, empty, empty, None, inter

    monkeypatch.setattr(doe_engine, "build_grand_correlation_matrices", fake_corr)
    monkeypatch.setattr(doe_engine, "get_month_day_counts", fake_day_counts)
    monkeypatch.setattr(doe_engine, "generate_3D_simulation_tensors", fake_tensors)
    monkeypatch.setattr(doe_engine, "create_prosumer_time_matrix_stochastic", fake_time_matrix)
    monkeypatch.setattr(doe_engine, "twin", fake_twin)
    monkeypatch.setattr(doe_engine, "compute_prosumer_kpis", fake_kpis)

    master_data_map = {
        "Solar": {"january": [], "february": [], "july": []},
        "Wind": {},
        "BP": {},
        "SP": {},
        "C1": {},
    }
    doe = pd.DataFrame([
        {"Month": "january", "P2P Method": "Market"},
        {"Month": "july", "P2P Method": "Social"},
    ])
    ec_params = pd.DataFrame({"Value": [0.0, 0.0]}, index=["pw_pv_pr", "pw_wt_pr"])

    completed = doe_engine.fullfactorial_app(
        doe_matrix=doe,
        number_iterations=1,
        prosumer_based_data=np.zeros((16, 1)),
        df_EC_parameters=ec_params,
        master_data_map=master_data_map,
        seed=42,
        on_experiment_done=lambda **kwargs: callback_calls.append(kwargs),
    )

    assert completed == 2
    assert captured_months["keys"] == {"january", "july"}
    assert [c["period"] for c in callback_calls] == ["january", "july"]
    assert [c["p2p_method"] for c in callback_calls] == ["Market", "Social"]
    assert list(tmp_path.rglob("*.xlsx")) == []


def test_fullfactorial_app_rejects_unknown_p2p_method(monkeypatch):
    monkeypatch.setattr(doe_engine, "build_grand_correlation_matrices", lambda m: {})
    monkeypatch.setattr(doe_engine, "get_month_day_counts", lambda m: {"january": 31})
    monkeypatch.setattr(
        doe_engine,
        "generate_3D_simulation_tensors",
        lambda n_days, m, c: {"january": [np.zeros((1, 24)) for _ in range(5)]},
    )
    monkeypatch.setattr(
        doe_engine,
        "create_prosumer_time_matrix_stochastic",
        lambda num_p, tp, *args, **kwargs: (np.zeros((num_p, 6, tp)), None),
    )

    master_data_map = {"Solar": {"january": []}, "Wind": {}, "BP": {}, "SP": {}, "C1": {}}
    doe = pd.DataFrame([{"Month": "january", "P2P Method": "Inventat"}])
    ec_params = pd.DataFrame({"Value": [0.0, 0.0]}, index=["pw_pv_pr", "pw_wt_pr"])

    with pytest.raises(ValueError, match="Unknown P2P method"):
        doe_engine.fullfactorial_app(
            doe_matrix=doe,
            number_iterations=1,
            prosumer_based_data=np.zeros((16, 1)),
            df_EC_parameters=ec_params,
            master_data_map=master_data_map,
            seed=1,
        )