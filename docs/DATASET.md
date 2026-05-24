# Dataset Documentation

## Source

- Kaggle dataset: `thebumpkin/auto-insurance-claims-updated-to-2024`
- URL: https://www.kaggle.com/datasets/thebumpkin/auto-insurance-claims-updated-to-2024
- License reported by Kaggle API: MIT
- Local raw file: `data/raw/AutoInsuranceClaims2024.csv`

## Why This Dataset

The dataset includes insurance customer, premium, claim, channel, policy, and geography fields that map closely to the project goal:

- Premium revenue: `Monthly Premium Auto`, `Number of Policies`
- Claims cost: `Total Claim Amount`
- Customer value: `Customer Lifetime Value`
- Sales and distribution: `Sales Channel`
- Product and policy: `Coverage`, `Policy Type`, `Policy`
- Geography: `State`, `Location`
- Renewal and marketing signal: `Renew Offer Type`, `Response`
- Customer profile: education, employment, gender, income, marital status, vehicle class, vehicle size

## Pipeline Outputs

The pipeline in `pipeline/build_project_data.py` creates:

- `public/data/dashboard_data.json`: deployed dashboard payload
- `public/data/model_metrics.json`: model metrics subset
- `data/processed/customer_profitability.parquet`: reusable customer-level data mart
- `data/processed/insurance_profitability.duckdb`: DuckDB analytical store
- `models/*.joblib`: trained local model pipelines

Generated local artifacts under `data/` and `models/` are ignored by Git. The deployable dashboard payload under `public/data/` is committed so the live app works without exposing Kaggle credentials.

## Data Quality Snapshot

The downloaded file contains 9,134 rows and 34 columns. The current processing run found no missing cells in the source file and keeps a data quality summary in the Governance page.
