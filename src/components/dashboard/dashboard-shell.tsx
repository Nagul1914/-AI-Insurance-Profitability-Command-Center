"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  BriefcaseBusiness,
  Calculator,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Filter,
  LineChartIcon,
  Loader2,
  Radar,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Table2,
  Target,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  aggregateBy,
  applyFilters,
  computeKpis,
  heatmap,
  makeAnalystBullets,
  makeWaterfall,
  scenarioRecommendations,
  scenarioRecord,
  uniqueValues,
} from "@/lib/analytics";
import type {
  AggregateRecord,
  CustomerRecord,
  DashboardData,
  DashboardFilters,
  DriverRecord,
  ScenarioState,
} from "@/lib/types";
import { clamp, cn, formatCurrency, formatNumber, formatPercent } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const PAGE_CONFIG = [
  { id: "overview", label: "Executive", icon: CircleDollarSign },
  { id: "segments", label: "Segments", icon: Filter },
  { id: "claims", label: "Claims", icon: ShieldCheck },
  { id: "sales", label: "Sales", icon: Target },
  { id: "churn", label: "Retention", icon: TrendingDown },
  { id: "scenario", label: "Simulator", icon: Calculator },
  { id: "analyst", label: "AI Analyst", icon: BrainCircuit },
  { id: "governance", label: "Governance", icon: ClipboardCheck },
] as const;

type PageId = (typeof PAGE_CONFIG)[number]["id"];

const DEFAULT_FILTERS: DashboardFilters = {
  region: "All",
  product: "All",
  channel: "All",
};

const DEFAULT_SCENARIO: ScenarioState = {
  premiumLift: 0,
  claimInflation: 0,
  commissionShift: 0,
  cacShift: 0,
  retentionLift: 0,
};

const SEGMENT_OPTIONS: Array<{ label: string; key: keyof CustomerRecord }> = [
  { label: "Region", key: "region" },
  { label: "Product", key: "product" },
  { label: "Channel", key: "channel" },
  { label: "Age Group", key: "age_group" },
  { label: "Tenure", key: "tenure_band" },
  { label: "Policy Type", key: "policy_type" },
  { label: "Sales Rep", key: "sales_rep" },
];

const COLORS = ["#22d3ee", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#60a5fa", "#f97316"];

export function DashboardShell() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<PageId>("overview");
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [scenario, setScenario] = useState<ScenarioState>(DEFAULT_SCENARIO);
  const [segmentKey, setSegmentKey] = useState<keyof CustomerRecord>("region");

  useEffect(() => {
    let active = true;
    fetch("/data/dashboard_data.json")
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Dashboard data failed to load: ${response.status}`);
        }
        return response.json() as Promise<DashboardData>;
      })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((reason: Error) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredCustomers = useMemo(() => {
    if (!data) return [];
    return applyFilters(data.customers, filters);
  }, [data, filters]);

  const kpis = useMemo(() => computeKpis(filteredCustomers, scenario), [filteredCustomers, scenario]);
  const byRegion = useMemo(() => aggregateBy(filteredCustomers, "region", scenario), [filteredCustomers, scenario]);
  const byProduct = useMemo(() => aggregateBy(filteredCustomers, "product", scenario), [filteredCustomers, scenario]);
  const byChannel = useMemo(() => aggregateBy(filteredCustomers, "channel", scenario), [filteredCustomers, scenario]);
  const segmentRows = useMemo(
    () => aggregateBy(filteredCustomers, segmentKey, scenario),
    [filteredCustomers, scenario, segmentKey],
  );
  const recs = useMemo(
    () => scenarioRecommendations(filteredCustomers, scenario),
    [filteredCustomers, scenario],
  );
  const analyst = useMemo(
    () => makeAnalystBullets(filteredCustomers, scenario),
    [filteredCustomers, scenario],
  );

  if (error) {
    return <ErrorState message={error} />;
  }

  if (!data) {
    return <LoadingState />;
  }

  const options = {
    region: uniqueValues(data.customers, "region"),
    product: uniqueValues(data.customers, "product"),
    channel: uniqueValues(data.customers, "channel"),
  };

  const pageTitle = PAGE_CONFIG.find((item) => item.id === page)?.label ?? "Executive";

  return (
    <div className="min-h-screen bg-[#071016] text-slate-100">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 border-r border-white/10 bg-[#0b141b] p-4 lg:block">
          <div className="mb-7 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-cyan-300 text-slate-950">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">AI Insurance</p>
              <p className="text-xs text-slate-400">Profitability Command Centre</p>
            </div>
          </div>
          <nav className="space-y-1">
            {PAGE_CONFIG.map((item) => (
              <Button
                key={item.id}
                active={page === item.id}
                className="w-full justify-start"
                variant="ghost"
                onClick={() => setPage(item.id)}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Button>
            ))}
          </nav>
          <div className="mt-8 rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs font-medium uppercase text-slate-400">Dataset</p>
            <p className="mt-2 text-sm text-slate-200">{data.metadata.dataset_slug}</p>
            <p className="mt-2 text-xs text-slate-500">{data.metadata.modeling_note}</p>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-white/10 bg-[#071016]/95 px-4 py-4 backdrop-blur md:px-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <Badge tone="cyan">Live dashboard</Badge>
                  <span>{formatNumber(kpis.customers)} customers</span>
                  <span>{new Date(data.metadata.generated_at).toLocaleDateString()}</span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold text-white md:text-3xl">
                  {pageTitle}
                </h1>
              </div>
              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <SelectControl
                  label="Region"
                  value={filters.region}
                  options={options.region}
                  onChange={(value) => setFilters((current) => ({ ...current, region: value }))}
                />
                <SelectControl
                  label="Product"
                  value={filters.product}
                  options={options.product}
                  onChange={(value) => setFilters((current) => ({ ...current, product: value }))}
                />
                <SelectControl
                  label="Channel"
                  value={filters.channel}
                  options={options.channel}
                  onChange={(value) => setFilters((current) => ({ ...current, channel: value }))}
                />
                <Button variant="outline" onClick={() => setFilters(DEFAULT_FILTERS)} title="Reset filters">
                  <RefreshCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {PAGE_CONFIG.map((item) => (
                <Button
                  key={item.id}
                  active={page === item.id}
                  className="shrink-0"
                  variant="ghost"
                  onClick={() => setPage(item.id)}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Button>
              ))}
            </div>
          </header>

          <div className="space-y-5 p-4 md:p-6">
            {!filteredCustomers.length ? (
              <EmptyState />
            ) : (
              <>
                {page === "overview" && (
                  <ExecutiveOverview
                    data={data}
                    kpis={kpis}
                    byRegion={byRegion}
                    byProduct={byProduct}
                    heatmapRows={heatmap(filteredCustomers, scenario)}
                    waterfallRows={makeWaterfall(filteredCustomers, scenario)}
                    customers={filteredCustomers}
                  />
                )}
                {page === "segments" && (
                  <SegmentExplorer
                    segmentKey={segmentKey}
                    onSegmentKey={setSegmentKey}
                    rows={segmentRows}
                    customers={filteredCustomers}
                  />
                )}
                {page === "claims" && (
                  <ClaimsModel
                    data={data}
                    byProduct={byProduct}
                    customers={filteredCustomers}
                  />
                )}
                {page === "sales" && (
                  <SalesEngine
                    data={data}
                    byChannel={byChannel}
                    recs={recs}
                    customers={filteredCustomers}
                  />
                )}
                {page === "churn" && (
                  <RetentionCenter
                    data={data}
                    customers={filteredCustomers}
                    byRegion={byRegion}
                  />
                )}
                {page === "scenario" && (
                  <ScenarioSimulator
                    scenario={scenario}
                    onScenario={setScenario}
                    kpis={kpis}
                    customers={filteredCustomers}
                    waterfallRows={makeWaterfall(filteredCustomers, scenario)}
                  />
                )}
                {page === "analyst" && (
                  <AnalystPage
                    summary={analyst}
                    kpis={kpis}
                    assumptions={data.assumptions}
                  />
                )}
                {page === "governance" && <GovernancePage data={data} />}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function ExecutiveOverview({
  data,
  kpis,
  byRegion,
  byProduct,
  heatmapRows,
  waterfallRows,
  customers,
}: {
  data: DashboardData;
  kpis: ReturnType<typeof computeKpis>;
  byRegion: AggregateRecord[];
  byProduct: AggregateRecord[];
  heatmapRows: Array<{ region: string; channel: string; combined_ratio: number }>;
  waterfallRows: ReturnType<typeof makeWaterfall>;
  customers: CustomerRecord[];
}) {
  const productMix = byProduct.map((row) => ({ name: row.name, value: row.premium_revenue }));
  const monthly = data.charts.monthly_trend;

  return (
    <div className="space-y-5">
      <KpiGrid kpis={kpis} />
      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <ChartPanel title="Profit by region" icon={BarChart3}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={byRegion.slice(0, 8)} margin={{ left: 8, right: 12, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatCurrency(v)} />
              <Tooltip content={<ChartTooltip currency />} />
              <Bar dataKey="expected_profit" name="Expected profit" radius={[6, 6, 0, 0]} fill="#34d399" />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="Premium mix by product" icon={Activity}>
          <ResponsiveContainer width="100%" height={320}>
            <PieChart>
              <Pie data={productMix} dataKey="value" nameKey="name" outerRadius={105} innerRadius={58} paddingAngle={3}>
                {productMix.map((_, index) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip currency />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartPanel title="Premium, claims, and profit trend" icon={LineChartIcon}>
          <ResponsiveContainer width="100%" height={320}>
            <AreaChart data={monthly} margin={{ left: 8, right: 16, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="effective_month" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatCurrency(v)} />
              <Tooltip content={<ChartTooltip currency />} />
              <Area dataKey="premium_revenue" name="Premium revenue" fill="#22d3ee" fillOpacity={0.18} stroke="#22d3ee" />
              <Area dataKey="expected_profit" name="Expected profit" fill="#34d399" fillOpacity={0.18} stroke="#34d399" />
              <Line dataKey="expected_claims_cost" name="Expected claims" stroke="#fb7185" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="Premium revenue to net profit" icon={CircleDollarSign}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={waterfallRows} margin={{ left: 8, right: 16, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} interval={0} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatCurrency(v)} />
              <Tooltip content={<ChartTooltip currency />} />
              <Bar dataKey="amount" name="Amount" radius={[6, 6, 0, 0]}>
                {waterfallRows.map((entry, index) => (
                  <Cell
                    key={index}
                    fill={entry.type === "negative" ? "#fb7185" : entry.type === "total" ? "#fbbf24" : "#22d3ee"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
      <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <HeatmapPanel rows={heatmapRows} />
        <SegmentTables
          profitable={data.top_profitable_segments}
          unprofitable={data.top_unprofitable_segments}
          customers={customers}
        />
      </div>
    </div>
  );
}

function SegmentExplorer({
  segmentKey,
  onSegmentKey,
  rows,
  customers,
}: {
  segmentKey: keyof CustomerRecord;
  onSegmentKey: (key: keyof CustomerRecord) => void;
  rows: AggregateRecord[];
  customers: CustomerRecord[];
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {SEGMENT_OPTIONS.map((option) => (
          <Button
            key={option.key}
            active={segmentKey === option.key}
            variant="outline"
            onClick={() => onSegmentKey(option.key)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_0.85fr]">
        <ChartPanel title="Segment profit and combined ratio" icon={BarChart3}>
          <ResponsiveContainer width="100%" height={360}>
            <ComposedChart data={rows.slice(0, 12)} margin={{ left: 8, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} interval={0} />
              <YAxis yAxisId="left" stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatCurrency(v)} />
              <YAxis yAxisId="right" orientation="right" stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatPercent(v)} />
              <Tooltip content={<ChartTooltip currency />} />
              <Bar yAxisId="left" dataKey="expected_profit" name="Expected profit" fill="#34d399" radius={[6, 6, 0, 0]} />
              <Line yAxisId="right" dataKey="combined_ratio" name="Combined ratio" stroke="#fbbf24" strokeWidth={2} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="Customer mix" icon={Users}>
          <ResponsiveContainer width="100%" height={360}>
            <BarChart data={rows.slice(0, 12)} layout="vertical" margin={{ left: 12, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" horizontal={false} />
              <XAxis type="number" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis dataKey="name" type="category" width={110} stroke="#94a3b8" tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="customers" name="Customers" fill="#60a5fa" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
      <DataTable
        title="Segment economics"
        rows={rows}
        columns={[
          ["name", "Segment"],
          ["customers", "Customers"],
          ["premium_revenue", "Revenue"],
          ["expected_profit", "Profit"],
          ["loss_ratio", "Loss ratio"],
          ["combined_ratio", "Combined"],
          ["avg_churn_risk", "Churn"],
          ["avg_cac_payback", "CAC payback"],
        ]}
      />
      <p className="text-xs text-slate-500">{formatNumber(customers.length)} filtered customer records in view.</p>
    </div>
  );
}

function ClaimsModel({
  data,
  byProduct,
  customers,
}: {
  data: DashboardData;
  byProduct: AggregateRecord[];
  customers: CustomerRecord[];
}) {
  const highLoss = [...customers].sort((a, b) => b.expected_loss_ratio - a.expected_loss_ratio).slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartPanel title="Loss ratio by product" icon={ShieldCheck}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={byProduct} margin={{ left: 8, right: 16, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatPercent(v)} />
              <Tooltip content={<ChartTooltip percent />} />
              <Bar dataKey="loss_ratio" name="Loss ratio" fill="#fb7185" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <DriverChart title="SHAP claim cost drivers" rows={data.charts.claim_cost_drivers} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <ModelMetricPanel metrics={data.model_metrics.claim_severity_model} title="Claim severity model" />
        <DataTable
          title="Highest expected loss ratios"
          rows={highLoss}
          columns={[
            ["customer", "Customer"],
            ["region", "Region"],
            ["product", "Product"],
            ["annual_premium", "Revenue"],
            ["expected_claims_cost", "Claim cost"],
            ["expected_loss_ratio", "Loss ratio"],
            ["combined_ratio", "Combined"],
          ]}
        />
      </div>
    </div>
  );
}

function SalesEngine({
  data,
  byChannel,
  recs,
  customers,
}: {
  data: DashboardData;
  byChannel: AggregateRecord[];
  recs: ReturnType<typeof scenarioRecommendations>;
  customers: CustomerRecord[];
}) {
  const actionMix = recs.reduce<Record<string, number>>((acc, row) => {
    acc[row.action_type] = (acc[row.action_type] ?? 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(actionMix).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <ChartPanel title="Lead to renewal funnel" icon={Target}>
          <FunnelChart rows={data.charts.funnel} />
        </ChartPanel>
        <ChartPanel title="Cross-sell probability by channel" icon={BriefcaseBusiness}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={byChannel} margin={{ left: 8, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatPercent(v)} />
              <Tooltip content={<ChartTooltip percent />} />
              <Bar dataKey="avg_cross_sell_probability" name="Cross-sell probability" fill="#22d3ee" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
      <div className="grid gap-5 xl:grid-cols-[0.65fr_1.35fr]">
        <ChartPanel title="Recommended action mix" icon={Sparkles}>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={105} innerRadius={54} paddingAngle={3}>
                {pieData.map((_, index) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
        <RecommendationTable rows={recs} />
      </div>
      <p className="text-xs text-slate-500">{formatNumber(customers.length)} customers scored for next-best action.</p>
    </div>
  );
}

function RetentionCenter({
  data,
  customers,
  byRegion,
}: {
  data: DashboardData;
  customers: CustomerRecord[];
  byRegion: AggregateRecord[];
}) {
  const scatter = customers.slice(0, 900).map((record) => {
    const projected = scenarioRecord(record, DEFAULT_SCENARIO);
    return {
      customer: record.customer,
      churn_probability: projected.churnProbability,
      expected_profit: projected.expectedProfit,
      cross_sell_probability: projected.crossSellProbability,
      region: record.region,
    };
  });
  const riskRows = [...customers].sort((a, b) => b.churn_probability - a.churn_probability).slice(0, 12);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <ChartPanel title="Churn risk vs expected profit" icon={TrendingDown}>
          <ResponsiveContainer width="100%" height={360}>
            <ScatterChart margin={{ left: 8, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" />
              <XAxis
                type="number"
                dataKey="churn_probability"
                name="Churn risk"
                stroke="#94a3b8"
                tickFormatter={(v) => formatPercent(v)}
              />
              <YAxis
                type="number"
                dataKey="expected_profit"
                name="Expected profit"
                stroke="#94a3b8"
                tickFormatter={(v) => formatCurrency(v)}
              />
              <Tooltip content={<ChartTooltip currency />} />
              <Scatter data={scatter} fill="#22d3ee" />
            </ScatterChart>
          </ResponsiveContainer>
        </ChartPanel>
        <DriverChart title="SHAP churn drivers" rows={data.charts.churn_drivers} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <ChartPanel title="Churn risk by region" icon={Users}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={byRegion} margin={{ left: 8, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatPercent(v)} />
              <Tooltip content={<ChartTooltip percent />} />
              <Bar dataKey="avg_churn_risk" name="Churn risk" fill="#fbbf24" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <DataTable
          title="Highest churn risk customers"
          rows={riskRows}
          columns={[
            ["customer", "Customer"],
            ["region", "Region"],
            ["channel", "Channel"],
            ["product", "Product"],
            ["expected_profit", "Profit"],
            ["churn_probability", "Churn"],
            ["renewal_probability", "Renewal"],
            ["customer_lifetime_value", "CLV"],
          ]}
        />
      </div>
    </div>
  );
}

function ScenarioSimulator({
  scenario,
  onScenario,
  kpis,
  customers,
  waterfallRows,
}: {
  scenario: ScenarioState;
  onScenario: (scenario: ScenarioState) => void;
  kpis: ReturnType<typeof computeKpis>;
  customers: CustomerRecord[];
  waterfallRows: ReturnType<typeof makeWaterfall>;
}) {
  const update = (key: keyof ScenarioState, value: number) => onScenario({ ...scenario, [key]: value });

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Scenario levers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <SliderControl label="Premium change" value={scenario.premiumLift} min={-12} max={18} onChange={(value) => update("premiumLift", value)} suffix="%" />
            <SliderControl label="Claim inflation" value={scenario.claimInflation} min={-10} max={30} onChange={(value) => update("claimInflation", value)} suffix="%" />
            <SliderControl label="Commission change" value={scenario.commissionShift} min={-20} max={25} onChange={(value) => update("commissionShift", value)} suffix="%" />
            <SliderControl label="CAC change" value={scenario.cacShift} min={-30} max={40} onChange={(value) => update("cacShift", value)} suffix="%" />
            <SliderControl label="Retention lift" value={scenario.retentionLift} min={0} max={25} onChange={(value) => update("retentionLift", value)} suffix="%" />
            <Button variant="outline" onClick={() => onScenario(DEFAULT_SCENARIO)}>
              <RefreshCcw className="h-4 w-4" />
              Reset
            </Button>
          </CardContent>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <MetricCard label="Projected profit" value={formatCurrency(kpis.expected_profit)} tone="emerald" icon={CircleDollarSign} />
          <MetricCard label="Loss ratio" value={formatPercent(kpis.loss_ratio)} tone={kpis.loss_ratio > 0.65 ? "rose" : "cyan"} icon={ShieldCheck} />
          <MetricCard label="Combined ratio" value={formatPercent(kpis.combined_ratio)} tone={kpis.combined_ratio > 1 ? "rose" : "amber"} icon={Activity} />
          <MetricCard label="CAC payback" value={`${kpis.avg_cac_payback_months.toFixed(1)} mo`} tone="slate" icon={Calculator} />
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartPanel title="Scenario waterfall" icon={BarChart3}>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={waterfallRows} margin={{ left: 8, right: 18, top: 12, bottom: 8 }}>
              <CartesianGrid stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} tickFormatter={(v) => formatCurrency(v)} />
              <Tooltip content={<ChartTooltip currency />} />
              <Bar dataKey="amount" name="Amount" radius={[6, 6, 0, 0]}>
                {waterfallRows.map((entry, index) => (
                  <Cell key={index} fill={entry.type === "negative" ? "#fb7185" : entry.type === "total" ? "#fbbf24" : "#22d3ee"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <HeatmapPanel rows={heatmap(customers, scenario)} />
      </div>
    </div>
  );
}

function AnalystPage({
  summary,
  kpis,
  assumptions,
}: {
  summary: { headline: string; bullets: string[] };
  kpis: ReturnType<typeof computeKpis>;
  assumptions: string[];
}) {
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-300 text-slate-950">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Natural-language analyst brief</CardTitle>
              <p className="text-sm text-slate-400">Local rules engine with OpenAI-ready architecture notes in the README.</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xl font-semibold leading-8 text-white">{summary.headline}</p>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {summary.bullets.map((bullet) => (
              <div key={bullet} className="rounded-lg border border-white/10 bg-white/5 p-4 text-sm text-slate-200">
                <CheckCircle2 className="mb-3 h-4 w-4 text-emerald-300" />
                {bullet}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Board-level readout</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-300">
            <p>Revenue quality is strongest where combined ratio stays below 100% after claims, CAC, commission, and operating load.</p>
            <p>Churn intervention should focus on profitable customers first; discounting unprofitable risk can destroy margin.</p>
            <p>Cross-sell should be routed through the channel with the best probability-to-CAC tradeoff.</p>
            <p className="text-slate-500">Sources used for framing: Deloitte insurance outlook and McKinsey finance AI adoption research.</p>
          </CardContent>
        </Card>
        <DataTable
          title="Current simulated KPIs"
          rows={[
            { metric: "Premium revenue", value: formatCurrency(kpis.premium_revenue, false) },
            { metric: "Expected claims cost", value: formatCurrency(kpis.expected_claims_cost, false) },
            { metric: "Expected profit", value: formatCurrency(kpis.expected_profit, false) },
            { metric: "Loss ratio", value: formatPercent(kpis.loss_ratio) },
            { metric: "Combined ratio", value: formatPercent(kpis.combined_ratio) },
            { metric: "Average churn risk", value: formatPercent(kpis.avg_churn_risk) },
            { metric: "Average CAC payback", value: `${kpis.avg_cac_payback_months.toFixed(1)} months` },
          ]}
          columns={[
            ["metric", "Metric"],
            ["value", "Value"],
          ]}
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Assumption guardrails</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {assumptions.map((assumption) => (
              <div key={assumption} className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
                {assumption}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function GovernancePage({ data }: { data: DashboardData }) {
  const modelRows = Object.entries(data.model_metrics).map(([name, metrics]) => ({
    name: name.replaceAll("_", " "),
    model: metrics.model,
    target: metrics.target,
    test_rows: metrics.test_rows,
    mae: metrics.mae ?? "",
    rmse: metrics.rmse ?? "",
    r2: metrics.r2 ?? "",
    roc_auc: metrics.roc_auc ?? "",
    accuracy: metrics.accuracy ?? "",
    precision: metrics.precision ?? "",
    recall: metrics.recall ?? "",
  }));

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <DataTable
          title="Model metrics"
          rows={modelRows}
          columns={[
            ["name", "Model"],
            ["target", "Target"],
            ["test_rows", "Test rows"],
            ["mae", "MAE"],
            ["rmse", "RMSE"],
            ["r2", "R2"],
            ["roc_auc", "ROC AUC"],
            ["accuracy", "Accuracy"],
          ]}
        />
        <Card>
          <CardHeader>
            <CardTitle>Data quality</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm text-slate-300">
            <QualityItem label="Raw rows" value={formatNumber(data.data_quality.raw_rows)} />
            <QualityItem label="Processed rows" value={formatNumber(data.data_quality.processed_rows)} />
            <QualityItem label="Columns" value={String(data.data_quality.columns)} />
            <QualityItem label="Duplicate customers" value={String(data.data_quality.duplicate_customers)} />
            <QualityItem label="Missing cells" value={String(data.data_quality.missing_cells)} />
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <DataTable
          title="Fairness check: gender"
          rows={data.fairness.gender}
          columns={[
            ["group", "Group"],
            ["customers", "Customers"],
            ["avg_churn_risk", "Churn"],
            ["avg_expected_profit", "Profit"],
            ["avg_loss_ratio", "Loss ratio"],
            ["avg_cross_sell_probability", "Cross-sell"],
          ]}
        />
        <DataTable
          title="Fairness check: employment"
          rows={data.fairness.employment_status}
          columns={[
            ["group", "Group"],
            ["customers", "Customers"],
            ["avg_churn_risk", "Churn"],
            ["avg_expected_profit", "Profit"],
            ["avg_loss_ratio", "Loss ratio"],
            ["avg_cross_sell_probability", "Cross-sell"],
          ]}
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Governance notes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {data.assumptions.map((assumption) => (
            <div key={assumption} className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
              {assumption}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiGrid({ kpis }: { kpis: ReturnType<typeof computeKpis> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Premium revenue" value={formatCurrency(kpis.premium_revenue)} tone="cyan" icon={CircleDollarSign} />
      <MetricCard label="Expected profit" value={formatCurrency(kpis.expected_profit)} tone="emerald" icon={TrendingDown} />
      <MetricCard label="Loss ratio" value={formatPercent(kpis.loss_ratio)} tone={kpis.loss_ratio > 0.65 ? "rose" : "amber"} icon={ShieldCheck} />
      <MetricCard label="Combined ratio" value={formatPercent(kpis.combined_ratio)} tone={kpis.combined_ratio > 1 ? "rose" : "cyan"} icon={Activity} />
      <MetricCard label="Churn risk" value={formatPercent(kpis.avg_churn_risk)} tone="amber" icon={Users} />
      <MetricCard label="Cross-sell probability" value={formatPercent(kpis.avg_cross_sell_probability)} tone="cyan" icon={Target} />
      <MetricCard label="Average CLV" value={formatCurrency(kpis.avg_clv)} tone="slate" icon={BriefcaseBusiness} />
      <MetricCard label="CAC payback" value={`${kpis.avg_cac_payback_months.toFixed(1)} mo`} tone="emerald" icon={Calculator} />
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof CircleDollarSign;
  tone: "cyan" | "emerald" | "amber" | "rose" | "slate";
}) {
  const toneClass = {
    cyan: "bg-cyan-300 text-slate-950",
    emerald: "bg-emerald-300 text-slate-950",
    amber: "bg-amber-300 text-slate-950",
    rose: "bg-rose-300 text-slate-950",
    slate: "bg-slate-200 text-slate-950",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4 pt-5">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
        </div>
        <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg", toneClass)}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function ChartPanel({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof BarChart3;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-cyan-200" />
          <CardTitle>{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function DriverChart({ title, rows }: { title: string; rows: DriverRecord[] }) {
  return (
    <ChartPanel title={title} icon={Sparkles}>
      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={rows} layout="vertical" margin={{ left: 12, right: 18, top: 12, bottom: 8 }}>
          <CartesianGrid stroke="#1e293b" horizontal={false} />
          <XAxis type="number" stroke="#94a3b8" tickFormatter={(v) => formatPercent(v)} />
          <YAxis dataKey="feature" type="category" width={150} stroke="#94a3b8" tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip percent />} />
          <Bar dataKey="importance" name="Importance" fill="#a78bfa" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartPanel>
  );
}

function HeatmapPanel({ rows }: { rows: Array<{ region: string; channel: string; combined_ratio: number }> }) {
  const regions = Array.from(new Set(rows.map((row) => row.region))).sort();
  const channels = Array.from(new Set(rows.map((row) => row.channel))).sort();
  const valueFor = (region: string, channel: string) =>
    rows.find((row) => row.region === region && row.channel === channel)?.combined_ratio ?? 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-cyan-200" />
          <CardTitle>Combined ratio by region and channel</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div
            className="grid min-w-[560px] gap-2"
            style={{ gridTemplateColumns: `120px repeat(${channels.length}, minmax(92px, 1fr))` }}
          >
            <div />
            {channels.map((channel) => (
              <div key={channel} className="text-center text-xs font-medium text-slate-400">
                {channel}
              </div>
            ))}
            {regions.map((region) => (
              <div key={region} className="contents">
                <div className="flex items-center text-sm text-slate-300">{region}</div>
                {channels.map((channel) => {
                  const value = valueFor(region, channel);
                  return (
                    <div
                      key={`${region}-${channel}`}
                      className={cn(
                        "rounded-lg border p-3 text-center text-sm font-semibold",
                        value > 1
                          ? "border-rose-300/30 bg-rose-300/20 text-rose-100"
                          : value > 0.82
                            ? "border-amber-300/30 bg-amber-300/20 text-amber-100"
                            : "border-emerald-300/30 bg-emerald-300/20 text-emerald-100",
                      )}
                    >
                      {formatPercent(value)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SegmentTables({
  profitable,
  unprofitable,
  customers,
}: {
  profitable: Array<Record<string, string | number>>;
  unprofitable: Array<Record<string, string | number>>;
  customers: CustomerRecord[];
}) {
  const derived = aggregateBy(customers, "customer_segment", DEFAULT_SCENARIO);
  const strongest = derived[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profitable and unprofitable segments</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {strongest && (
          <div className="rounded-lg border border-emerald-300/20 bg-emerald-300/10 p-4">
            <p className="text-sm text-emerald-100">
              Strongest filtered segment: {strongest.name} with {formatCurrency(strongest.expected_profit)} expected profit.
            </p>
          </div>
        )}
        <MiniSegmentList title="Top profitable" rows={profitable} tone="emerald" />
        <MiniSegmentList title="Top unprofitable" rows={unprofitable} tone="rose" />
      </CardContent>
    </Card>
  );
}

function MiniSegmentList({
  title,
  rows,
  tone,
}: {
  title: string;
  rows: Array<Record<string, string | number>>;
  tone: "emerald" | "rose";
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-slate-200">{title}</p>
      <div className="space-y-2">
        {rows.slice(0, 4).map((row) => (
          <div key={String(row.segment)} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 p-3">
            <p className="min-w-0 truncate text-sm text-slate-300">{row.segment}</p>
            <Badge tone={tone}>{formatCurrency(Number(row.expected_profit))}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

function FunnelChart({ rows }: { rows: Array<{ stage: string; count: number }> }) {
  const max = Math.max(...rows.map((row) => row.count));
  return (
    <div className="flex h-[320px] flex-col justify-center gap-4">
      {rows.map((row, index) => (
        <div key={row.stage} className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-200">{row.stage}</span>
            <span className="text-slate-400">{formatNumber(row.count)}</span>
          </div>
          <div className="h-9 rounded-lg bg-white/5">
            <div
              className="flex h-9 items-center justify-end rounded-lg px-3 text-xs font-semibold text-slate-950"
              style={{
                width: `${clamp((row.count / max) * 100, 10, 100)}%`,
                background: COLORS[index % COLORS.length],
              }}
            >
              {formatPercent(row.count / max)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RecommendationTable({ rows }: { rows: ReturnType<typeof scenarioRecommendations> }) {
  return (
    <DataTable
      title="Top 20 recommended customer actions"
      rows={rows}
      columns={[
        ["customer", "Customer"],
        ["action_type", "Action"],
        ["next_best_product", "Next best product"],
        ["sales_rep", "Sales rep"],
        ["expected_profit", "Profit"],
        ["churn_probability", "Churn"],
        ["cross_sell_probability", "Cross-sell"],
        ["expected_commission", "Commission"],
        ["why", "Why"],
      ]}
    />
  );
}

function DataTable<T extends Record<string, unknown>>({
  title,
  rows,
  columns,
}: {
  title: string;
  rows: T[];
  columns: Array<[keyof T & string, string]>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                {columns.map(([, label]) => (
                  <th key={label} className="border-b border-white/10 px-3 py-3 font-medium text-slate-400">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="hover:bg-white/[0.03]">
                  {columns.map(([key]) => (
                    <td key={key} className="border-b border-white/5 px-3 py-3 text-slate-200">
                      {formatCell(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function ModelMetricPanel({
  metrics,
  title,
}: {
  metrics: DashboardData["model_metrics"][string];
  title: string;
}) {
  const rows = Object.entries(metrics)
    .filter(([key]) => !["model", "target"].includes(key))
    .map(([metric, value]) => ({ metric: metric.replaceAll("_", " "), value: String(value) }));
  return (
    <DataTable
      title={title}
      rows={[{ metric: "model", value: metrics.model }, { metric: "target", value: metrics.target }, ...rows]}
      columns={[
        ["metric", "Metric"],
        ["value", "Value"],
      ]}
    />
  );
}

function QualityItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-white/5 p-3">
      <span>{label}</span>
      <Badge tone="cyan">{value}</Badge>
    </div>
  );
}

function SelectControl({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-xs text-slate-400">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 min-w-32 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-100 outline-none focus:border-cyan-300"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-2 text-sm text-slate-300">
      <span className="flex items-center justify-between">
        <span>{label}</span>
        <Badge tone="cyan">
          {value}
          {suffix}
        </Badge>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer accent-cyan-300"
      />
    </label>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  currency,
  percent,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string }>;
  label?: string | number;
  currency?: boolean;
  percent?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-slate-950 p-3 shadow-xl">
      {label !== undefined && <p className="mb-1 text-xs text-slate-400">{label}</p>}
      {payload.map((item, index) => (
        <p key={index} className="text-sm text-slate-100">
          {item.name}: {formatTooltipValue(item.value, currency, percent)}
        </p>
      ))}
    </div>
  );
}

function formatTooltipValue(value: number | string | undefined, currency?: boolean, percent?: boolean) {
  if (typeof value !== "number") return value ?? "";
  if (currency) return formatCurrency(value, false);
  if (percent) return formatPercent(value);
  return formatNumber(value);
}

function formatCell(value: unknown) {
  if (typeof value === "number") {
    if (Math.abs(value) <= 1 && value !== 0) return formatPercent(value);
    if (Math.abs(value) >= 1000) return formatCurrency(value);
    return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2);
  }
  return String(value ?? "");
}

function LoadingState() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#071016] p-6 text-slate-100">
      <div className="w-full max-w-5xl space-y-5">
        <div className="flex items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-cyan-300" />
          <p className="text-lg font-semibold">Loading command centre</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-lg bg-white/10" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="h-80 animate-pulse rounded-lg bg-white/10" />
          <div className="h-80 animate-pulse rounded-lg bg-white/10" />
        </div>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#071016] p-6 text-slate-100">
      <Card className="max-w-lg">
        <CardContent className="pt-5">
          <AlertTriangle className="mb-4 h-8 w-8 text-rose-300" />
          <h1 className="text-xl font-semibold text-white">Dashboard data error</h1>
          <p className="mt-3 text-sm text-slate-300">{message}</p>
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyState() {
  return (
    <Card>
      <CardContent className="flex min-h-64 flex-col items-center justify-center text-center">
        <AlertTriangle className="mb-4 h-8 w-8 text-amber-300" />
        <p className="text-lg font-semibold text-white">No customer records match the current filters.</p>
        <p className="mt-2 max-w-md text-sm text-slate-400">Reset one of the filter controls to restore the portfolio view.</p>
      </CardContent>
    </Card>
  );
}
