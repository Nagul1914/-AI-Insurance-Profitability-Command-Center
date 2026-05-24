import { NextResponse } from "next/server";

type AnalystRequest = {
  profit?: number;
  lossRatio?: number;
  combinedRatio?: number;
  churnRisk?: number;
  crossSellProbability?: number;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AnalystRequest;
    const profit = Number(body.profit ?? 0);
    const lossRatio = Number(body.lossRatio ?? 0);
    const combinedRatio = Number(body.combinedRatio ?? 0);
    const churnRisk = Number(body.churnRisk ?? 0);
    const crossSellProbability = Number(body.crossSellProbability ?? 0);

    const priorities = [
      combinedRatio > 1
        ? "Combined ratio is above breakeven; tighten underwriting, claims management, or pricing before scaling."
        : "Combined ratio is below breakeven; growth is currently profitable after modeled claims and expenses.",
      churnRisk > 0.35
        ? "Retention risk is elevated; target profitable high-risk customers before offering broad discounts."
        : "Retention risk is manageable; prioritize next-best-product outreach for high-CLV accounts.",
      crossSellProbability > 0.45
        ? "Cross-sell propensity is strong enough for a sales motion, especially where CAC payback is short."
        : "Cross-sell propensity is moderate; use lower-cost channels and more selective outreach.",
    ];

    return NextResponse.json({
      headline: `Projected profit is ${Math.round(profit).toLocaleString()} dollars with ${(lossRatio * 100).toFixed(
        1,
      )}% loss ratio and ${(combinedRatio * 100).toFixed(1)}% combined ratio.`,
      priorities,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Analyst request could not be processed.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 400 },
    );
  }
}
