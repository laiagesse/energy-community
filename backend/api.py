import base64
import hashlib
import hmac
import json
import os
import time
from enum import Enum
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError
from starlette.datastructures import UploadFile

from services.db import (
    authenticate_user,
    create_user,
    get_user_by_id,
    init_db,
    mark_orphaned_simulations_failed,
)
from services.results_service import (
    delete_simulation,
    get_experiment_community_kpis,
    get_experiment_prosumer_kpis,
    get_experiments,
    list_simulations,
)
from services.wizard_simulation_service import (
    SimulationBusyError,
    SimulationInputError,
    cancel_simulation,
    get_simulation_status,
    list_active_simulations,
    start_simulation,
    validate_upload_name,
)

app = FastAPI(
    title="Renewable Energy Community Digital Twin API",
    description="""
API documentation for the Stochastic Digital Twin of Renewable Energy Communities.

This API defines the interface between the Digital Twin and the other components of the project.
""",
    version="1.0.0"
)

init_db()
mark_orphaned_simulations_failed()

AUTH_SECRET = os.getenv("AUTH_SECRET", "dev-secret-change-me-in-production")


def _create_access_token(user_id: str) -> str:
    payload = f"{user_id}:{int(time.time()) + 60 * 60 * 24 * 7}"  # 7 dies
    sig = hmac.new(
        AUTH_SECRET.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    raw = f"{payload}:{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("utf-8")


def _verify_access_token(token: str) -> str | None:
    try:
        raw = base64.urlsafe_b64decode(token.encode("utf-8")).decode("utf-8")
        user_id, exp_str, sig = raw.split(":", 2)
        if int(exp_str) < int(time.time()):
            return None
        payload = f"{user_id}:{exp_str}"
        expected_sig = hmac.new(
            AUTH_SECRET.encode("utf-8"),
            payload.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        return user_id
    except Exception:
        return None


def get_current_user(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")

    token = authorization.removeprefix("Bearer ").strip()
    user_id = _verify_access_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")

    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User not found.")

    return user


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


@app.post("/auth/register", status_code=201, tags=["Auth"])
def register_user(payload: RegisterRequest):
    try:
        user = create_user(payload.name, payload.email, payload.password)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error

    return {
        "access_token": _create_access_token(user["id"]),
        "token_type": "bearer",
        "user": user,
    }


@app.post("/auth/login", tags=["Auth"])
def login_user(payload: LoginRequest):
    user = authenticate_user(payload.email, payload.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return {
        "access_token": _create_access_token(user["id"]),
        "token_type": "bearer",
        "user": user,
    }


# Allows the development frontend to call the backend from its own local port.
# Restrict this list to the deployed frontend origin before production deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class DataSource(str, Enum):
    default = "default"
    custom = "custom"


class Season(str, Enum):
    winter = "Winter"
    spring = "Spring"
    summer = "Summer"
    autumn = "Autumn"


class P2PMethod(str, Enum):
    market = "Market"
    one_price = "One price"
    social = "Social"
    environmental = "Environmental"


class SimulationStatus(str, Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"
    cancelled = "cancelled"


class PlotCategory(str, Enum):
    ci = "CI Plots"
    pareto = "Pareto Plots"
    sobol = "Sobol Plots"


class DatasetFiles(BaseModel):
    pv: str = Field(..., title="PV generation file", examples=["Photovoltaic_generation_data.csv"])
    wind: str = Field(..., title="Wind generation file", examples=["Wind_generation_data.csv"])
    buying_price: str = Field(..., title="Electricity buying price file", examples=["Spanish_Buying_price_ESIOS.csv"])
    selling_price: str = Field(..., title="Electricity selling price file", examples=["Spanish_Selling_price_ESIOS.csv"])
    consumptions: str = Field(..., title="Prosumer consumption file", examples=["Consumption.csv"])


class DatasetConfiguration(BaseModel):
    data_source: DataSource = Field(..., description="Default or custom dataset.", examples=["custom", "default"])
    dataset_folder: Optional[str] = Field(None, title="Dataset folder", examples=["Datasets/Custom/MyCommunity"])
    files: Optional[DatasetFiles] = Field(None, title="Dataset files")


class CommunityParameters(BaseModel):
    UIC_PV: float = Field(1000.0, gt=0)
    UIC_WT: float = Field(2000.0, gt=0)
    UIC_B: float = Field(800.0, gt=0)
    UL_PV: float = Field(25.0, gt=0)
    UL_WT: float = Field(30.0, gt=0)
    UL_B: float = Field(10.0, gt=0)
    pw_pv_pr: float = Field(0.0, ge=0)
    pw_wt_pr: float = Field(1.5762, ge=0)
    ic_pr: float = Field(0.0, ge=0)
    BP_charging_allowed: float = Field(0.1677)


class AdvancedParameters(BaseModel):
    MCH: float = Field(0.15)
    MDCH: float = Field(0.15)
    PR: float = Field(1.0)
    CO2_eq_upfront_PV: float = Field(1887.0)
    CO2_eq_upfront_WT: float = Field(1235.0)
    CO2_eq_upfront_batt: float = Field(55.0)
    CO2_eq_emission_grid: float = Field(0.308)


class Prosumer(BaseModel):
    prosumer_id: str = Field(..., examples=["Prosumer_1"])
    alpha: float = Field(0.2)
    MPW_PV: float = Field(15.0)
    MPW_WT: float = Field(15.0)
    ME_B: float = Field(10.0)
    pw_pv: float = Field(0.0)
    pw_wt: float = Field(0.0)
    ic_B: float = Field(0.0)
    tariff: float = Field(3.0)


class LevelDefinition(BaseModel):
    level_id: int
    reference_value: float
    per_prosumer_values: Dict[str, float] = Field(default_factory=dict)


class FactorConfig(BaseModel):
    seasons: Optional[List[Season]] = None
    p2p_methods: Optional[List[P2PMethod]] = None
    tariff_variance_pct: Optional[float] = Field(default=None, ge=1, le=100)
    consumption_variance_pct: Optional[float] = Field(default=None, ge=1, le=100)
    battery: Optional[List[LevelDefinition]] = None
    wt_installed: Optional[List[LevelDefinition]] = None
    pv_installed: Optional[List[LevelDefinition]] = None


class BaselineConfig(BaseModel):
    season: Optional[Season] = None
    p2p_method: Optional[P2PMethod] = None
    tariff_variance_pct: Optional[float] = Field(default=None, ge=0, le=100)
    consumption_variance_pct: Optional[float] = Field(default=None, ge=0, le=100)
    battery_level_id: Optional[int] = None
    wt_installed_level_id: Optional[int] = None
    pv_installed_level_id: Optional[int] = None


class DoEConfiguration(BaseModel):
    enabled: bool = True
    factors: FactorConfig
    baseline: BaselineConfig = None


class MonteCarloSettings(BaseModel):
    num_iterations: int = Field(200, ge=1)
    n_days: int = Field(31, ge=1, le=365)
    sim_seed: int = 10


class SimulationRequest(BaseModel):
    dataset: DatasetConfiguration
    community_parameters: CommunityParameters
    advanced_parameters: Optional[AdvancedParameters] = None
    prosumers: List[Prosumer] = Field(..., min_length=1, max_length=1000)
    doe: DoEConfiguration
    monte_carlo: MonteCarloSettings


class WizardSimulationRequest(BaseModel):
    simulationName: str | None = None
    data: Dict[str, Any]
    community: Dict[str, Any]
    prosumers: List[Dict[str, Any]] = Field(..., min_length=1, max_length=1000)
    alternatives: Dict[str, Any]


class HealthStatus(BaseModel):
    status: str = Field("ok", examples=["ok"])


class ExperimentSummary(BaseModel):
    experiment_id: str


class SimulationCreatedResponse(BaseModel):
    experiment_id: str
    status: SimulationStatus


class WizardSimulationCreatedResponse(BaseModel):
    simulation_id: str
    status: SimulationStatus


class SimulationStatusResponse(BaseModel):
    simulation_id: str
    status: SimulationStatus
    result_id: Optional[str] = None
    current_experiment: Optional[int] = None
    total_experiments: Optional[int] = None
    progress_percentage: Optional[float] = None
    start_time: Optional[str] = None
    error: Optional[str] = None


class ExperimentKPI(BaseModel):
    kpi: str
    mean: float
    ci: float
    median: float
    min: float
    max: float
    std: float
    q1: float
    q3: float
    cv: float
    ci_low: float
    ci_high: float


class ExperimentProsumerKPI(ExperimentKPI):
    prosumer: str


class BaselineCommunityKPI(BaseModel):
    kpi: str
    autumn: Optional[str] = None
    spring: Optional[str] = None
    summer: Optional[str] = None
    winter: Optional[str] = None


class BaselineProsumerKPI(BaseModel):
    prosumer: str
    kpi: str
    autumn: Optional[str] = None
    spring: Optional[str] = None
    summer: Optional[str] = None
    winter: Optional[str] = None


class PlotListResponse(BaseModel):
    experiment_id: str
    category: PlotCategory
    filenames: List[str]


# ============================================================
# DOCUMENTED ENDPOINTS
# ============================================================
@app.get(
    "/health",
    tags=["System"],
    summary="Check API health",
    description="Checks whether the FastAPI service is running correctly.",
    response_model=HealthStatus,
)
def health_check():
    return HealthStatus(status="ok")


@app.post(
    "/simulation/run",
    response_model=WizardSimulationCreatedResponse,
    status_code=202,
    tags=["Simulation"],
    summary="Launch the community wizard simulation",
    description=(
        "Accepts a multipart form with a JSON 'configuration' field and optional CSV uploads. "
        "The request is executed asynchronously by the existing Digital Twin engine."
    ),
)
async def launch_wizard_simulation(
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    form = await request.form()
    raw_configuration = form.get("configuration")
    if not isinstance(raw_configuration, str):
        raise HTTPException(status_code=422, detail="A JSON 'configuration' form field is required.")

    try:
        configuration = WizardSimulationRequest.model_validate(json.loads(raw_configuration)).model_dump()
    except (json.JSONDecodeError, ValidationError) as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    upload_files = {}
    for field_name, value in form.multi_items():
        if not isinstance(value, UploadFile):
            continue
        try:
            validate_upload_name(field_name, value.filename or "")
        except SimulationInputError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        upload_files[field_name] = value

    try:
        simulation_id = start_simulation(
            configuration,
            upload_files,
            user_id=current_user["id"],
        )
    except SimulationBusyError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    except SimulationInputError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    return {"simulation_id": simulation_id, "status": SimulationStatus.pending}


@app.get(
    "/simulations/{simulation_id}/status",
    response_model=SimulationStatusResponse,
    tags=["Simulation"],
    summary="Get community simulation status",
)
def read_wizard_simulation_status(
    simulation_id: str,
    current_user: dict = Depends(get_current_user),
):
    status = get_simulation_status(simulation_id, user_id=current_user["id"])
    if status is None:
        raise HTTPException(status_code=404, detail="Simulation not found.")
    return status


@app.post(
    "/simulations/{simulation_id}/cancel",
    response_model=SimulationStatusResponse,
    tags=["Simulation"],
    summary="Cancel a running simulation",
)
def cancel_wizard_simulation(
    simulation_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        return cancel_simulation(simulation_id, user_id=current_user["id"])
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@app.get("/simulations")
def get_simulations(current_user: dict = Depends(get_current_user)):
    try:
        uid = current_user["id"]
        active = list_active_simulations(user_id=uid)
        active_ids = {item["id"] for item in active}

        raw_completed = list_simulations(user_id=uid)
        completed_items = (
            raw_completed.get("items", [])
            if isinstance(raw_completed, dict)
            else raw_completed
        )

        completed = [
            {"status": "completed", **item}
            for item in completed_items
            if item.get("id") not in active_ids
        ]

        items = [*active, *completed]
        return {
            "simulations": [item["id"] for item in items],
            "items": items,
        }
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.delete("/simulations/{simulation_id}", status_code=204)
def remove_simulation(
    simulation_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        delete_simulation(simulation_id, user_id=current_user["id"])
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get("/simulations/{simulation_id}/experiments")
def read_simulation_experiments(
    simulation_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiments(simulation_id, user_id=current_user["id"])
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.get("/simulations/{simulation_id}/experiments/{experiment_id}/kpis/community")
def read_simulation_community_kpis(
    simulation_id: str,
    experiment_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiment_community_kpis(
            simulation_id,
            experiment_id,
            user_id=current_user["id"],
        )
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get("/simulations/{simulation_id}/experiments/{experiment_id}/kpis/prosumers")
def read_simulation_prosumer_kpis(
    simulation_id: str,
    experiment_id: str,
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiment_prosumer_kpis(
            simulation_id,
            experiment_id,
            user_id=current_user["id"],
        )
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get(
    "/experiments/{experiment_id}/plots/{category}",
    response_model=PlotListResponse,
    tags=["Results"],
    summary="List the image files available for a plot category",
)
def list_plots(
    experiment_id: str,
    category: PlotCategory,
) -> PlotListResponse:
    return {
        "experiment_id": experiment_id,
        "category": category,
        "filenames": [],
    }


@app.get(
    "/experiments/{experiment_id}/plots/{category}/{filename}",
    response_class=FileResponse,
    tags=["Results"],
    summary="Return the specific plot image",
)
def get_plot_image(
    experiment_id: str,
    category: PlotCategory,
    filename: str,
) -> FileResponse:
    return FileResponse(
        path=f"results/{experiment_id}/plots/{category.value}/{filename}",
        media_type="image/png",
        filename=filename,
    )