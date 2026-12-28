import base64
import hashlib
import hmac
import json
import os
import time
from enum import Enum
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Path, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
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
    export_simulation_excel,
    get_experiment_community_kpis,
    get_experiment_prosumer_kpis,
    get_experiments,
    list_simulations,
)
from services.wizard_simulation_service import (
    SimulationInputError,
    cancel_simulation,
    get_simulation_status,
    start_simulation,
    validate_upload_name,
)

# ============================================================
# APP CONFIGURATION
# ============================================================
OPENAPI_TAGS = [
    {"name": "System", "description": "API health and status checks."},
    {"name": "Auth", "description": "User registration, login, and bearer token authentication."},
    {"name": "Simulation", "description": "Launch, monitor, list, cancel, and delete simulations."},
    {"name": "Results", "description": "Query experiments and community/prosumer KPIs."},
]

app = FastAPI(
    title="Renewable Energy Community Digital Twin API",
    description=(
        "REST API for the Stochastic Digital Twin of Renewable Energy Communities.\n\n"
        "All simulation and result endpoints require a valid `Authorization: Bearer <token>` header."
    ),
    version="1.0.0",
    openapi_tags=OPENAPI_TAGS,
)

init_db()
mark_orphaned_simulations_failed()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

AUTH_SECRET = os.getenv("AUTH_SECRET", "dev-secret-change-me-in-production")
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days


# ============================================================
# AUTH HELPERS
# ============================================================
def _create_access_token(user_id: str) -> str:
    payload = f"{user_id}:{int(time.time()) + TOKEN_TTL_SECONDS}"
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(f"{payload}:{sig}".encode("utf-8")).decode("utf-8")


def _verify_access_token(token: str) -> str | None:
    try:
        user_id, exp_str, sig = base64.urlsafe_b64decode(token.encode("utf-8")).decode("utf-8").split(":", 2)
        if int(exp_str) < int(time.time()):
            return None
        payload = f"{user_id}:{exp_str}"
        expected_sig = hmac.new(AUTH_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
        return user_id if hmac.compare_digest(sig, expected_sig) else None
    except Exception:
        return None


def get_current_user(
    authorization: str | None = Header(
        default=None,
        description="Bearer token returned by `/auth/login` or `/auth/register`.",
    ),
) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    user_id = _verify_access_token(authorization.removeprefix("Bearer ").strip())
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User not found.")
    return user


# ============================================================
# ENUMS & SCHEMAS
# ============================================================
class SimulationStatus(str, Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"


class ErrorResponse(BaseModel):
    detail: str


class HealthStatus(BaseModel):
    status: str = Field("ok", examples=["ok"])


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = Field("bearer", examples=["bearer"])
    user: UserResponse


class WizardSimulationRequest(BaseModel):
    simulationName: Optional[str] = None
    data: Dict[str, Any]
    community: Dict[str, Any]
    prosumers: List[Dict[str, Any]] = Field(..., min_length=1, max_length=1000)
    alternatives: Dict[str, Any]


class WizardSimulationCreatedResponse(BaseModel):
    simulation_id: str
    status: SimulationStatus


class SimulationStatusResponse(BaseModel):
    simulation_id: str
    name: Optional[str] = None
    created_at: Optional[str] = None
    status: SimulationStatus
    current_experiment: Optional[int] = None
    total_experiments: Optional[int] = None
    prosumers_count: Optional[int] = None
    progress_percentage: Optional[float] = Field(None, ge=0, le=100)
    start_time: Optional[str] = None
    error: Optional[str] = None


class SimulationItem(BaseModel):
    id: str
    name: str
    created_at: str
    status: SimulationStatus
    baseline_p2p: Optional[str] = None
    prosumers_count: Optional[int] = None
    scenarios_count: Optional[int] = None
    current_experiment: Optional[int] = None
    total_experiments: Optional[int] = None
    progress_percentage: Optional[float] = None


class SimulationListResponse(BaseModel):
    simulations: List[str]
    items: List[SimulationItem]


class PeriodOption(BaseModel):
    id: str
    label: str
    derived: bool


class ExperimentItem(BaseModel):
    id: str
    name: str
    is_baseline: bool
    run_orders: Dict[str, int]
    available_periods: List[PeriodOption]
    period_type: str = "month"


class ExperimentsResponse(BaseModel):
    simulation_id: Optional[str] = None
    simulation_name: Optional[str] = None
    created_at: Optional[str] = None
    baseline_p2p: Optional[str] = None
    experiments: List[ExperimentItem]
    period_type: Optional[str] = "month"


class KpiValue(BaseModel):
    value: Optional[float] = None


class CommunityPeriodKpis(BaseModel):
    id: str
    label: str
    kpis: Dict[str, KpiValue]


class CommunityKpisResponse(BaseModel):
    simulation_id: str
    experiment_id: str
    type: str = "community"
    period_type: str
    periods: List[CommunityPeriodKpis]


class ProsumerPeriodKpis(BaseModel):
    id: str
    label: str
    prosumers: Dict[str, Dict[str, KpiValue]]


class ProsumerKpisResponse(BaseModel):
    simulation_id: str
    experiment_id: str
    type: str = "prosumers"
    period_type: str
    periods: List[ProsumerPeriodKpis]


# ============================================================
# SYSTEM & AUTH ENDPOINTS
# ============================================================
@app.get("/health", tags=["System"], summary="Check API health", response_model=HealthStatus)
def health_check():
    return HealthStatus(status="ok")


@app.post(
    "/auth/register",
    status_code=201,
    tags=["Auth"],
    summary="Register a new user account",
    response_model=AuthResponse,
    responses={409: {"model": ErrorResponse, "description": "Email already exists."}},
)
def register_user(payload: RegisterRequest):
    try:
        user = create_user(payload.name, payload.email, payload.password)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    return {"access_token": _create_access_token(user["id"]), "token_type": "bearer", "user": user}


@app.post(
    "/auth/login",
    tags=["Auth"],
    summary="Log in with email and password",
    response_model=AuthResponse,
    responses={401: {"model": ErrorResponse, "description": "Invalid email or password."}},
)
def login_user(payload: LoginRequest):
    user = authenticate_user(payload.email, payload.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"access_token": _create_access_token(user["id"]), "token_type": "bearer", "user": user}


# ============================================================
# SIMULATION ENDPOINTS
# ============================================================
@app.post(
    "/simulation/run",
    status_code=202,
    tags=["Simulation"],
    summary="Enqueue a community simulation",
    response_model=WizardSimulationCreatedResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        422: {"model": ErrorResponse, "description": "Invalid configuration JSON or CSV upload."},
    },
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
        simulation_id = start_simulation(configuration, upload_files, user_id=current_user["id"])
    except SimulationInputError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    return {"simulation_id": simulation_id, "status": SimulationStatus.pending}


@app.get(
    "/simulations",
    tags=["Simulation"],
    summary="List user simulations",
    response_model=SimulationListResponse,
    responses={401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."}},
)
def get_simulations(current_user: dict = Depends(get_current_user)):
    return list_simulations(user_id=current_user["id"])


@app.get(
    "/simulations/{simulation_id}/status",
    tags=["Simulation"],
    summary="Get simulation status",
    response_model=SimulationStatusResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation not found."},
    },
)
def read_wizard_simulation_status(
    simulation_id: str = Path(..., description="Unique identifier of the simulation."),
    current_user: dict = Depends(get_current_user),
):
    status = get_simulation_status(simulation_id, user_id=current_user["id"])
    if status is None:
        raise HTTPException(status_code=404, detail="Simulation not found.")
    return status


@app.post(
    "/simulations/{simulation_id}/cancel",
    tags=["Simulation"],
    summary="Cancel a queued or running simulation",
    response_model=SimulationStatusResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation not found."},
        409: {"model": ErrorResponse, "description": "Simulation is not currently pending or running."},
    },
)
def cancel_wizard_simulation(
    simulation_id: str = Path(..., description="Unique identifier of the simulation to cancel."),
    current_user: dict = Depends(get_current_user),
):
    try:
        return cancel_simulation(simulation_id, user_id=current_user["id"])
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@app.delete(
    "/simulations/{simulation_id}",
    status_code=204,
    tags=["Simulation"],
    summary="Delete a simulation",
    responses={
        204: {"description": "Simulation deleted successfully."},
        400: {"model": ErrorResponse, "description": "Invalid simulation identifier."},
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation not found."},
    },
)
def remove_simulation(
    simulation_id: str = Path(..., description="Unique identifier of the simulation to delete."),
    current_user: dict = Depends(get_current_user),
):
    try:
        delete_simulation(simulation_id, user_id=current_user["id"])
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


# ============================================================
# RESULTS ENDPOINTS
# ============================================================
@app.get(
    "/simulations/{simulation_id}/export",
    tags=["Results"],
    summary="Export full simulation results as Excel (.xlsx)",
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation not found."},
    },
)
def export_simulation(
    simulation_id: str = Path(..., description="Unique identifier of the simulation."),
    current_user: dict = Depends(get_current_user),
):
    try:
        excel_stream, filename = export_simulation_excel(simulation_id, user_id=current_user["id"])
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error

    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get(
    "/simulations/{simulation_id}/experiments",
    tags=["Results"],
    summary="List experiments for a simulation",
    response_model=ExperimentsResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation not found."},
    },
)
def read_simulation_experiments(
    simulation_id: str = Path(..., description="Unique identifier of the simulation."),
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiments(simulation_id, user_id=current_user["id"])
    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get(
    "/simulations/{simulation_id}/experiments/{experiment_id}/kpis/community",
    tags=["Results"],
    summary="Get community KPIs for an experiment",
    response_model=CommunityKpisResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation or experiment not found."},
    },
)
def read_simulation_community_kpis(
    simulation_id: str = Path(..., description="Unique identifier of the simulation."),
    experiment_id: str = Path(..., description="Experiment identifier (e.g. `experiment_1`)."),
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiment_community_kpis(simulation_id, experiment_id, user_id=current_user["id"])
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@app.get(
    "/simulations/{simulation_id}/experiments/{experiment_id}/kpis/prosumers",
    tags=["Results"],
    summary="Get prosumer KPIs for an experiment",
    response_model=ProsumerKpisResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Missing, invalid, or expired token."},
        404: {"model": ErrorResponse, "description": "Simulation or experiment not found."},
    },
)
def read_simulation_prosumer_kpis(
    simulation_id: str = Path(..., description="Unique identifier of the simulation."),
    experiment_id: str = Path(..., description="Experiment identifier (e.g. `experiment_1`)."),
    current_user: dict = Depends(get_current_user),
):
    try:
        return get_experiment_prosumer_kpis(simulation_id, experiment_id, user_id=current_user["id"])
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(status_code=404, detail=str(error)) from error