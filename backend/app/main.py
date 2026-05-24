from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT / "public" / "data" / "dashboard_data.json"

app = FastAPI(
    title="AI Insurance Profitability Command Centre API",
    version="1.0.0",
    description="Serves profitability, claim, churn, cross-sell, and governance analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ScenarioRequest(BaseModel):
    premium_lift: float = 0
    claim_inflation: float = 0
    commission_shift: float = 0
    cac_shift: float = 0
    retention_lift: float = 0


def load_payload() -> dict[str, Any]:
    if not DATA_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="Dashboard data not found. Run pipeline/build_project_data.py first.",
        )
    return json.loads(DATA_PATH.read_text(encoding="utf-8"))


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/dashboard")
def dashboard() -> dict[str, Any]:
    return load_payload()


@app.get("/recommendations")
def recommendations(limit: int = 20) -> list[dict[str, Any]]:
    payload = load_payload()
    return payload["recommendations"][: max(1, min(limit, 50))]


@app.get("/models")
def models() -> dict[str, Any]:
    payload = load_payload()
    return payload["model_metrics"]


@app.post("/analyst")
def analyst(scenario: ScenarioRequest) -> dict[str, Any]:
    payload = load_payload()
    kpis = payload["kpis"]
    profit = kpis["expected_profit"]
    claim_pressure = scenario.claim_inflation - scenario.premium_lift
    retention_note = (
        "Retention actions should materially improve profit."
        if scenario.retention_lift >= 10
        else "Retention lift is modest; target save offers carefully."
    )
    return {
        "headline": (
            f"Base expected profit is ${profit:,.0f}; scenario claim pressure is {claim_pressure:.1f} points."
        ),
        "priorities": [
            retention_note,
            "Scale channels where CAC payback remains under three months.",
            "Review segments whose combined ratio approaches or exceeds 100%.",
        ],
    }
