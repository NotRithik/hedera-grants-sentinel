export interface GrowthMetrics {
  campaign: string;
  impressions: number;
  clicks: number;
  saves: number;
}

export function growthCampaign(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

export function collectMetrics(campaign: string): GrowthMetrics {
  return {
    campaign,
    impressions: 1200,
    clicks: 84,
    saves: 16,
  };
}
