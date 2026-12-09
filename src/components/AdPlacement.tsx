import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CustomAdItem, AdSlotType, ActionLogEntry } from '../types';
import { AdSenseBanner, isValidAdSensePublisher, isValidAdSenseSlot } from './AdSenseBanner';
import { EzoicBanner } from './EzoicBanner';
import { CustomAdBanner } from './CustomAdBanner';
import { AdSpace, AdDimensionPreset } from './AdSpace';
import { pickCustomAd } from '../utils/customAdTracker';

export const AD_SMART_REFRESH_EVENT = 'pdfeditfy_ad_smart_refresh';
const DEFAULT_REFRESH_COOLDOWN_MS = 30_000;

/**
 * Triggers a policy-safe ad slot smart-refresh across active AdPlacement instances
 * without reloading the page.
 */
export function triggerAdSmartRefresh(toolId?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(AD_SMART_REFRESH_EVENT, {
      detail: { toolId, timestamp: Date.now() },
    })
  );
}

export interface AdPlacementProps {
  slotType: AdSlotType;
  toolId?: string;
  adsEnabled?: boolean;
  adServingMode?: 'hybrid' | 'adsense_only' | 'ezoic_only' | 'custom_only' | 'fallback';
  customAds?: CustomAdItem[];
  adsensePublisherId?: string;
  adsenseSlot?: string;
  ezoicEnabled?: boolean;
  ezoicSiteId?: string;
  ezoicCmpEnabled?: boolean;
  ezoicPlaceholderId?: string;
  ezoicPlaceholders?: {
    leaderboard?: string;
    banner?: string;
    sidebar?: string;
    homepageBottom?: string;
    rectangle?: string;
  };
  className?: string;
  showLabel?: boolean;
  preset?: AdDimensionPreset;
  width?: string | number;
  height?: string | number;
  minHeight?: string | number;
  maxWidth?: string | number;
  aspectRatio?: string;
  lazy?: boolean;
  waitForPageLoad?: boolean;
  loadDelay?: number;
  reserveSpace?: boolean;
  smartRefresh?: boolean;
  refreshCooldownMs?: number;
  onRenderStateChange?: (hasRenderableAd: boolean) => void;
}

function resolveEzoicPlaceholder(
  slotType: AdSlotType,
  explicitId?: string,
  placeholders?: AdPlacementProps['ezoicPlaceholders']
): string | undefined {
  if (explicitId) return explicitId;
  if (slotType === 'homepage_bottom') return placeholders?.homepageBottom;
  if (slotType === 'homepage_top' || slotType === 'leaderboard') return placeholders?.leaderboard;
  if (slotType === 'banner') return placeholders?.banner;
  if (slotType === 'sidebar') return placeholders?.sidebar;
  if (slotType === 'rectangle') return placeholders?.rectangle;
  return undefined;
}

/**
 * Synchronously checks whether a placement has at least one configured, renderable ad unit.
 * When Google Auto Ads handles placements from <head> without manual slot IDs, this returns false
 * so ToolPageLayout does not render empty bordered placeholder cards.
 */
export function canRenderAdPlacement(params: {
  slotType: AdSlotType;
  toolId?: string;
  adsEnabled?: boolean;
  adServingMode?: AdPlacementProps['adServingMode'];
  customAds?: CustomAdItem[];
  adsensePublisherId?: string;
  adsenseSlot?: string;
  ezoicEnabled?: boolean;
}): boolean {
  const {
    slotType,
    toolId,
    adsEnabled = true,
    adServingMode = 'adsense_only',
    customAds,
    adsensePublisherId = 'ca-pub-9806760868514523',
    adsenseSlot,
    ezoicEnabled = false,
  } = params;

  if (!adsEnabled) return false;

  const hasValidAdSense =
    isValidAdSenseSlot(adsenseSlot) && isValidAdSensePublisher(adsensePublisherId);
  const hasCustom = pickCustomAd(customAds, slotType, toolId) !== null;

  if (adServingMode === 'ezoic_only') return true;
  if (adServingMode === 'custom_only') return hasCustom;
  if (adServingMode === 'adsense_only') return hasValidAdSense;
  if (adServingMode === 'hybrid' || adServingMode === 'fallback') {
    return hasCustom || ezoicEnabled || hasValidAdSense;
  }
  return hasValidAdSense;
}

export const AdPlacement: React.FC<AdPlacementProps> = ({
  slotType,
  toolId,
  adsEnabled = true,
  adServingMode = 'adsense_only',
  customAds,
  adsensePublisherId = 'ca-pub-9806760868514523',
  adsenseSlot,
  ezoicEnabled = false,
  ezoicSiteId,
  ezoicCmpEnabled = true,
  ezoicPlaceholderId,
  ezoicPlaceholders,
  className = '',
  showLabel = true,
  preset,
  width,
  height,
  minHeight,
  maxWidth,
  aspectRatio,
  lazy = false,
  waitForPageLoad = false,
  loadDelay = 0,
  reserveSpace = false,
  smartRefresh = true,
  refreshCooldownMs = DEFAULT_REFRESH_COOLDOWN_MS,
  onRenderStateChange,
}) => {
  const resolvedEzoicPlaceholderId = resolveEzoicPlaceholder(
    slotType,
    ezoicPlaceholderId,
    ezoicPlaceholders
  );

  const [primaryUnfilled, setPrimaryUnfilled] = useState(false);
  const [customFailed, setCustomFailed] = useState(false);
  const [refreshCycle, setRefreshCycle] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastRefreshAtRef = useRef<number>(Date.now());
  const isInViewportRef = useRef<boolean>(true);
  const pendingRefreshRef = useRef<boolean>(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPrimaryUnfilled(false);
    setCustomFailed(false);
    setRefreshCycle(0);
    lastRefreshAtRef.current = Date.now();
    pendingRefreshRef.current = false;
  }, [toolId, slotType, adServingMode, adsenseSlot, adsensePublisherId, resolvedEzoicPlaceholderId]);

  const handlePrimaryUnfilled = useCallback(() => {
    setPrimaryUnfilled(true);
  }, []);

  const handleCustomUnfilled = useCallback(() => {
    setCustomFailed(true);
  }, []);

  const matchedCustomAd = useMemo(
    () => (customFailed ? null : pickCustomAd(customAds, slotType, toolId)),
    [customFailed, customAds, slotType, toolId, refreshCycle]
  );
  const hasManualAdSenseSlot =
    isValidAdSenseSlot(adsenseSlot) && isValidAdSensePublisher(adsensePublisherId);

  // Google AdSense policy prohibits programmatic ad refreshing on the same page without navigation.
  // Only allow smartRefresh cycling on first-party / house CustomAdBanner placements.
  const canSmartRefreshCustomSlot =
    smartRefresh &&
    adsEnabled &&
    Boolean(matchedCustomAd) &&
    adServingMode !== 'adsense_only' &&
    adServingMode !== 'ezoic_only';

  const executeRefresh = useCallback(() => {
    if (!canSmartRefreshCustomSlot) return;
    const now = Date.now();
    if (now - lastRefreshAtRef.current < refreshCooldownMs) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      pendingRefreshRef.current = true;
      return;
    }
    if (!isInViewportRef.current) {
      pendingRefreshRef.current = true;
      return;
    }

    pendingRefreshRef.current = false;
    lastRefreshAtRef.current = now;
    setCustomFailed(false);
    setRefreshCycle((prev) => prev + 1);
  }, [canSmartRefreshCustomSlot, refreshCooldownMs]);

  // Listen for completed tool operations for first-party CustomAdBanner rotations only
  useEffect(() => {
    if (!canSmartRefreshCustomSlot || typeof window === 'undefined') return;

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        executeRefresh();
      }, 400);
    };

    const handleActionLogged = (event: Event) => {
      const entry = (event as CustomEvent<ActionLogEntry | null>).detail;
      if (!entry || entry.status !== 'success') return;
      if (String(entry.id || '').startsWith('sample_')) return;
      if (toolId && entry.toolId && entry.toolId !== toolId) return;
      scheduleRefresh();
    };

    const handleExplicitSmartRefresh = (event: Event) => {
      const detail = (event as CustomEvent<{ toolId?: string } | undefined>).detail;
      if (toolId && detail?.toolId && detail.toolId !== toolId) return;
      scheduleRefresh();
    };

    window.addEventListener('pdfeditfy_action_logged', handleActionLogged);
    window.addEventListener(AD_SMART_REFRESH_EVENT, handleExplicitSmartRefresh);

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      window.removeEventListener('pdfeditfy_action_logged', handleActionLogged);
      window.removeEventListener(AD_SMART_REFRESH_EVENT, handleExplicitSmartRefresh);
    };
  }, [canSmartRefreshCustomSlot, toolId, executeRefresh]);

  const staticNetworkKey = `${toolId || 'global'}-${slotType}-${adServingMode}-${adsenseSlot || ''}-${resolvedEzoicPlaceholderId || ''}`;
  const customInstanceKey = `${staticNetworkKey}-${matchedCustomAd?.id || ''}-r${refreshCycle}`;

  let bannerNode: React.ReactNode = null;

  if (adsEnabled) {
    if (adServingMode === 'ezoic_only') {
      if (!primaryUnfilled) {
        bannerNode = (
          <EzoicBanner
            key={staticNetworkKey}
            slotType={slotType}
            placeholderId={resolvedEzoicPlaceholderId}
            siteId={ezoicSiteId}
            cmpEnabled={ezoicCmpEnabled}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handlePrimaryUnfilled}
          />
        );
      }
    } else if (adServingMode === 'custom_only') {
      if (matchedCustomAd) {
        bannerNode = (
          <CustomAdBanner
            key={customInstanceKey}
            ad={matchedCustomAd}
            slotType={slotType}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handleCustomUnfilled}
          />
        );
      }
    } else if (adServingMode === 'hybrid') {
      const preferCustomSlot = slotType === 'banner' || slotType === 'rectangle';
      if (preferCustomSlot && matchedCustomAd) {
        bannerNode = (
          <CustomAdBanner
            key={customInstanceKey}
            ad={matchedCustomAd}
            slotType={slotType}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handleCustomUnfilled}
          />
        );
      } else if (ezoicEnabled && !primaryUnfilled) {
        bannerNode = (
          <EzoicBanner
            key={staticNetworkKey}
            slotType={slotType}
            placeholderId={resolvedEzoicPlaceholderId}
            siteId={ezoicSiteId}
            cmpEnabled={ezoicCmpEnabled}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handlePrimaryUnfilled}
          />
        );
      } else if (hasManualAdSenseSlot && !primaryUnfilled) {
        bannerNode = (
          <AdSenseBanner
            key={staticNetworkKey}
            slotType={slotType}
            client={adsensePublisherId}
            slot={adsenseSlot}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handlePrimaryUnfilled}
          />
        );
      } else if (matchedCustomAd) {
        bannerNode = (
          <CustomAdBanner
            key={customInstanceKey}
            ad={matchedCustomAd}
            slotType={slotType}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handleCustomUnfilled}
          />
        );
      }
    } else if (adServingMode === 'fallback') {
      if (ezoicEnabled && !primaryUnfilled) {
        bannerNode = (
          <EzoicBanner
            key={staticNetworkKey}
            slotType={slotType}
            placeholderId={resolvedEzoicPlaceholderId}
            siteId={ezoicSiteId}
            cmpEnabled={ezoicCmpEnabled}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handlePrimaryUnfilled}
          />
        );
      } else if (hasManualAdSenseSlot && !primaryUnfilled) {
        bannerNode = (
          <AdSenseBanner
            key={staticNetworkKey}
            slotType={slotType}
            client={adsensePublisherId}
            slot={adsenseSlot}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handlePrimaryUnfilled}
          />
        );
      } else if (matchedCustomAd) {
        bannerNode = (
          <CustomAdBanner
            key={customInstanceKey}
            ad={matchedCustomAd}
            slotType={slotType}
            className="my-0"
            showLabel={showLabel}
            onUnfilled={handleCustomUnfilled}
          />
        );
      }
    } else if (hasManualAdSenseSlot && !primaryUnfilled) {
      bannerNode = (
        <AdSenseBanner
          key={staticNetworkKey}
          slotType={slotType}
          client={adsensePublisherId}
          slot={adsenseSlot}
          className="my-0"
          showLabel={showLabel}
          onUnfilled={handlePrimaryUnfilled}
        />
      );
    }
  }

  const hasBanner = Boolean(bannerNode);
  useEffect(() => {
    onRenderStateChange?.(hasBanner);
  }, [hasBanner, onRenderStateChange]);

  // Track slot viewport presence and browser tab visibility so deferred custom rotations
  // execute only when the placement is genuinely visible to the user.
  useEffect(() => {
    if (!canSmartRefreshCustomSlot) return;

    if (!hasBanner) {
      isInViewportRef.current = true;
    }

    let observer: IntersectionObserver | null = null;
    const node = wrapperRef.current;

    if (hasBanner && node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const visible = Boolean(entry && (entry.isIntersecting || entry.intersectionRatio > 0));
          isInViewportRef.current = visible;
          if (visible && pendingRefreshRef.current) {
            executeRefresh();
          }
        },
        { threshold: 0.1 }
      );
      observer.observe(node);
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && pendingRefreshRef.current) {
        executeRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [smartRefresh, adsEnabled, hasBanner, executeRefresh]);

  // Do not mount empty placeholder boxes when Google Auto Ads handles placements from <head>
  if (!bannerNode) {
    return null;
  }

  return (
    <div
      ref={wrapperRef}
      data-smart-refresh={smartRefresh ? 'enabled' : 'disabled'}
      data-refresh-cycle={refreshCycle}
      className="w-full"
    >
      <AdSpace
        slotType={slotType}
        preset={preset}
        width={width}
        height={height}
        minHeight={minHeight}
        maxWidth={maxWidth}
        aspectRatio={aspectRatio}
        lazy={lazy}
        waitForPageLoad={waitForPageLoad}
        loadDelay={loadDelay}
        reserveSpace={reserveSpace}
        className={className}
      >
        {bannerNode}
      </AdSpace>
    </div>
  );
};
