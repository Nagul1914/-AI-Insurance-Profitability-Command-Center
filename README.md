# AI Insurance Profitability Command Centre

Live executive dashboard for insurance profitability, claims, churn, cross-sell, CLV, CAC payback, and governance analytics.

![Dashboard screenshot](public/screenshots/dashboard.png)

## Live Links

- GitHub repo: https://github.com/Nagul1914/-AI-Insurance-Profitability-Command-Center
- Deployment: https://ai-insurance-profitability-command.vercel.app

## Business Question

Which insurance customers, products, regions, sales channels, and sales reps create profitable growth after claims, CAC, commission, churn, and renewal risk?

## What It Includes

- Executive Overview: revenue, expected claims, profit, loss ratio, combined ratio, churn risk, CLV, CAC payback, profitable and unprofitable segments
- Segment Explorer: region, product, channel, age group, tenure, policy type, customer segment, and sales rep views
- Claims & Loss Model: predicted claim severity, loss ratio by product, SHAP claim cost drivers, model metrics
- Sales & Cross-Sell Engine: customer action table, expected commission, next-best product, lead-to-renewal funnel
- Churn & Retention Center: churn risk vs expected profit, churn drivers, high-risk customers
- Scenario Simulator: premium, claim inflation, CAC, commission, and retention levers
- AI Analyst: natural-language business summary with deterministic local fallback
- Governance: model metrics, data quality, assumptions, and fairness checks

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS, shadcn-style UI primitives
- Charts: Recharts
- Backend: FastAPI
- Data: Kaggle API, Pandas, DuckDB, Parquet
- ML: scikit-learn, XGBoost, SHAP
- Deployment: Vercel for the live dashboard

## Dataset

Kaggle dataset: `thebumpkin/auto-insurance-claims-updated-to-2024`

Dataset URL: https://www.kaggle.com/datasets/thebumpkin/auto-insurance-claims-updated-to-2024

The Kaggle API reported the dataset license as MIT during download. See [docs/DATASET.md](docs/DATASET.md) for details.

## Key Assumptions

The source dataset contains premium, claim, channel, policy, geography, CLV, complaints, renewal offer, and response fields. It does not contain true churn, cross-sell outcome, age, sales rep, CAC, or commission fields, so the project creates documented proxy assumptions for those fields.

See [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) for the full governance notes.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
    A["Kaggle API"] --> B["Python pipeline"]
    B --> C["DuckDB + Parquet"]
    B --> D["ML models + SHAP"]
    B --> E["dashboard_data.json"]
    E --> F["Next.js dashboard"]
    E --> G["FastAPI service"]
    F --> H["Vercel"]
```

## Local Setup

### 1. Install frontend dependencies

```bash
npm install
```

### 2. Create and activate Python environment

Windows PowerShell:

```powershell
py -3.9 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

macOS/Linux:

```bash
python3.9 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

### 3. Configure Kaggle locally

Use either environment variables or the standard Kaggle file:

```text
~/.kaggle/kaggle.json
```

Do not commit Kaggle credentials. `.env*`, `.kaggle/`, and virtual environments are ignored.

### 4. Download the dataset

```bash
kaggle datasets download -d thebumpkin/auto-insurance-claims-updated-to-2024 -p data/raw --unzip
```

### 5. Run the data pipeline

```bash
python pipeline/build_project_data.py
```

This creates the deployable `public/data/dashboard_data.json` payload and local DuckDB/Parquet/model artifacts.

### 6. Run the dashboard

```bash
npm run dev
```

Open http://localhost:3000.

### 7. Run the FastAPI backend

```bash
uvicorn backend.app.main:app --reload --port 8000
```

API endpoints:

- `GET /health`
- `GET /dashboard`
- `GET /recommendations`
- `GET /models`
- `POST /analyst`

## Verification

```bash
npm run lint
npm run typecheck
npm run build
python -m pytest -q
```

Current local verification:

- ESLint: passing
- TypeScript: passing
- Next.js production build: passing with Webpack
- npm production audit: 0 vulnerabilities
- Pytest contract tests: passing
- FastAPI smoke test: passing
- Browser verification: local app loads, charts render, filters and pages work, no console errors

## Notes on Sources

Industry framing references:

- Deloitte insurance industry outlook: https://www.deloitte.com/us/en/insights/industry/financial-services/financial-services-industry-outlooks/insurance-industry-outlook.html
- McKinsey finance teams and AI: https://www.mckinsey.com/capabilities/strategy-and-corporate-finance/our-insights/how-finance-teams-are-putting-ai-to-work-today

These sources inform the business framing only; the dashboard data comes from Kaggle and documented project assumptions.
