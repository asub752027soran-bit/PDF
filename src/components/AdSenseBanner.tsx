import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export function isValidAdSenseSlot(slot?: string): boolean {
  return Boolean(slot && /^\d{6,}$/.test(slot.trim()));
}

export function isValidAdSensePublisher(client?: string): boolean {
  return Boolean(client && /^ca-pub-\d{10,}$/.test(client.trim()));
}

function ensureAdSenseScriptLoaded(client: string): void {
  if (typeof document === 'undefined' || !isValidAdSensePublisher(client)) return;
  const existing = document.querySelector(`script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]`) as HTMLScriptElement | null;
  if (existing && existing.src.includes(client)) return;
  if (!existing) {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    document.head.appendChild(script);
  }
}

interface AdSenseBannerProps {
  slotType?: 'leaderboard' | 'rectangle' | 'banner' | 'in-article' | 'sidebar' | 'homepage_top' | 'homepage_bottom';
  client?: string;
  slot?: string;
  className?: string;
  showLabel?: boolean;
  onUnfilled?: () => void;
  onFilled?: () => void;
}

export const AdSenseBanner: React.FC<AdSenseBannerProps> = ({
  slotType = 'leaderboard',
  client = 'ca-pub-9806760868514523',
  slot,
  className = '',
  showLabel = true,
  onUnfilled,
  onFilled,
}) => {
  const adRef = useRef<HTMLModElement>(null);
  const adInitialized = useRef(false);
  const unfilledNotified = useRef(false);
  const [adStatus, setAdStatus] = useState<'loading' | 'filled' | 'unfilled'>('loading');

  const trimmedClient = (client || '').trim();
  const trimmedSlot = (slot || '').trim();
  const hasValidSlot = isValidAdSenseSlot(trimmedSlot) && isValidAdSensePublisher(trimmedClient);

  useEffect(() => {
    adInitialized.current = false;
    unfilledNotified.current = false;
    setAdStatus('loading');
  }, [trimmedClient, trimmedSlot, slotType]);

  useEffect(() => {
    if (!hasValidSlot) return;

    ensureAdSenseScriptLoaded(trimmedClient);

    const el = adRef.current;
    if (!el) return;

    const pushAdIfReady = () => {
      if (adInitialized.current || !adRef.current) return false;
      // Guard against TagError: No slot size for availableWidth=0
      if (adRef.current.offsetWidth <= 0) return false;
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
        adInitialized.current = true;
        return true;
      } catch (e) {
        console.debug('AdSense init notice:', e);
        return false;
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (!pushAdIfReady() && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (pushAdIfReady()) {
          resizeObserver?.disconnect();
        }
      });
      resizeObserver.observe(el);
    }

    const inspectAdUnit = () => {
      const targetEl = adRef.current;
      if (!targetEl) return;

      const status = targetEl.getAttribute('data-ad-status');
      const hasIframe = targetEl.querySelector('iframe') !== null;

      if (status === 'unfilled') {
        setAdStatus('unfilled');
        if (!unfilledNotified.current) {
          unfilledNotified.current = true;
          onUnfilled?.();
        }
      } else if (status === 'filled' || hasIframe) {
        setAdStatus('filled');
        onFilled?.();
      }

      targetEl.querySelectorAll('a[href]').forEach((anchor) => {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'sponsored noopener noreferrer');
      });
    };

    const timer = setInterval(inspectAdUnit, 1000);
    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(inspectAdUnit);
      mutationObserver.observe(el, {
        attributes: true,
        attributeFilter: ['data-ad-status'],
        childList: true,
        subtree: true,
      });
    }

    return () => {
      clearInterval(timer);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [hasValidSlot, trimmedClient, trimmedSlot, slotType, onUnfilled, onFilled]);

  // Without a valid numeric AdSense unit slot ID & publisher ID, Google Auto Ads manages placements via <head>.
  if (!hasValidSlot || adStatus === 'unfilled') {
    return null;
  }

  let containerStyle = 'w-full max-w-5xl';
  let adFormat = 'auto';

  if (slotType === 'rectangle') {
    containerStyle = 'w-full max-w-[336px] mx-auto';
    adFormat = 'rectangle';
  } else if (slotType === 'sidebar') {
    containerStyle = 'w-full max-w-[340px] mx-auto';
    adFormat = 'vertical';
  } else if (slotType === 'banner') {
    containerStyle = 'w-full max-w-4xl mx-auto';
    adFormat = 'horizontal';
  }

  return (
    <div
      className={`my-3 mx-auto text-center w-full overflow-hidden ${
        adStatus === 'filled' ? '' : 'min-h-0'
      } ${className}`}
    >
      {showLabel && adStatus === 'filled' && (
        <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 mb-1 px-2 max-w-5xl mx-auto text-left">
          <span>Advertisement</span>
        </div>
      )}

      <div className={`relative overflow-hidden max-w-full ${containerStyle}`}>
        <ins
          ref={adRef}
          className="adsbygoogle block w-full max-w-full text-center mx-auto"
          style={{ display: 'block' }}
          data-ad-client={trimmedClient}
          data-ad-slot={trimmedSlot}
          data-ad-format={adFormat}
          data-full-width-responsive={adFormat === 'auto' || adFormat === 'horizontal' ? 'true' : 'false'}
        />
      </div>
    </div>
  );
};
