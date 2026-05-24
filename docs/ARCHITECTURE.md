# Architecture

```mermaid
flowchart LR
    A["Kaggle API"] --> B["Raw CSV"]
    B --> C["Python pipeline"]
    C --> D["DuckDB analytical store"]
    C --> E["Parquet customer mart"]
    C --> F["XGBoost / scikit-learn models"]
    F --> G["SHAP driver summaries"]
    C --> H["dashboard_data.json"]
    H --> I["Next.js dashboard"]
    H --> J["FastAPI backend"]
    I --> K["Vercel deployment"]
```

## Components

- `pipeline/build_project_data.py`: ingestion, cleaning, feature engineering, model training, metrics, recommendations, and JSON export.
- `backend/app/main.py`: FastAPI endpoints for dashboard payloads, recommendations, model metrics, and analyst summaries.
- `src/app`: Next.js App Router application with API routes.
- `src/components/dashboard`: interactive dashboard UI.
- `src/lib/analytics.ts`: browser-side filtering, aggregation, and scenario simulation.
- `public/data/dashboard_data.json`: deployment-safe analytical payload.

## Deployment Shape

The live Vercel app is self-contained and reads the generated dashboard JSON from `public/data`. This keeps the deployed dashboard fast and avoids exposing Kaggle credentials. The FastAPI backend is included for local/API demonstration and can be deployed separately to Render, Railway, or Fly.io when those credentials are available.
