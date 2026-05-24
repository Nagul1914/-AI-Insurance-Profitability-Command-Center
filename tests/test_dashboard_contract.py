import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_dashboard_payload_contract() -> None:
    payload_path = ROOT / "public" / "data" / "dashboard_data.json"
    payload = json.loads(payload_path.read_text(encoding="utf-8"))

    assert payload["metadata"]["dataset_slug"] == "thebumpkin/auto-insurance-claims-updated-to-2024"
    assert payload["kpis"]["customers"] > 9000
    assert payload["kpis"]["premium_revenue"] > payload["kpis"]["expected_claims_cost"]
    assert 0 <= payload["kpis"]["loss_ratio"] <= 1
    assert len(payload["recommendations"]) >= 20
    assert len(payload["customers"]) == payload["kpis"]["customers"]


def test_model_metrics_are_present() -> None:
    payload = json.loads((ROOT / "public" / "data" / "dashboard_data.json").read_text(encoding="utf-8"))
    metrics = payload["model_metrics"]

    assert metrics["claim_severity_model"]["r2"] > 0.7
    assert metrics["churn_model"]["roc_auc"] > 0.8
    assert metrics["cross_sell_model"]["roc_auc"] > 0.8
