import { CustomAdItem, AdSlotType } from '../types';

export const DEFAULT_CUSTOM_ADS: CustomAdItem[] = [];

/**
 * Tracks an ad impression in persistent local storage
 */
export function recordAdImpression(adId: string): void {
  try {
    const raw = localStorage.getItem('pdfeditfy_ad_stats') || '{}';
    const stats: Record<string, { impressions: number; clicks: number }> = JSON.parse(raw);
    if (!stats[adId]) {
      stats[adId] = { impressions: 0, clicks: 0 };
    }
    stats[adId].impressions += 1;
    localStorage.setItem('pdfeditfy_ad_stats', JSON.stringify(stats));
  } catch (e) {
    console.debug('Failed to record ad impression:', e);
  }
}

/**
 * Tracks an ad click in persistent local storage
 */
export function recordAdClick(adId: string): void {
  try {
    const raw = localStorage.getItem('pdfeditfy_ad_stats') || '{}';
    const stats: Record<string, { impressions: number; clicks: number }> = JSON.parse(raw);
    if (!stats[adId]) {
      stats[adId] = { impressions: 0, clicks: 0 };
    }
    stats[adId].clicks += 1;
    localStorage.setItem('pdfeditfy_ad_stats', JSON.stringify(stats));
  } catch (e) {
    console.debug('Failed to record ad click:', e);
  }
}

/**
 * Retrieves synced impression/click stats for an ad item
 */
export function getAdSyncedStats(ad: CustomAdItem): { impressions: number; clicks: number; ctr: string } {
  try {
    const raw = localStorage.getItem('pdfeditfy_ad_stats');
    if (raw) {
      const stats = JSON.parse(raw);
      if (stats[ad.id]) {
        const imp = (ad.impressions || 0) + (stats[ad.id].impressions || 0);
        const clk = (ad.clicks || 0) + (stats[ad.id].clicks || 0);
        const ctr = imp > 0 ? ((clk / imp) * 100).toFixed(2) + '%' : '0.00%';
        return { impressions: imp, clicks: clk, ctr };
      }
    }
  } catch {
    // fallback
  }
  const imp = ad.impressions || 0;
  const clk = ad.clicks || 0;
  const ctr = imp > 0 ? ((clk / imp) * 100).toFixed(2) + '%' : '0.00%';
  return { impressions: imp, clicks: clk, ctr };
}

/**
 * Resets tracked impression/click stats for an ad item
 */
export function resetAdStats(adId: string): void {
  try {
    const raw = localStorage.getItem('pdfeditfy_ad_stats') || '{}';
    const stats: Record<string, { impressions: number; clicks: number }> = JSON.parse(raw);
    if (stats[adId]) {
      stats[adId] = { impressions: 0, clicks: 0 };
      localStorage.setItem('pdfeditfy_ad_stats', JSON.stringify(stats));
    }
  } catch (e) {
    console.debug('Failed to reset ad stats:', e);
  }
}

/**
 * Selects an active custom ad matching the requested slot and current tool context
 */
export function pickCustomAd(
  ads: CustomAdItem[] | undefined,
  slot: AdSlotType,
  toolId?: string
): CustomAdItem | null {
  const adList = Array.isArray(ads) ? ads : DEFAULT_CUSTOM_ADS;
  if (adList.length === 0) return null;

  const eligible = adList.filter((ad) => {
    if (!ad.enabled) return false;
    if (!ad.slots || !ad.slots.includes(slot)) return false;
    if (toolId && ad.targetTools && ad.targetTools.length > 0) {
      if (!ad.targetTools.includes('all') && !ad.targetTools.includes(toolId)) {
        return false;
      }
    }
    return true;
  });

  if (eligible.length === 0) return null;

  const randomIndex = Math.floor(Math.random() * eligible.length);
  return eligible[randomIndex];
}
