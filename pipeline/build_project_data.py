from __future__ import annotations

import hashlib
import json
import math
import re
import warnings
from pathlib import Path
from typing import Any

import duckdb
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

try:
    from xgboost import XGBClassifier, XGBRegressor

    HAS_XGBOOST = True
except Exception:  # pragma: no cover - optional dependency fallback
    HAS_XGBOOST = False

try:
    import shap

    HAS_SHAP = True
except Exception:  # pragma: no cover - optional dependency fallback
    HAS_SHAP = False


ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
PUBLIC_DATA_DIR = ROOT / "public" / "data"
MODEL_DIR = ROOT / "models"

DATASET_SLUG = "thebumpkin/auto-insurance-claims-updated-to-2024"
DATASET_URL = "https://www.kaggle.com/datasets/thebumpkin/auto-insurance-claims-updated-to-2024"
SOURCE_FILE = "AutoInsuranceClaims2024.csv"

CHANNEL_COMMISSION_RATE = {
    "Agent": 0.12,
    "Branch": 0.09,
    "Call Center": 0.07,
    "Web": 0.04,
}

CHANNEL_CAC = {
    "Agent": 260.0,
    "Branch": 190.0,
    "Call Center": 135.0,
    "Web": 75.0,
}

SALES_REPS = {
    "Agent": ["Avery Patel", "Maya Brooks", "Jordan Lee", "Riley Morgan"],
    "Branch": ["Casey Nguyen", "Taylor Shaw", "Nina Kapoor", "Marcus Reed"],
    "Call Center": ["Sam Carter", "Priya Nair", "Drew Collins", "Elena Torres"],
    "Web": ["Digital Direct", "Web Growth Desk", "Partner Marketplace", "Lifecycle Automation"],
}


def snake_case(value: str) -> str:
    value = re.sub(r"[^0-9a-zA-Z]+", "_", value.strip())
    value = re.sub(r"_+", "_", value)
    return value.strip("_").lower()


def stable_uniform(*parts: object) -> float:
    key = "|".join(str(part) for part in parts)
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:12]
    return int(digest, 16) / float(0xFFFFFFFFFFFF)


def stable_choice(options: list[str], *parts: object) -> str:
    idx = int(stable_uniform(*parts) * len(options)) % len(options)
    return options[idx]


def money(value: float) -> float:
    if not math.isfinite(float(value)):
        return 0.0
    return round(float(value), 2)


def pct(value: float) -> float:
    if not math.isfinite(float(value)):
        return 0.0
    return round(float(value), 4)


def clean_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    clean: list[dict[str, Any]] = []
    for record in records:
        clean_record = {}
        for key, value in record.items():
            if isinstance(value, (np.integer,)):
                clean_record[key] = int(value)
            elif isinstance(value, (np.floating,)):
                clean_record[key] = None if pd.isna(value) else float(value)
            elif pd.isna(value):
                clean_record[key] = None
            else:
                clean_record[key] = value
        clean.append(clean_record)
    return clean


def load_raw_data() -> pd.DataFrame:
    raw_file = RAW_DIR / SOURCE_FILE
    if not raw_file.exists():
        candidates = list(RAW_DIR.glob("*.csv"))
        if not candidates:
            raise FileNotFoundError(
                f"No CSV found in {RAW_DIR}. Run: kaggle datasets download -d {DATASET_SLUG} -p data/raw --unzip"
            )
        raw_file = candidates[0]

    df = pd.read_csv(raw_file)
    df.columns = [snake_case(column) for column in df.columns]
    return df


def enrich_business_fields(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["effective_to_date"] = pd.to_datetime(df["effective_to_date"], errors="coerce")
    df["effective_month"] = df["effective_to_date"].dt.to_period("M").astype(str)
    df["region"] = df["state"]
    df["product"] = df["coverage"]
    df["channel"] = df["sales_channel"]
    df["policy_count"] = df["number_of_policies"].clip(lower=1)
    df["tenure_years"] = (df["months_since_policy_inception"] / 12).round(1)
    df["annual_premium"] = df["monthly_premium_auto"] * 12 * df["policy_count"]
    df["actual_claims_cost"] = df["total_claim_amount"].clip(lower=0)
    df["actual_loss_ratio"] = df["actual_claims_cost"] / df["annual_premium"].replace(0, np.nan)
    df["actual_loss_ratio"] = df["actual_loss_ratio"].replace([np.inf, -np.inf], np.nan).fillna(0)

    df["commission_rate"] = df["channel"].map(CHANNEL_COMMISSION_RATE).fillna(0.08)
    df["commission_cost"] = df["annual_premium"] * df["commission_rate"]
    df["cac"] = df["channel"].map(CHANNEL_CAC).fillna(150.0)
    df["opex_cost"] = df["annual_premium"] * 0.08

    tenure_bins = [-1, 1, 3, 6, 10, 100]
    tenure_labels = ["0-1 yrs", "1-3 yrs", "3-6 yrs", "6-10 yrs", "10+ yrs"]
    df["tenure_band"] = pd.cut(df["tenure_years"], bins=tenure_bins, labels=tenure_labels).astype(str)

    value_quantile = df["customer_lifetime_value"].rank(pct=True)
    risk_quantile = df["actual_loss_ratio"].rank(pct=True)
    df["customer_segment"] = np.select(
        [
            (value_quantile >= 0.75) & (risk_quantile <= 0.5),
            (value_quantile >= 0.75) & (risk_quantile > 0.5),
            (value_quantile < 0.35) & (risk_quantile > 0.6),
            df["number_of_open_complaints"] > 1,
        ],
        ["High value / efficient", "High value / high loss", "Low value / high loss", "Service recovery"],
        default="Core book",
    )

    proxy_age = (
        24
        + df["tenure_years"] * 0.9
        + df["education_index"].fillna(1) * 3.2
        + df["marital_status_index"].fillna(0) * 4.5
        + df["customer"].map(lambda x: stable_uniform(x, "age")) * 18
    )
    age_bins = [0, 30, 40, 50, 60, 200]
    age_labels = ["Under 30", "30-39", "40-49", "50-59", "60+"]
    df["age_group"] = pd.cut(proxy_age, bins=age_bins, labels=age_labels).astype(str)

    df["sales_rep"] = df.apply(
        lambda row: stable_choice(SALES_REPS.get(row["channel"], SALES_REPS["Branch"]), row["customer"], row["state"]),
        axis=1,
    )

    churn_rule = (
        0.12
        + (df["response"].eq("No")).astype(float) * 0.09
        + (df["marital_status"].eq("Single")).astype(float) * 0.04
        + (df["employment_status"].isin(["Unemployed", "Disabled"])).astype(float) * 0.07
        + (df["number_of_open_complaints"].clip(upper=3) * 0.045)
        + (df["actual_loss_ratio"] > 0.85).astype(float) * 0.08
        + (df["months_since_last_claim"] <= 6).astype(float) * 0.03
        + (df["renew_offer_type"] >= 3).astype(float) * 0.06
        - (value_quantile >= 0.75).astype(float) * 0.04
        - (df["tenure_years"] > 6).astype(float) * 0.03
    )
    df["churn_proxy_probability"] = churn_rule.clip(0.04, 0.82)
    churn_label_score = df["churn_proxy_probability"] + df["customer"].map(lambda x: stable_uniform(x, "churn") * 0.035)
    df["churned"] = (churn_label_score >= churn_label_score.quantile(0.68)).astype(int)

    cross_sell_rule = (
        0.10
        + (df["policy_count"] <= 2).astype(float) * 0.18
        + (value_quantile >= 0.6).astype(float) * 0.12
        + (df["income"] > df["income"].median()).astype(float) * 0.06
        + (df["response"].eq("Yes")).astype(float) * 0.17
        + (df["product"].eq("Basic")).astype(float) * 0.08
        - (df["number_of_open_complaints"].clip(upper=3) * 0.04)
        - (df["actual_loss_ratio"] > 0.95).astype(float) * 0.08
    )
    df["cross_sell_proxy_probability"] = cross_sell_rule.clip(0.03, 0.88)
    cross_label_score = df["cross_sell_proxy_probability"] + df["customer"].map(
        lambda x: stable_uniform(x, "cross_sell") * 0.04
    )
    df["cross_sell_accepted"] = (cross_label_score >= cross_label_score.quantile(0.62)).astype(int)
    return df


def make_preprocessor(df: pd.DataFrame, features: list[str]) -> ColumnTransformer:
    categorical = [feature for feature in features if df[feature].dtype == "object" or str(df[feature].dtype) == "category"]
    numeric = [feature for feature in features if feature not in categorical]
    return ColumnTransformer(
        transformers=[
            (
                "num",
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]),
                numeric,
            ),
            (
                "cat",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
                    ]
                ),
                categorical,
            ),
        ],
        remainder="drop",
        verbose_feature_names_out=False,
    )


def fit_models(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any], dict[str, list[dict[str, Any]]]]:
    features = [
        "region",
        "product",
        "education",
        "employment_status",
        "gender",
        "income",
        "location",
        "marital_status",
        "monthly_premium_auto",
        "months_since_last_claim",
        "months_since_policy_inception",
        "number_of_open_complaints",
        "policy_count",
        "policy_type",
        "policy",
        "renew_offer_type",
        "channel",
        "vehicle_class",
        "vehicle_size",
        "tenure_years",
        "age_group",
    ]

    claim_y = df["actual_claims_cost"]
    churn_y = df["churned"]
    cross_y = df["cross_sell_accepted"]

    X = df[features]
    X_train, X_test, claim_train, claim_test = train_test_split(
        X, claim_y, test_size=0.24, random_state=42
    )
    _, _, churn_train, churn_test = train_test_split(X, churn_y, test_size=0.24, random_state=42)
    _, _, cross_train, cross_test = train_test_split(X, cross_y, test_size=0.24, random_state=42)

    if HAS_XGBOOST:
        claim_estimator = XGBRegressor(
            n_estimators=260,
            max_depth=4,
            learning_rate=0.045,
            subsample=0.9,
            colsample_bytree=0.85,
            objective="reg:squarederror",
            random_state=42,
            n_jobs=2,
        )
        churn_estimator = XGBClassifier(
            n_estimators=220,
            max_depth=3,
            learning_rate=0.05,
            subsample=0.9,
            colsample_bytree=0.85,
            eval_metric="logloss",
            random_state=42,
            n_jobs=2,
        )
        cross_estimator = XGBClassifier(
            n_estimators=220,
            max_depth=3,
            learning_rate=0.05,
            subsample=0.9,
            colsample_bytree=0.85,
            eval_metric="logloss",
            random_state=42,
            n_jobs=2,
        )
    else:  # pragma: no cover - environment fallback
        claim_estimator = HistGradientBoostingRegressor(max_iter=220, learning_rate=0.05, random_state=42)
        churn_estimator = HistGradientBoostingClassifier(max_iter=220, learning_rate=0.05, random_state=42)
        cross_estimator = HistGradientBoostingClassifier(max_iter=220, learning_rate=0.05, random_state=42)

    claim_model = Pipeline([("preprocess", make_preprocessor(df, features)), ("model", claim_estimator)])
    churn_model = Pipeline([("preprocess", make_preprocessor(df, features)), ("model", churn_estimator)])
    cross_model = Pipeline([("preprocess", make_preprocessor(df, features)), ("model", cross_estimator)])

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        claim_model.fit(X_train, claim_train)
        churn_model.fit(X_train, churn_train)
        cross_model.fit(X_train, cross_train)

    claim_pred_test = np.maximum(0, claim_model.predict(X_test))
    churn_prob_test = churn_model.predict_proba(X_test)[:, 1]
    cross_prob_test = cross_model.predict_proba(X_test)[:, 1]

    metrics = {
        "claim_severity_model": {
            "model": "XGBoost Regressor" if HAS_XGBOOST else "HistGradientBoostingRegressor",
            "target": "Total Claim Amount",
            "mae": money(mean_absolute_error(claim_test, claim_pred_test)),
            "rmse": money(math.sqrt(mean_squared_error(claim_test, claim_pred_test))),
            "r2": pct(r2_score(claim_test, claim_pred_test)),
            "test_rows": int(len(claim_test)),
        },
        "churn_model": {
            "model": "XGBoost Classifier" if HAS_XGBOOST else "HistGradientBoostingClassifier",
            "target": "Documented churn proxy label",
            "roc_auc": pct(roc_auc_score(churn_test, churn_prob_test)),
            "accuracy": pct(accuracy_score(churn_test, churn_prob_test >= 0.5)),
            "precision": pct(precision_score(churn_test, churn_prob_test >= 0.5, zero_division=0)),
            "recall": pct(recall_score(churn_test, churn_prob_test >= 0.5, zero_division=0)),
            "test_rows": int(len(churn_test)),
        },
        "cross_sell_model": {
            "model": "XGBoost Classifier" if HAS_XGBOOST else "HistGradientBoostingClassifier",
            "target": "Documented cross-sell proxy label",
            "roc_auc": pct(roc_auc_score(cross_test, cross_prob_test)),
            "accuracy": pct(accuracy_score(cross_test, cross_prob_test >= 0.5)),
            "precision": pct(precision_score(cross_test, cross_prob_test >= 0.5, zero_division=0)),
            "recall": pct(recall_score(cross_test, cross_prob_test >= 0.5, zero_division=0)),
            "test_rows": int(len(cross_test)),
        },
    }

    df = df.copy()
    df["predicted_claim_cost"] = np.maximum(0, claim_model.predict(X))
    df["churn_probability"] = churn_model.predict_proba(X)[:, 1]
    df["renewal_probability"] = 1 - df["churn_probability"]
    df["cross_sell_probability"] = cross_model.predict_proba(X)[:, 1]
    df["expected_claims_cost"] = df["predicted_claim_cost"]
    df["expected_loss_ratio"] = df["expected_claims_cost"] / df["annual_premium"].replace(0, np.nan)
    df["expected_loss_ratio"] = df["expected_loss_ratio"].replace([np.inf, -np.inf], np.nan).fillna(0)
    df["expense_cost"] = df["commission_cost"] + df["cac"] + df["opex_cost"]
    df["combined_ratio"] = (df["expected_claims_cost"] + df["expense_cost"]) / df["annual_premium"].replace(0, np.nan)
    df["combined_ratio"] = df["combined_ratio"].replace([np.inf, -np.inf], np.nan).fillna(0)
    df["expected_profit"] = df["annual_premium"] - df["expected_claims_cost"] - df["expense_cost"]
    monthly_margin = ((df["annual_premium"] - df["expected_claims_cost"] - df["commission_cost"] - df["opex_cost"]) / 12).clip(lower=1)
    df["cac_payback_months"] = (df["cac"] / monthly_margin).clip(0, 60)

    MODEL_DIR.mkdir(exist_ok=True)
    joblib.dump(claim_model, MODEL_DIR / "claim_severity_pipeline.joblib")
    joblib.dump(churn_model, MODEL_DIR / "churn_pipeline.joblib")
    joblib.dump(cross_model, MODEL_DIR / "cross_sell_pipeline.joblib")

    drivers = {
        "claim_cost_drivers": explain_model(claim_model, X_test, "claim"),
        "churn_drivers": explain_model(churn_model, X_test, "churn"),
    }
    return df, metrics, drivers


def explain_model(model: Pipeline, X_sample: pd.DataFrame, label: str) -> list[dict[str, Any]]:
    sample = X_sample.sample(min(650, len(X_sample)), random_state=7)
    preprocessor = model.named_steps["preprocess"]
    estimator = model.named_steps["model"]
    transformed = preprocessor.transform(sample)
    feature_names = list(preprocessor.get_feature_names_out())

    values: np.ndarray
    if HAS_SHAP and HAS_XGBOOST:
        try:
            explainer = shap.TreeExplainer(estimator)
            shap_values = explainer.shap_values(transformed)
            if isinstance(shap_values, list):
                values = np.abs(shap_values[-1]).mean(axis=0)
            else:
                values = np.abs(shap_values).mean(axis=0)
        except Exception:
            values = getattr(estimator, "feature_importances_", np.zeros(len(feature_names)))
    else:
        values = getattr(estimator, "feature_importances_", np.zeros(len(feature_names)))

    grouped: dict[str, float] = {}
    for feature, importance in zip(feature_names, values):
        clean = feature.split("_", 1)[-1] if feature.startswith(("num_", "cat_")) else feature
        base = clean.split("_")[0] if clean.startswith(("region_", "product_", "channel_")) else clean
        grouped[base] = grouped.get(base, 0.0) + float(abs(importance))

    total = sum(grouped.values()) or 1.0
    top = sorted(grouped.items(), key=lambda item: item[1], reverse=True)[:12]
    return [
        {
            "feature": pretty_feature_name(feature),
            "importance": pct(score / total),
            "model": label,
        }
        for feature, score in top
    ]


def pretty_feature_name(value: str) -> str:
    mapping = {
        "monthly_premium_auto": "Monthly premium",
        "months_since_policy_inception": "Policy tenure",
        "months_since_last_claim": "Months since last claim",
        "number_of_open_complaints": "Open complaints",
        "policy_count": "Policy count",
        "renew_offer_type": "Renewal offer type",
        "tenure_years": "Tenure years",
        "customer_lifetime_value": "Customer lifetime value",
    }
    return mapping.get(value, value.replace("_", " ").title())


def aggregate(df: pd.DataFrame, by: str) -> list[dict[str, Any]]:
    grouped = (
        df.groupby(by, dropna=False)
        .agg(
            customers=("customer", "nunique"),
            premium_revenue=("annual_premium", "sum"),
            expected_claims_cost=("expected_claims_cost", "sum"),
            actual_claims_cost=("actual_claims_cost", "sum"),
            commission_cost=("commission_cost", "sum"),
            cac=("cac", "sum"),
            expense_cost=("expense_cost", "sum"),
            expected_profit=("expected_profit", "sum"),
            avg_churn_risk=("churn_probability", "mean"),
            avg_cross_sell_probability=("cross_sell_probability", "mean"),
            avg_clv=("customer_lifetime_value", "mean"),
            avg_cac_payback=("cac_payback_months", "mean"),
        )
        .reset_index()
    )
    grouped["loss_ratio"] = grouped["expected_claims_cost"] / grouped["premium_revenue"].replace(0, np.nan)
    grouped["combined_ratio"] = (grouped["expected_claims_cost"] + grouped["expense_cost"]) / grouped[
        "premium_revenue"
    ].replace(0, np.nan)
    grouped = grouped.replace([np.inf, -np.inf], 0).fillna(0)

    money_cols = [
        "premium_revenue",
        "expected_claims_cost",
        "actual_claims_cost",
        "commission_cost",
        "cac",
        "expense_cost",
        "expected_profit",
        "avg_clv",
        "avg_cac_payback",
    ]
    for column in money_cols:
        grouped[column] = grouped[column].map(money)
    for column in ["loss_ratio", "combined_ratio", "avg_churn_risk", "avg_cross_sell_probability"]:
        grouped[column] = grouped[column].map(pct)
    return clean_records(grouped.rename(columns={by: "name"}).to_dict(orient="records"))


def top_segments(df: pd.DataFrame, ascending: bool) -> list[dict[str, Any]]:
    grouped = (
        df.groupby(["region", "product", "channel"], dropna=False)
        .agg(
            customers=("customer", "nunique"),
            premium_revenue=("annual_premium", "sum"),
            expected_profit=("expected_profit", "sum"),
            expected_claims_cost=("expected_claims_cost", "sum"),
            expense_cost=("expense_cost", "sum"),
        )
        .reset_index()
    )
    grouped["loss_ratio"] = grouped["expected_claims_cost"] / grouped["premium_revenue"].replace(0, np.nan)
    grouped["combined_ratio"] = (grouped["expected_claims_cost"] + grouped["expense_cost"]) / grouped[
        "premium_revenue"
    ].replace(0, np.nan)
    grouped["segment"] = grouped["region"] + " / " + grouped["product"] + " / " + grouped["channel"]
    grouped = grouped.sort_values("expected_profit", ascending=ascending).head(8)
    for column in ["premium_revenue", "expected_profit", "expected_claims_cost", "expense_cost"]:
        grouped[column] = grouped[column].map(money)
    for column in ["loss_ratio", "combined_ratio"]:
        grouped[column] = grouped[column].map(pct)
    return clean_records(grouped.to_dict(orient="records"))


def make_recommendations(df: pd.DataFrame) -> list[dict[str, Any]]:
    recs = df.copy()
    recs["next_best_product"] = np.select(
        [
            recs["product"].eq("Basic"),
            recs["product"].eq("Extended"),
            recs["policy_type"].eq("Personal Auto") & recs["vehicle_class"].isin(["SUV", "Luxury SUV"]),
        ],
        ["Extended Auto", "Premium Auto", "Umbrella + Roadside"],
        default="Multi-policy bundle",
    )
    recs["retention_value"] = (recs["customer_lifetime_value"] * recs["churn_probability"] * 0.22).clip(lower=0)
    recs["expected_commission"] = (
        recs["annual_premium"] * recs["commission_rate"] * recs["cross_sell_probability"]
    ).clip(lower=0)
    recs["action_type"] = np.select(
        [
            (recs["churn_probability"] >= 0.58) & (recs["expected_profit"] > 0),
            recs["cross_sell_probability"] >= 0.58,
            recs["combined_ratio"] >= 1,
        ],
        ["Retention save", "Cross-sell", "Reprice / claims review"],
        default="Nurture",
    )
    recs["priority_score"] = (
        recs["retention_value"] * 0.42
        + recs["expected_commission"] * 0.35
        + recs["expected_profit"].clip(lower=0) * recs["cross_sell_probability"] * 0.04
        - recs["expected_profit"].clip(upper=0).abs() * 0.04
    )
    recs["why"] = recs.apply(
        lambda row: (
            f"{row['action_type']}: churn {row['churn_probability']:.0%}, "
            f"cross-sell {row['cross_sell_probability']:.0%}, "
            f"profit ${row['expected_profit']:,.0f}"
        ),
        axis=1,
    )
    columns = [
        "customer",
        "region",
        "channel",
        "product",
        "policy_type",
        "sales_rep",
        "action_type",
        "next_best_product",
        "expected_profit",
        "churn_probability",
        "renewal_probability",
        "cross_sell_probability",
        "retention_value",
        "expected_commission",
        "cac_payback_months",
        "priority_score",
        "why",
    ]
    out = recs.sort_values("priority_score", ascending=False).head(50)[columns].copy()
    for column in ["expected_profit", "retention_value", "expected_commission", "cac_payback_months", "priority_score"]:
        out[column] = out[column].map(money)
    for column in ["churn_probability", "renewal_probability", "cross_sell_probability"]:
        out[column] = out[column].map(pct)
    return clean_records(out.to_dict(orient="records"))


def make_waterfall(df: pd.DataFrame) -> list[dict[str, Any]]:
    revenue = df["annual_premium"].sum()
    claims = df["expected_claims_cost"].sum()
    commission = df["commission_cost"].sum()
    cac = df["cac"].sum()
    opex = df["opex_cost"].sum()
    profit = revenue - claims - commission - cac - opex
    return [
        {"name": "Premium revenue", "amount": money(revenue), "type": "positive"},
        {"name": "Expected claims", "amount": money(-claims), "type": "negative"},
        {"name": "Commission", "amount": money(-commission), "type": "negative"},
        {"name": "CAC", "amount": money(-cac), "type": "negative"},
        {"name": "Operating load", "amount": money(-opex), "type": "negative"},
        {"name": "Net profit", "amount": money(profit), "type": "total"},
    ]


def make_matrix(df: pd.DataFrame) -> list[dict[str, Any]]:
    matrix = (
        df.groupby(["region", "channel"])
        .agg(
            premium_revenue=("annual_premium", "sum"),
            expected_claims_cost=("expected_claims_cost", "sum"),
            expense_cost=("expense_cost", "sum"),
        )
        .reset_index()
    )
    matrix["combined_ratio"] = (matrix["expected_claims_cost"] + matrix["expense_cost"]) / matrix[
        "premium_revenue"
    ].replace(0, np.nan)
    matrix = matrix.replace([np.inf, -np.inf], 0).fillna(0)
    matrix["combined_ratio"] = matrix["combined_ratio"].map(pct)
    return clean_records(matrix[["region", "channel", "combined_ratio"]].to_dict(orient="records"))


def make_monthly_trend(df: pd.DataFrame) -> list[dict[str, Any]]:
    trend = (
        df.groupby("effective_month")
        .agg(
            premium_revenue=("annual_premium", "sum"),
            expected_claims_cost=("expected_claims_cost", "sum"),
            expected_profit=("expected_profit", "sum"),
            churn_probability=("churn_probability", "mean"),
        )
        .reset_index()
        .sort_values("effective_month")
    )
    for column in ["premium_revenue", "expected_claims_cost", "expected_profit"]:
        trend[column] = trend[column].map(money)
    trend["churn_probability"] = trend["churn_probability"].map(pct)
    return clean_records(trend.to_dict(orient="records"))


def make_funnel(df: pd.DataFrame) -> list[dict[str, Any]]:
    policies = int(df["customer"].nunique())
    renewals = int(round(df["renewal_probability"].sum()))
    quotes = int(round(policies / 0.74))
    leads = int(round(quotes / 0.68))
    return [
        {"stage": "Leads", "count": leads},
        {"stage": "Quotes", "count": quotes},
        {"stage": "Policies", "count": policies},
        {"stage": "Renewals", "count": renewals},
    ]


def make_payload(
    df: pd.DataFrame,
    metrics: dict[str, Any],
    drivers: dict[str, list[dict[str, Any]]],
    raw_df: pd.DataFrame,
) -> dict[str, Any]:
    total_revenue = df["annual_premium"].sum()
    total_expected_claims = df["expected_claims_cost"].sum()
    total_expense = df["expense_cost"].sum()
    total_profit = df["expected_profit"].sum()
    kpis = {
        "customers": int(df["customer"].nunique()),
        "premium_revenue": money(total_revenue),
        "expected_claims_cost": money(total_expected_claims),
        "actual_claims_cost": money(df["actual_claims_cost"].sum()),
        "loss_ratio": pct(total_expected_claims / total_revenue),
        "combined_ratio": pct((total_expected_claims + total_expense) / total_revenue),
        "expected_profit": money(total_profit),
        "avg_churn_risk": pct(df["churn_probability"].mean()),
        "avg_cross_sell_probability": pct(df["cross_sell_probability"].mean()),
        "avg_clv": money(df["customer_lifetime_value"].mean()),
        "avg_cac_payback_months": money(df["cac_payback_months"].mean()),
    }

    scatter = df.sample(min(900, len(df)), random_state=9)[
        ["customer", "region", "product", "channel", "churn_probability", "expected_profit", "cross_sell_probability"]
    ].copy()
    for column in ["churn_probability", "cross_sell_probability"]:
        scatter[column] = scatter[column].map(pct)
    scatter["expected_profit"] = scatter["expected_profit"].map(money)

    data_quality = {
        "raw_rows": int(len(raw_df)),
        "processed_rows": int(len(df)),
        "columns": int(raw_df.shape[1]),
        "duplicate_customers": int(raw_df["customer"].duplicated().sum()) if "customer" in raw_df else 0,
        "missing_cells": int(raw_df.isna().sum().sum()),
        "missing_by_column": clean_records(
            raw_df.isna()
            .mean()
            .sort_values(ascending=False)
            .head(10)
            .reset_index()
            .rename(columns={"index": "column", 0: "missing_pct"})
            .to_dict(orient="records")
        ),
    }

    fairness = {
        "gender": aggregate_fairness(df, "gender"),
        "employment_status": aggregate_fairness(df, "employment_status"),
    }

    analyst = make_analyst_summary(kpis, df)
    customer_columns = [
        "customer",
        "region",
        "product",
        "channel",
        "age_group",
        "tenure_band",
        "policy_type",
        "customer_segment",
        "sales_rep",
        "annual_premium",
        "expected_claims_cost",
        "actual_claims_cost",
        "commission_cost",
        "cac",
        "opex_cost",
        "expense_cost",
        "expected_profit",
        "expected_loss_ratio",
        "combined_ratio",
        "churn_probability",
        "renewal_probability",
        "cross_sell_probability",
        "customer_lifetime_value",
        "cac_payback_months",
    ]
    customers = df[customer_columns].copy()
    for column in [
        "annual_premium",
        "expected_claims_cost",
        "actual_claims_cost",
        "commission_cost",
        "cac",
        "opex_cost",
        "expense_cost",
        "expected_profit",
        "customer_lifetime_value",
        "cac_payback_months",
    ]:
        customers[column] = customers[column].map(money)
    for column in ["expected_loss_ratio", "combined_ratio", "churn_probability", "renewal_probability", "cross_sell_probability"]:
        customers[column] = customers[column].map(pct)

    return {
        "metadata": {
            "project_name": "AI Insurance Profitability Command Centre",
            "dataset_slug": DATASET_SLUG,
            "dataset_url": DATASET_URL,
            "source_file": SOURCE_FILE,
            "generated_at": pd.Timestamp.utcnow().isoformat(),
            "modeling_note": "Churn, cross-sell, age group, CAC, commission, and sales rep are documented portfolio proxies derived from the Kaggle fields.",
        },
        "kpis": kpis,
        "charts": {
            "profit_by_region": aggregate(df, "region"),
            "profit_by_channel": aggregate(df, "channel"),
            "profit_by_product": aggregate(df, "product"),
            "profit_by_sales_rep": aggregate(df, "sales_rep"),
            "loss_ratio_by_product": aggregate(df, "product"),
            "combined_ratio_heatmap": make_matrix(df),
            "waterfall": make_waterfall(df),
            "monthly_trend": make_monthly_trend(df),
            "funnel": make_funnel(df),
            "scatter": clean_records(scatter.to_dict(orient="records")),
            **drivers,
        },
        "segments": {
            "region": aggregate(df, "region"),
            "product": aggregate(df, "product"),
            "channel": aggregate(df, "channel"),
            "age_group": aggregate(df, "age_group"),
            "tenure_band": aggregate(df, "tenure_band"),
            "policy_type": aggregate(df, "policy_type"),
            "customer_segment": aggregate(df, "customer_segment"),
        },
        "top_profitable_segments": top_segments(df, ascending=False),
        "top_unprofitable_segments": top_segments(df, ascending=True),
        "recommendations": make_recommendations(df),
        "customers": clean_records(customers.to_dict(orient="records")),
        "model_metrics": metrics,
        "data_quality": data_quality,
        "fairness": fairness,
        "analyst_summary": analyst,
        "assumptions": [
            "Annual revenue is Monthly Premium Auto x 12 x Number of Policies.",
            "Expected claims cost comes from the trained severity model; actual claim amount is retained for validation.",
            "Combined ratio includes expected claims, commission, acquisition cost, and an 8% operating load divided by premium.",
            "CAC and commission are deterministic channel assumptions because the Kaggle file does not include acquisition spend.",
            "Churn and cross-sell labels are documented proxy targets derived from renewal offer, response, complaints, tenure, value, and risk fields.",
            "Age group and sales rep are synthetic demo dimensions created with deterministic hashes; they are not source dataset attributes.",
        ],
    }


def aggregate_fairness(df: pd.DataFrame, by: str) -> list[dict[str, Any]]:
    out = (
        df.groupby(by)
        .agg(
            customers=("customer", "nunique"),
            avg_churn_risk=("churn_probability", "mean"),
            avg_expected_profit=("expected_profit", "mean"),
            avg_loss_ratio=("expected_loss_ratio", "mean"),
            avg_cross_sell_probability=("cross_sell_probability", "mean"),
        )
        .reset_index()
        .rename(columns={by: "group"})
    )
    for column in ["avg_churn_risk", "avg_loss_ratio", "avg_cross_sell_probability"]:
        out[column] = out[column].map(pct)
    out["avg_expected_profit"] = out["avg_expected_profit"].map(money)
    return clean_records(out.to_dict(orient="records"))


def make_analyst_summary(kpis: dict[str, Any], df: pd.DataFrame) -> dict[str, Any]:
    region = max(aggregate(df, "region"), key=lambda item: item["expected_profit"])
    product_loss = max(aggregate(df, "product"), key=lambda item: item["loss_ratio"])
    channel = max(aggregate(df, "channel"), key=lambda item: item["avg_cross_sell_probability"])
    return {
        "headline": (
            f"Expected profit is ${kpis['expected_profit']:,.0f} at a {kpis['loss_ratio']:.1%} loss ratio "
            f"and {kpis['combined_ratio']:.1%} combined ratio."
        ),
        "bullets": [
            f"{region['name']} is the strongest profit region with ${region['expected_profit']:,.0f} expected profit.",
            f"{product_loss['name']} has the highest expected loss ratio at {product_loss['loss_ratio']:.1%}.",
            f"{channel['name']} has the strongest cross-sell signal at {channel['avg_cross_sell_probability']:.1%}.",
            "Prioritize retention saves where churn risk is high but expected profit remains positive.",
            "Use scenario simulation to test claim inflation and CAC pressure before scaling a channel.",
        ],
    }


def write_outputs(df: pd.DataFrame, payload: dict[str, Any]) -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    parquet_path = PROCESSED_DIR / "customer_profitability.parquet"
    db_path = PROCESSED_DIR / "insurance_profitability.duckdb"
    payload_path = PUBLIC_DATA_DIR / "dashboard_data.json"
    metrics_path = PUBLIC_DATA_DIR / "model_metrics.json"

    df.to_parquet(parquet_path, index=False)
    con = duckdb.connect(str(db_path))
    con.execute("CREATE OR REPLACE TABLE customer_profitability AS SELECT * FROM df")
    con.close()

    payload_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    metrics_path.write_text(json.dumps(payload["model_metrics"], indent=2), encoding="utf-8")


def main() -> None:
    raw_df = load_raw_data()
    enriched = enrich_business_fields(raw_df)
    modeled, metrics, drivers = fit_models(enriched)
    payload = make_payload(modeled, metrics, drivers, raw_df)
    write_outputs(modeled, payload)
    print(
        json.dumps(
            {
                "status": "ok",
                "rows": len(modeled),
                "premium_revenue": payload["kpis"]["premium_revenue"],
                "expected_profit": payload["kpis"]["expected_profit"],
                "dashboard_data": str(PUBLIC_DATA_DIR / "dashboard_data.json"),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
