import json
from services import db


def _make_intermediates(monthly_load=100.0, own_consump=40.0, g2p=60.0, invested=1000.0):
    data = {k: 0.0 for k in db.ADDITIVE_INTERMEDIATES}
    data.update({k: 0.0 for k in db.FIXED_INTERMEDIATES})
    data.update({
        "E_total": 80.0,
        "own_consump": own_consump,
        "total_load": monthly_load,
        "G2P": g2p,
        "P2G": 20.0,
        "P2P_given": 10.0,
        "P2P_received": 10.0,
        "energy_surplus": 30.0,
        "energy_deficit": 70.0,
        "net_final_bill": 25.0,
        "saved_money": 15.0,
        "hypothetical_consumption_cost": 40.0,
        "PV_profit": 20.0,
        "total_invested": invested,
        "invested_pv": invested,
    })
    return data


def test_annual_not_computed_with_incomplete_months(temp_db):
    user = db.create_user("Test", "t1@test.com", "Pass123!")
    db.create_simulation("sim-inc", "Incompleta", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])

    db.save_monthly_experiment_result(
        simulation_id="sim-inc",
        experiment_id="experiment_1",
        run_order=0,
        p2p_method="Market",
        period="january",
        community_kpis_mean={"selfSufficiency": 0.4},
        community_intermediates=_make_intermediates(),
        prosumer_kpis_mean={"P1": {"selfSufficiency": 0.4}},
        prosumer_intermediates={"P1": _make_intermediates()},
    )
    assert db.compute_and_save_annual_results("sim-inc", "Market") is False


def test_annual_aggregates_additive_and_keeps_fixed_intermediates(temp_db):
    user = db.create_user("Test", "t2@test.com", "Pass123!")
    db.create_simulation("sim-full", "Anual", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])

    for idx, month in enumerate(sorted(db.MONTH_IDS)):
        inter = _make_intermediates(monthly_load=100.0, own_consump=40.0, g2p=60.0, invested=1000.0)
        db.save_monthly_experiment_result(
            simulation_id="sim-full",
            experiment_id="experiment_1",
            run_order=idx,
            p2p_method="Market",
            period=month,
            community_kpis_mean={"selfSufficiency": 0.4},
            community_intermediates=inter,
            prosumer_kpis_mean={"P1": {"selfSufficiency": 0.4}},
            prosumer_intermediates={"P1": inter},
        )

    assert db.compute_and_save_annual_results("sim-full", "Market") is True

    comm_rows = db.get_community_kpi_rows("sim-full", "experiment_1")
    annual_row = next(r for r in comm_rows if r["is_annual"] == 1)
    kpis = json.loads(annual_row["kpis_json"])

    # 12 mesos * 100 kWh = 1200 kWh (sumat); inversió fixa = 1000 € (no 12000 €!)
    assert kpis["totalLoad"] == 1200.0
    assert kpis["totalInvested"] == 1000.0
    assert kpis["selfSufficiency"] == 0.4
    assert kpis["totalFinalBill"] == 300.0


def test_mark_orphaned_simulations_failed(temp_db):
    user = db.create_user("Test", "t3@test.com", "Pass123!")
    db.create_simulation("sim-pending", "P", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])
    db.create_simulation("sim-running", "R", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])
    db.create_simulation("sim-done", "D", "2027-01-01T10:00:00+01:00", {}, 1, user["id"])
    db.update_simulation("sim-running", status="running")
    db.update_simulation("sim-done", status="completed")

    db.mark_orphaned_simulations_failed()

    assert db.get_user_simulation("sim-pending", user["id"])["status"] == "failed"
    assert db.get_user_simulation("sim-running", user["id"])["status"] == "failed"
    assert db.get_user_simulation("sim-done", user["id"])["status"] == "completed"