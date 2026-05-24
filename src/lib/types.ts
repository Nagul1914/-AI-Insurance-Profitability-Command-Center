export type CustomerRecord = {
  customer: string;
  region: string;
  product: string;
  channel: string;
  age_group: string;
  tenure_band: string;
  policy_type: string;
  customer_segment: string;
  sales_rep: string;
  annual_premium: number;
  expected_claims_cost: number;
  actual_claims_cost: number;
  commission_cost: number;
  cac: number;
  opex_cost: number;
  expense_cost: number;
  expected_profit: number;
  expected_loss_ratio: number;
  combined_ratio: number;
  churn_probability: number;
  renewal_probability: number;
  cross_sell_probability: number;
  customer_lifetime_value: number;
  cac_payback_months: number;
};

export type AggregateRecord = {
  name: string;
  customers: number;
  premium_revenue: number;
  expected_claims_cost: number;
  actual_claims_cost: number;
  commission_cost: number;
  cac: number;
  expense_cost: number;
  expected_profit: number;
  avg_churn_risk: number;
  avg_cross_sell_probability: number;
  avg_clv: number;
  avg_cac_payback: number;
  loss_ratio: number;
  combined_ratio: number;
};

export type Recommendation = {
  customer: string;
  region: string;
  channel: string;
  product: string;
  policy_type: string;
  sales_rep: string;
  action_type: string;
  next_best_product: string;
  expected_profit: number;
  churn_probability: number;
  renewal_probability: number;
  cross_sell_probability: number;
  retention_value: number;
  expected_commission: number;
  cac_payback_months: number;
  priority_score: number;
  why: string;
};

export type DriverRecord = {
  feature: string;
  importance: number;
  model: string;
};

export type WaterfallRecord = {
  name: string;
  amount: number;
  type: "positive" | "negative" | "total";
};

export type FunnelRecord = {
  stage: string;
  count: number;
};

export type ModelMetrics = Record<
  string,
  {
    model: string;
    target: string;
    test_rows: number;
    mae?: number;
    rmse?: number;
    r2?: number;
    roc_auc?: number;
    accuracy?: number;
    precision?: number;
    recall?: number;
  }
>;

export type DashboardData = {
  metadata: {
    project_name: string;
    dataset_slug: string;
    dataset_url: string;
    source_file: string;
    generated_at: string;
    modeling_note: string;
  };
  kpis: {
    customers: number;
    premium_revenue: number;
    expected_claims_cost: number;
    actual_claims_cost: number;
    loss_ratio: number;
    combined_ratio: number;
    expected_profit: number;
    avg_churn_risk: number;
    avg_cross_sell_probability: number;
    avg_clv: number;
    avg_cac_payback_months: number;
  };
  charts: {
    profit_by_region: AggregateRecord[];
    profit_by_channel: AggregateRecord[];
    profit_by_product: AggregateRecord[];
    profit_by_sales_rep: AggregateRecord[];
    loss_ratio_by_product: AggregateRecord[];
    combined_ratio_heatmap: Array<{ region: string; channel: string; combined_ratio: number }>;
    waterfall: WaterfallRecord[];
    monthly_trend: Array<{
      effective_month: string;
      premium_revenue: number;
      expected_claims_cost: number;
      expected_profit: number;
      churn_probability: number;
    }>;
    funnel: FunnelRecord[];
    scatter: Array<{
      customer: string;
      region: string;
      product: string;
      channel: string;
      churn_probability: number;
      expected_profit: number;
      cross_sell_probability: number;
    }>;
    claim_cost_drivers: DriverRecord[];
    churn_drivers: DriverRecord[];
  };
  segments: Record<string, AggregateRecord[]>;
  top_profitable_segments: Array<Record<string, string | number>>;
  top_unprofitable_segments: Array<Record<string, string | number>>;
  recommendations: Recommendation[];
  customers: CustomerRecord[];
  model_metrics: ModelMetrics;
  data_quality: {
    raw_rows: number;
    processed_rows: number;
    columns: number;
    duplicate_customers: number;
    missing_cells: number;
    missing_by_column: Array<Record<string, string | number | null>>;
  };
  fairness: Record<string, Array<Record<string, string | number>>>;
  analyst_summary: {
    headline: string;
    bullets: string[];
  };
  assumptions: string[];
};

export type DashboardFilters = {
  region: string;
  product: string;
  channel: string;
};

export type ScenarioState = {
  premiumLift: number;
  claimInflation: number;
  commissionShift: number;
  cacShift: number;
  retentionLift: number;
};
