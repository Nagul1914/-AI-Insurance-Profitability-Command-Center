import type { AggregateRecord, CustomerRecord, DashboardFilters, ScenarioState } from "@/lib/types";

const ALL = "All";

export function uniqueValues(records: CustomerRecord[], key: keyof CustomerRecord) {
  return [ALL, ...Array.from(new Set(records.map((record) => String(record[key])))).sort()];
}

export function applyFilters(records: CustomerRecord[], filters: DashboardFilters) {
  return records.filter((record) => {
    return (
      (filters.region === ALL || record.region === filters.region) &&
      (filters.product === ALL || record.product === filters.product) &&
      (filters.channel === ALL || record.channel === filters.channel)
    );
  });
}

export function scenarioRecord(record: CustomerRecord, scenario: ScenarioState) {
  const premium = record.annual_premium * (1 + scenario.premiumLift / 100);
  const claims = record.expected_claims_cost * (1 + scenario.claimInflation / 100);
  const commission = record.commission_cost * (1 + scenario.commissionShift / 100);
  const cac = record.cac * (1 + scenario.cacShift / 100);
  const opex = record.opex_cost * (1 + scenario.premiumLift / 100);
  const expense = commission + cac + opex;
  const retainedProfit = record.expected_profit * (scenario.retentionLift / 100) * record.churn_probability;
  const expectedProfit = premium - claims - expense + retainedProfit;
  const lossRatio = premium > 0 ? claims / premium : 0;
  const combinedRatio = premium > 0 ? (claims + expense) / premium : 0;
  const monthlyMargin = Math.max((premium - claims - commission - opex) / 12, 1);

  return {
    premium,
    claims,
    commission,
    cac,
    opex,
    expense,
    expectedProfit,
    lossRatio,
    combinedRatio,
    cacPayback: Math.min(cac / monthlyMargin, 60),
    churnProbability: Math.max(record.churn_probability * (1 - scenario.retentionLift / 140), 0.01),
    crossSellProbability: record.cross_sell_probability,
    clv: record.customer_lifetime_value,
  };
}

export function computeKpis(records: CustomerRecord[], scenario: ScenarioState) {
  const rows = records.map((record) => scenarioRecord(record, scenario));
  const premium = sum(rows, "premium");
  const claims = sum(rows, "claims");
  const expense = sum(rows, "expense");
  const profit = sum(rows, "expectedProfit");
  const cacPayback = average(rows.map((row) => row.cacPayback));

  return {
    customers: records.length,
    premium_revenue: premium,
    expected_claims_cost: claims,
    expected_profit: profit,
    loss_ratio: premium > 0 ? claims / premium : 0,
    combined_ratio: premium > 0 ? (claims + expense) / premium : 0,
    avg_churn_risk: average(rows.map((row) => row.churnProbability)),
    avg_cross_sell_probability: average(rows.map((row) => row.crossSellProbability)),
    avg_clv: average(rows.map((row) => row.clv)),
    avg_cac_payback_months: cacPayback,
  };
}

export function aggregateBy(
  records: CustomerRecord[],
  key: keyof CustomerRecord,
  scenario: ScenarioState,
): AggregateRecord[] {
  const grouped = new Map<string, CustomerRecord[]>();
  records.forEach((record) => {
    const group = String(record[key]);
    grouped.set(group, [...(grouped.get(group) ?? []), record]);
  });

  return Array.from(grouped.entries())
    .map(([name, groupRecords]) => {
      const rows = groupRecords.map((record) => scenarioRecord(record, scenario));
      const premium = sum(rows, "premium");
      const claims = sum(rows, "claims");
      const expense = sum(rows, "expense");
      const profit = sum(rows, "expectedProfit");
      const commission = sum(rows, "commission");
      const cac = sum(rows, "cac");
      return {
        name,
        customers: groupRecords.length,
        premium_revenue: premium,
        expected_claims_cost: claims,
        actual_claims_cost: groupRecords.reduce((total, record) => total + record.actual_claims_cost, 0),
        commission_cost: commission,
        cac,
        expense_cost: expense,
        expected_profit: profit,
        avg_churn_risk: average(rows.map((row) => row.churnProbability)),
        avg_cross_sell_probability: average(rows.map((row) => row.crossSellProbability)),
        avg_clv: average(rows.map((row) => row.clv)),
        avg_cac_payback: average(rows.map((row) => row.cacPayback)),
        loss_ratio: premium > 0 ? claims / premium : 0,
        combined_ratio: premium > 0 ? (claims + expense) / premium : 0,
      };
    })
    .sort((a, b) => b.expected_profit - a.expected_profit);
}

export function makeWaterfall(records: CustomerRecord[], scenario: ScenarioState) {
  const rows = records.map((record) => scenarioRecord(record, scenario));
  const premium = sum(rows, "premium");
  const claims = sum(rows, "claims");
  const commission = sum(rows, "commission");
  const cac = sum(rows, "cac");
  const opex = sum(rows, "opex");
  return [
    { name: "Premium revenue", amount: premium, type: "positive" as const },
    { name: "Expected claims", amount: -claims, type: "negative" as const },
    { name: "Commission", amount: -commission, type: "negative" as const },
    { name: "CAC", amount: -cac, type: "negative" as const },
    { name: "Operating load", amount: -opex, type: "negative" as const },
    { name: "Net profit", amount: premium - claims - commission - cac - opex, type: "total" as const },
  ];
}

export function heatmap(records: CustomerRecord[], scenario: ScenarioState) {
  const grouped = new Map<string, CustomerRecord[]>();
  records.forEach((record) => {
    const key = `${record.region}::${record.channel}`;
    grouped.set(key, [...(grouped.get(key) ?? []), record]);
  });
  return Array.from(grouped.entries()).map(([key, group]) => {
    const [region, channel] = key.split("::");
    const kpi = computeKpis(group, scenario);
    return { region, channel, combined_ratio: kpi.combined_ratio };
  });
}

export function scenarioRecommendations(records: CustomerRecord[], scenario: ScenarioState) {
  return [...records]
    .map((record) => {
      const projected = scenarioRecord(record, scenario);
      return {
        customer: record.customer,
        region: record.region,
        channel: record.channel,
        product: record.product,
        policy_type: record.policy_type,
        sales_rep: record.sales_rep,
        action_type:
          projected.churnProbability > 0.55 && projected.expectedProfit > 0
            ? "Retention save"
            : record.cross_sell_probability > 0.58
              ? "Cross-sell"
              : projected.combinedRatio > 1
                ? "Reprice / claims review"
                : "Nurture",
        next_best_product:
          record.product === "Basic"
            ? "Extended Auto"
            : record.product === "Extended"
              ? "Premium Auto"
              : "Multi-policy bundle",
        expected_profit: projected.expectedProfit,
        churn_probability: projected.churnProbability,
        renewal_probability: 1 - projected.churnProbability,
        cross_sell_probability: record.cross_sell_probability,
        retention_value: record.customer_lifetime_value * projected.churnProbability * 0.22,
        expected_commission: projected.commission * record.cross_sell_probability,
        cac_payback_months: projected.cacPayback,
        priority_score:
          record.customer_lifetime_value * projected.churnProbability * 0.12 +
          projected.commission * record.cross_sell_probability * 0.4 +
          Math.max(projected.expectedProfit, 0) * 0.03,
        why: "",
      };
    })
    .sort((a, b) => b.priority_score - a.priority_score)
    .slice(0, 20)
    .map((record) => ({
      ...record,
      why: `${record.action_type}: churn ${(record.churn_probability * 100).toFixed(0)}%, cross-sell ${(
        record.cross_sell_probability * 100
      ).toFixed(0)}%, projected profit $${record.expected_profit.toFixed(0)}`,
    }));
}

export function makeAnalystBullets(records: CustomerRecord[], scenario: ScenarioState) {
  const kpis = computeKpis(records, scenario);
  const regions = aggregateBy(records, "region", scenario);
  const products = aggregateBy(records, "product", scenario).sort((a, b) => b.loss_ratio - a.loss_ratio);
  const channels = aggregateBy(records, "channel", scenario).sort(
    (a, b) => b.avg_cross_sell_probability - a.avg_cross_sell_probability,
  );
  return {
    headline: `Projected profit is ${Math.round(kpis.expected_profit).toLocaleString()} dollars at ${(
      kpis.loss_ratio * 100
    ).toFixed(1)}% loss ratio and ${(kpis.combined_ratio * 100).toFixed(1)}% combined ratio.`,
    bullets: [
      `${regions[0]?.name ?? "The top region"} leads profit after claims, CAC, and commission.`,
      `${products[0]?.name ?? "The riskiest product"} carries the highest modeled loss ratio.`,
      `${channels[0]?.name ?? "The best channel"} has the strongest cross-sell probability.`,
      `Retention lift of ${scenario.retentionLift}% changes churn-adjusted profit inside the simulator.`,
      "Next action: save profitable high-churn customers first, then cross-sell low-loss multi-policy prospects.",
    ],
  };
}

function sum<T extends Record<string, number>>(rows: T[], key: keyof T) {
  return rows.reduce((total, row) => total + Number(row[key]), 0);
}

function average(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}
