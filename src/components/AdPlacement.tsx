import React, { useCallback, useEffect, useState } from 'react';
import { CustomAdItem, AdSlotType } from '../types';
import { AdSenseBanner, isValidAdSensePublisher, isValidAdSenseSlot } from './AdSenseBanner';
import { EzoicBanner } from './EzoicBanner';
import { CustomAdBanner } from './CustomAdBanner';
import { AdSpace, AdDimensionPreset } from './AdSpace';
import { pickCustomAd } from '../utils/customAdTracker';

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
  onRenderStateChange,
}) => {
  const resolvedEzoicPlaceholderId = resolveEzoicPlaceholder(
    slotType,
    ezoicPlaceholderId,
    ezoicPlaceholders
  );

  const [primaryUnfilled, setPrimaryUnfilled] = useState(false);
  const [customFailed, setCustomFailed] = useState(false);

  useEffect(() => {
    setPrimaryUnfilled(false);
    setCustomFailed(false);
  }, [toolId, slotType, adServingMode, adsenseSlot, adsensePublisherId, resolvedEzoicPlaceholderId]);

  const handlePrimaryUnfilled = useCallback(() => {
    setPrimaryUnfilled(true);
  }, []);

  const handleCustomUnfilled = useCallback(() => {
    setCustomFailed(true);
  }, []);

  const matchedCustomAd = customFailed ? null : pickCustomAd(customAds, slotType, toolId);
  const hasManualAdSenseSlot =
    isValidAdSenseSlot(adsenseSlot) && isValidAdSensePublisher(adsensePublisherId);

  const instanceKey = `${toolId || 'global'}-${slotType}-${adServingMode}-${adsenseSlot || ''}-${resolvedEzoicPlaceholderId || ''}-${matchedCustomAd?.id || ''}`;

  let bannerNode: React.ReactNode = null;

  if (adsEnabled) {
    if (adServingMode === 'ezoic_only') {
      if (!primaryUnfilled) {
        bannerNode = (
          <EzoicBanner
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
            key={instanceKey}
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
          key={instanceKey}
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

  // Do not mount empty placeholder boxes when Google Auto Ads handles placements from <head>
  if (!bannerNode) {
    return null;
  }

  return (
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
  );
};
