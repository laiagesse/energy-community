import api
from services import db


def test_health_check(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_register_and_login_flow(client):
    res_reg = client.post(
        "/auth/register",
        json={"name": "Laia", "email": "laia@test.com", "password": "Password123!"},
    )
    assert res_reg.status_code == 201
    assert "access_token" in res_reg.json()

    # Registre duplicat -> 409
    res_dup = client.post(
        "/auth/register",
        json={"name": "Laia 2", "email": "laia@test.com", "password": "Password123!"},
    )
    assert res_dup.status_code == 409

    # Login correcte -> 200
    res_login = client.post(
        "/auth/login",
        json={"email": "laia@test.com", "password": "Password123!"},
    )
    assert res_login.status_code == 200
    assert "access_token" in res_login.json()

    # Contrasenya incorrecta -> 401
    res_bad = client.post(
        "/auth/login",
        json={"email": "laia@test.com", "password": "wrong"},
    )
    assert res_bad.status_code == 401


def test_private_endpoints_require_auth(client):
    """Sense token Bearer, els endpoints privats han de retornar 401."""
    assert client.get("/simulations").status_code == 401
    assert client.get("/simulations/sim-inexistent/status").status_code == 401
    assert client.post("/simulations/sim-inexistent/cancel").status_code == 401
    assert client.delete("/simulations/sim-inexistent").status_code == 401
    assert client.get("/simulations/sim-inexistent/export").status_code == 401


def test_invalid_and_expired_token_rejected(client, monkeypatch):
    headers = {"Authorization": "Bearer token_completament_invalid"}
    assert client.get("/simulations", headers=headers).status_code == 401

    monkeypatch.setattr(api.time, "time", lambda: 1000)
    expired_token = api._create_access_token("user-123")
    monkeypatch.setattr(api.time, "time", lambda: 9999999999)
    assert api._verify_access_token(expired_token) is None


def test_user_isolation_across_endpoints(client, auth_headers):
    """Un usuari B no pot veure, consultar, cancel·lar ni esborrar simulacions de A."""
    user_a = auth_headers["a"]["user"]
    headers_a = auth_headers["a"]["headers"]
    headers_b = auth_headers["b"]["headers"]

    db.create_simulation(
        simulation_id="sim-privada-a",
        name="Sim A",
        created_at="2027-01-01T10:00:00+01:00",
        config={},
        prosumers_count=2,
        user_id=user_a["id"],
    )

    res_a = client.get("/simulations", headers=headers_a)
    assert res_a.status_code == 200
    assert res_a.json()["simulations"] == ["sim-privada-a"]

    res_b = client.get("/simulations", headers=headers_b)
    assert res_b.status_code == 200
    assert res_b.json()["simulations"] == []

    assert client.get("/simulations/sim-privada-a/status", headers=headers_b).status_code == 404
    assert client.post("/simulations/sim-privada-a/cancel", headers=headers_b).status_code == 404
    assert client.delete("/simulations/sim-privada-a", headers=headers_b).status_code == 404
    assert client.get("/simulations/sim-privada-a/export", headers=headers_b).status_code == 404

def test_run_simulation_rejects_missing_or_invalid_configuration(client, auth_headers):
    headers_a = auth_headers["a"]["headers"]

    # Falta el camp 'configuration' -> 422
    assert client.post("/simulation/run", headers=headers_a, data={}).status_code == 422

    # JSON invàlid -> 422
    assert client.post("/simulation/run", headers=headers_a, data={"configuration": "{malformed"}).status_code == 422

    # Llista de prosumers buida -> 422
    bad_cfg = '{"data": {"source": "example"}, "community": {}, "prosumers": [], "alternatives": {}}'
    assert client.post("/simulation/run", headers=headers_a, data={"configuration": bad_cfg}).status_code == 422


def test_cancel_completed_simulation_returns_409(client, auth_headers):
    user_a = auth_headers["a"]["user"]
    headers_a = auth_headers["a"]["headers"]

    db.create_simulation("sim-done-api", "Done", "2027-01-01T10:00:00+01:00", {}, 1, user_a["id"])
    db.update_simulation("sim-done-api", status="completed")

    assert client.post("/simulations/sim-done-api/cancel", headers=headers_a).status_code == 409


def test_results_endpoints_return_expected_payloads_and_404(client, auth_headers):
    user_a = auth_headers["a"]["user"]
    headers_a = auth_headers["a"]["headers"]

    db.create_simulation("sim-res-api", "API Res", "2027-01-01T10:00:00+01:00", {}, 1, user_a["id"])
    db.update_simulation("sim-res-api", status="completed", baseline_p2p="Market")
    db.save_monthly_experiment_result(
        "sim-res-api", "experiment_1", 0, "Market", "january",
        {"selfSufficiency": 0.4}, {},
        {"P1": {"selfSufficiency": 0.4}}, {},
    )

    assert client.get("/simulations/sim-res-api/experiments", headers=headers_a).status_code == 200
    assert client.get("/simulations/sim-res-api/experiments/experiment_1/kpis/community", headers=headers_a).status_code == 200
    assert client.get("/simulations/sim-res-api/experiments/experiment_1/kpis/prosumers", headers=headers_a).status_code == 200
    assert client.get("/simulations/sim-res-api/experiments/experiment_999/kpis/community", headers=headers_a).status_code == 404

    res_exp = client.get("/simulations/sim-res-api/export", headers=headers_a)
    assert res_exp.status_code == 200
    assert "spreadsheetml.sheet" in res_exp.headers["content-type"]

def test_launch_simulation_and_cancel_pending(client, auth_headers, monkeypatch):
    import json
    from services import wizard_simulation_service as ws

    headers_a = auth_headers["a"]["headers"]
    user_a = auth_headers["a"]["user"]

    monkeypatch.setattr(ws, "_ensure_worker_started", lambda: None)
    monkeypatch.setattr(ws, "_prepare_inputs", lambda cfg, uploads: {})

    config = {
        "simulationName": "Pending API Test",
        "data": {"source": "example"},
        "community": {
            "p2pRule": "market",
            "communityPv": 5,
            "communityWind": 0,
            "communityBattery": 0,
            "pvCost": 1200,
            "pvLife": 25,
            "windCost": 1500,
            "windLife": 20,
            "batteryCost": 500,
            "batteryLife": 10,
            "batteryChargePrice": 0.1,
        },
        "prosumers": [
            {
                "id": "Casa_1",
                "alpha": 1.0,
                "pv": 2,
                "wind": 0,
                "battery": 0,
                "consumption": {"source": "profile", "profileId": "working_couple_2"},
                "tariff": {"type": "fixed", "purchasePrice": 0.18, "sellingPrice": 0.08},
            }
        ],
        "alternatives": {"selectedMonths": ["january"], "selectedP2P": []},
    }

    res = client.post(
        "/simulation/run",
        headers=headers_a,
        data={"configuration": json.dumps(config)},
    )
    assert res.status_code == 202
    sim_id = res.json()["simulation_id"]

    status_res = client.get(f"/simulations/{sim_id}/status", headers=headers_a)
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "pending"

    cancel_res = client.post(f"/simulations/{sim_id}/cancel", headers=headers_a)
    assert cancel_res.status_code == 200

    assert db.get_user_simulation(sim_id, user_a["id"]) is None