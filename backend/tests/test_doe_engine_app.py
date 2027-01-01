import numpy as np
import pandas as pd
import pytest

from CoreModules import doe_engine


def _build_minimal_inputs():
    months = ("january", "february", "march")
    master_data_map = {
        "Solar": {m: np.zeros((1, 24)) for m in months},
        "Wind": {m: np.zeros((1, 24)) for m in months},
        "BP": {m: np.zeros((1, 24)) for m in months},
        "SP": {m: np.zeros((1, 24)) for m in months},
        "C1": {m: np.zeros((1, 24)) for m in months},
        "C2": {m: np.zeros((1, 24)) for m in months},
    }
    prosumer_based_data = np.zeros((8, 2))
    df_ec_parameters = pd.DataFrame(
        {"Value": [10.0, 5.0]},
        index=["pw_pv_pr", "pw_wt_pr"],
    )
    return master_data_map, prosumer_based_data, df_ec_parameters


def _patch_simulation_deps(monkeypatch, captured_days, twin_calls, iter_counter):
    def fake_build_corr(_master):
        return {}

    def fake_day_counts(_master):
        return {"january": 31, "february": 28, "march": 31}

    def fake_generate_tensors(n_days_by_month, _master, _corr):
        captured_days.append(dict(n_days_by_month))
        # 6 variables: Solar, Wind, BP, SP, C1, C2
        return {
            month: [np.ones((days, 24)) for _ in range(6)]
            for month, days in n_days_by_month.items()
        }

    def fake_create_matrix(num_prosumers, time_periods, *_args):
        return np.zeros((num_prosumers, 4, time_periods)), None

    def fake_twin(_tbd, _pbd, _ec, _pv, _wt, p2p_method):
        twin_calls.append(p2p_method)
        return None, {}, None, None, {}

    def fake_compute_kpis(*_args, return_intermediates=False):
        idx = iter_counter["i"]
        iter_counter["i"] += 1
        # Valors diferents per iteració per comprovar que el callback rep la mitjana
        val = 10.0 if idx % 2 == 0 else 20.0
        kpis = pd.DataFrame({"Self-Sufficiency Ratio": [val / 100, val / 100]}, index=["P1", "P2"])
        community = {"Community Self-Sufficiency": val / 100, "Community total saved in €": val}
        economic = pd.DataFrame({"Saved by entering community €": [val, val * 2]}, index=["P1", "P2"])
        social = pd.DataFrame({"Fairness": [0.5, 0.5]}, index=["P1", "P2"])
        environmental = pd.DataFrame({"Avoided": [1.0, 2.0]}, index=["P1", "P2"])
        intermediates = pd.DataFrame({"totalLoad": [100.0 + val, 200.0 + val]}, index=["P1", "P2"])
        assert return_intermediates is True
        return kpis, community, economic, social, environmental, {}, intermediates

    monkeypatch.setattr(doe_engine, "build_grand_correlation_matrices", fake_build_corr)
    monkeypatch.setattr(doe_engine, "get_month_day_counts", fake_day_counts)
    monkeypatch.setattr(doe_engine, "generate_3D_simulation_tensors", fake_generate_tensors)
    monkeypatch.setattr(doe_engine, "create_prosumer_time_matrix_stochastic", fake_create_matrix)
    monkeypatch.setattr(doe_engine, "twin", fake_twin)
    monkeypatch.setattr(doe_engine, "compute_prosumer_kpis", fake_compute_kpis)


def test_fullfactorial_app_filters_requested_months(monkeypatch):
    master_data_map, prosumer_based_data, df_ec_parameters = _build_minimal_inputs()
    captured_days = []
    twin_calls = []
    _patch_simulation_deps(monkeypatch, captured_days, twin_calls, {"i": 0})

    # Només es demana "March" i "January" (february no s'ha de generar)
    doe_matrix = pd.DataFrame(
        {
            "Month": ["March", "January"],
            "P2P Method": ["Market", "Environmental"],
        },
        index=[1, 2],
    )

    completed = doe_engine.fullfactorial_app(
        doe_matrix=doe_matrix,
        number_iterations=1,
        prosumer_based_data=prosumer_based_data,
        df_EC_parameters=df_ec_parameters,
        master_data_map=master_data_map,
        seed=42,
    )

    assert completed == 2
    assert len(captured_days) == 1
    assert set(captured_days[0].keys()) == {"january", "march"}
    assert "february" not in captured_days[0]
    assert twin_calls == ["P2P_market", "P2P_enviromental"]


def test_fullfactorial_app_invokes_callback_with_means_and_no_excels(monkeypatch, tmp_path):
    master_data_map, prosumer_based_data, df_ec_parameters = _build_minimal_inputs()
    captured_days = []
    twin_calls = []
    _patch_simulation_deps(monkeypatch, captured_days, twin_calls, {"i": 0})

    monkeypatch.setattr(doe_engine, "RESULTS_DOE_ROOT", str(tmp_path))

    doe_matrix = pd.DataFrame(
        {"Month": ["January"], "P2P Method": ["Social"]},
        index=[7],
    )

    callback_calls = []

    def on_done(**kwargs):
        callback_calls.append(kwargs)

    completed = doe_engine.fullfactorial_app(
        doe_matrix=doe_matrix,
        number_iterations=2,
        prosumer_based_data=prosumer_based_data,
        df_EC_parameters=df_ec_parameters,
        master_data_map=master_data_map,
        seed=123,
        on_experiment_done=on_done,
    )

    assert completed == 1
    assert len(callback_calls) == 1

    payload = callback_calls[0]
    assert payload["run_order"] == 7
    assert payload["p2p_method"] == "Social"
    assert payload["period"] == "january"
    assert payload["factors"] == {"P2P Method": "Social"}
    assert payload["current_experiment"] == 1
    assert payload["total_experiments"] == 1

    # Mitjana entre 10 i 20 = 15
    assert payload["comm_mean"]["Community total saved in €"] == pytest.approx(15.0)
    assert payload["comm_mean"]["Community Self-Sufficiency"] == pytest.approx(0.15)
    assert payload["pros_mean"]["P1"]["Saved by entering community €"] == pytest.approx(15.0)
    assert payload["pros_mean"]["P2"]["Saved by entering community €"] == pytest.approx(30.0)
    assert payload["intermediates_mean"]["P1"]["totalLoad"] == pytest.approx(115.0)

    # No s'ha de crear cap fitxer Excel intermedi
    assert list(tmp_path.rglob("*.xlsx")) == []


def test_fullfactorial_app_rejects_unknown_p2p_method(monkeypatch):
    master_data_map, prosumer_based_data, df_ec_parameters = _build_minimal_inputs()
    _patch_simulation_deps(monkeypatch, [], [], {"i": 0})

    doe_matrix = pd.DataFrame(
        {"Month": ["January"], "P2P Method": ["InvalidRule"]},
        index=[1],
    )

    with pytest.raises(ValueError, match="Unknown P2P method"):
        doe_engine.fullfactorial_app(
            doe_matrix=doe_matrix,
            number_iterations=1,
            prosumer_based_data=prosumer_based_data,
            df_EC_parameters=df_ec_parameters,
            master_data_map=master_data_map,
            seed=42,
        )