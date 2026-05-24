# Modeling and Business Assumptions

This project is a portfolio command center built from a public Kaggle dataset. Several profitability fields are directly available, while others require transparent proxy assumptions.

## Directly Sourced Fields

- Customer identifier
- State and location
- Coverage, policy type, policy, and vehicle attributes
- Sales channel
- Monthly premium
- Total claim amount
- Customer lifetime value
- Number of policies
- Renewal offer type
- Campaign response
- Open complaints

## Derived Business Metrics

- Annual premium revenue = `Monthly Premium Auto x 12 x Number of Policies`
- Expected claims cost = trained claim severity model prediction
- Actual claims cost = source `Total Claim Amount`
- Loss ratio = expected claims cost / annual premium revenue
- Commission cost = annual premium revenue x channel commission rate
- CAC = channel-level acquisition cost assumption
- Operating load = 8% of annual premium revenue
- Combined ratio = expected claims + commission + CAC + operating load, divided by annual premium revenue
- Expected profit = annual premium revenue - expected claims - commission - CAC - operating load
- CAC payback = CAC divided by modeled monthly margin

## Proxy Targets

The source dataset does not include true churn outcomes, cross-sell outcomes, sales reps, age, CAC, or commission. For a complete business dashboard:

- Churn proxy uses campaign response, renewal offer type, complaints, claim pressure, employment status, marital status, tenure, and CLV rank.
- Cross-sell proxy uses policy count, CLV rank, income, response, product tier, complaints, and loss ratio.
- Age group is a deterministic non-PII proxy based on tenure, education, marital status, and a stable customer hash.
- Sales rep is a deterministic assignment by sales channel and customer hash.
- CAC and commission are deterministic channel assumptions.

These proxies are clearly labeled in the Governance page and should be replaced with true enterprise CRM, policy admin, claims, and finance fields in production.

## Model Governance Notes

- XGBoost is used when available; scikit-learn histogram gradient boosting is the fallback.
- SHAP is used for driver summaries when available; feature importance is the fallback.
- The churn and cross-sell metrics are strong because their targets are documented proxy labels, not independently observed outcomes.
- Fairness checks compare average churn risk, expected profit, loss ratio, and cross-sell probability by gender and employment status.
