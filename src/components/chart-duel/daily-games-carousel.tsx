import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowUpRight, ChevronLeft, ChevronRight, Gamepad2 } from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx } from '../../../hooks/useViewport';
import { trackFeatureUsed } from '../../../services/monitoring';
import type { DuelCategory } from '../../../services/supabase';

const CAROUSEL_API_BASE = 'https://kytheros.app/carousel/games';
const CAROUSEL_TRUSTED_ORIGIN = 'https://kytheros.app';

function isTrustedCarouselGoUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.origin === CAROUSEL_TRUSTED_ORIGIN &&
      (parsed.pathname === '/carousel/go' || parsed.pathname.startsWith('/carousel/go/'))
    );
  } catch {
    return false;
  }
}

function isHttpsUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

// Chart Duel's listing metadata in the Kytheros daily-games carousel network
const CHART_DUEL_CAROUSEL_PARAMS = {
  game: 'Chart Duel',
  link: 'https://chartduelgame.com/?utm_source=kytheros',
  image: 'https://chartduelgame.com/carousel-card.png',
  description: 'Listen to 30s song previews & guess which track is more popular',
} as const;

export interface CarouselGameItem {
  id: string;
  name: string;
  kicker: string;
  url: string;
  image: string;
}

interface CarouselApiPayload {
  games?: unknown;
}

function buildCarouselRequestUrl(): string {
  const params = new URLSearchParams({
    game: CHART_DUEL_CAROUSEL_PARAMS.game,
    link: CHART_DUEL_CAROUSEL_PARAMS.link,
    image: CHART_DUEL_CAROUSEL_PARAMS.image,
    description: CHART_DUEL_CAROUSEL_PARAMS.description,
  });
  return `${CAROUSEL_API_BASE}?${params.toString()}`;
}

function isOwnGame(item: { id: string; name: string; url: string }): boolean {
  const normId = item.id.trim().toLowerCase();
  const normName = item.name.trim().toLowerCase();
  const normUrl = item.url.trim().toLowerCase();
  return (
    normId === 'chart-duel' ||
    normId === 'chartduel' ||
    normName === 'chart duel' ||
    normUrl.includes('to=chart-duel') ||
    normUrl.includes('chartduelgame.com')
  );
}

function parseCarouselGames(payload: unknown): CarouselGameItem[] {
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as CarouselApiPayload).games)
      ? ((payload as CarouselApiPayload).games as unknown[])
      : [];

  const parsed: CarouselGameItem[] = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const kicker =
      typeof obj.kicker === 'string'
        ? obj.kicker.trim()
        : typeof obj.description === 'string'
          ? obj.description.trim()
          : '';
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    const image = typeof obj.image === 'string' ? obj.image.trim() : '';

    if (!name || !url || !image) continue;
    // Only trust exact Kytheros click-tracking redirect URLs and valid HTTPS card artwork
    if (!isTrustedCarouselGoUrl(url)) continue;
    if (!isHttpsUrl(image)) continue;

    const item: CarouselGameItem = {
      id: id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      kicker,
      url,
      image,
    };

    if (isOwnGame(item)) continue;
    parsed.push(item);
  }

  return parsed;
}

interface DailyGamesCarouselProps {
  visible: boolean;
  category: DuelCategory;
  refreshKey: string;
  desktopScale?: number;
}

export function DailyGamesCarousel({
  visible,
  category,
  refreshKey,
  desktopScale,
}: DailyGamesCarouselProps) {
  const { t } = useI18n();
  const [games, setGames] = useState<CarouselGameItem[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const webTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const isDesktop = typeof desktopScale === 'number';

  const updateScrollBounds = useCallback(() => {
    const el = webTrackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  // Fetch dynamically every time the Daily Duel results screen opens (never cached)
  useEffect(() => {
    if (!visible) return;

    const controller = new AbortController();
    let active = true;

    async function loadGames() {
      try {
        const res = await fetch(buildCarouselRequestUrl(), {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          if (active) setGames([]);
          return;
        }
        const json: unknown = await res.json();
        if (!active) return;
        setGames(parseCarouselGames(json));
      } catch {
        // Per network rules: fail silently and render nothing if the request fails
        if (active) setGames([]);
      }
    }

    void loadGames();

    return () => {
      active = false;
      controller.abort();
    };
  }, [visible, refreshKey]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || games.length === 0) return;
    const rafId = window.requestAnimationFrame(updateScrollBounds);
    window.addEventListener('resize', updateScrollBounds);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateScrollBounds);
    };
  }, [games.length, updateScrollBounds, visible]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handleMouseMove = (event: MouseEvent) => {
      const state = dragStateRef.current;
      const el = webTrackRef.current;
      if (!state.active || !el) return;
      const deltaX = event.clientX - state.startX;
      if (Math.abs(deltaX) > 6) {
        state.moved = true;
      }
      el.scrollLeft = state.startScrollLeft - deltaX;
      updateScrollBounds();
    };
    const handleMouseUp = () => {
      if (!dragStateRef.current.active) return;
      dragStateRef.current.active = false;
      const el = webTrackRef.current;
      if (el) {
        el.style.scrollSnapType = 'x mandatory';
        el.style.cursor = 'grab';
      }
      window.setTimeout(() => {
        dragStateRef.current.moved = false;
      }, 0);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [updateScrollBounds]);

  if (!visible || games.length === 0) {
    return null;
  }

  const cardWidth = isDesktop ? scalePx(154, desktopScale, 142, 168) : 144;
  const imageHeight = isDesktop ? scalePx(92, desktopScale, 84, 102) : 88;

  const handleScrollBy = (direction: -1 | 1) => {
    if (Platform.OS !== 'web' || !webTrackRef.current) return;
    const step = (cardWidth + 10) * (isDesktop ? 2 : 1);
    webTrackRef.current.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    });
  };

  const handleTrackMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !webTrackRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: event.clientX,
      startScrollLeft: webTrackRef.current.scrollLeft,
      moved: false,
    };
    webTrackRef.current.style.scrollSnapType = 'none';
    webTrackRef.current.style.cursor = 'grabbing';
  };

  const handleTrackClick = (game: CarouselGameItem) => {
    trackFeatureUsed('daily_carousel_click', {
      target_game: game.id,
      category,
    });
  };

  return (
    <View
      style={isDesktop ? { padding: scalePx(16, desktopScale, 14, 20), minWidth: 0 } : { minWidth: 0 }}
      className="w-full overflow-hidden rounded-2xl border border-emerald-400/30 bg-[#111827] p-3">
      {/* Header Row */}
      <View className="mb-2.5 flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <View className="h-6 w-6 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/15">
            <Gamepad2 size={isDesktop ? scalePx(14, desktopScale, 13, 16) : 13} color="#34D399" />
          </View>
          <Text
            style={isDesktop ? { fontSize: scalePx(12, desktopScale, 11, 14) } : undefined}
            className="text-[11px] font-extrabold uppercase tracking-widest text-white"
            numberOfLines={1}>
            {t.results.moreDailyGamesTitle}
          </Text>
          <View className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5">
            <Text
              style={isDesktop ? { fontSize: scalePx(10, desktopScale, 9, 11) } : undefined}
              className="text-[9px] font-black uppercase tracking-wider text-emerald-300">
              {t.results.moreDailyGamesBadge}
            </Text>
          </View>
        </View>

        {/* Manual scroll buttons on all web viewports (never auto-scrolling) */}
        {Platform.OS === 'web' && games.length > 2 ? (
          <View className="flex-row items-center gap-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.results.moreDailyGamesPrevA11y}
              disabled={!canScrollLeft}
              onPress={() => handleScrollBy(-1)}
              className={`h-7 w-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:border-emerald-400/50 hover:bg-[#162033] active:scale-95 ${
                canScrollLeft ? '' : 'opacity-35'
              }`}>
              <ChevronLeft size={14} color="#CBD5E1" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.results.moreDailyGamesNextA11y}
              disabled={!canScrollRight}
              onPress={() => handleScrollBy(1)}
              className={`h-7 w-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:border-emerald-400/50 hover:bg-[#162033] active:scale-95 ${
                canScrollRight ? '' : 'opacity-35'
              }`}>
              <ChevronRight size={14} color="#CBD5E1" />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Single Horizontal Snap Row */}
      {Platform.OS === 'web' ? (
        <div
          ref={webTrackRef}
          className="cd-carousel-track"
          onScroll={updateScrollBounds}
          onMouseDown={handleTrackMouseDown}
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: '10px',
            overflowX: 'auto',
            overflowY: 'hidden',
            scrollSnapType: 'x mandatory',
            WebkitOverflowScrolling: 'touch',
            overscrollBehaviorX: 'contain',
            touchAction: 'pan-x pan-y',
            cursor: 'grab',
            userSelect: 'none',
            paddingBottom: '6px',
            width: '100%',
            minWidth: 0,
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}>
          {games.map((item) => {
            const imgFailed = Boolean(failedImages[item.id]);
            return (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                aria-label={t.results.moreDailyGamesOpenA11y(item.name)}
                onClick={(event) => {
                  if (dragStateRef.current.moved) {
                    event.preventDefault();
                    return;
                  }
                  handleTrackClick(item);
                }}
                className="cd-carousel-card"
                style={{
                  width: `${cardWidth}px`,
                  minWidth: `${cardWidth}px`,
                  maxWidth: `${cardWidth}px`,
                  flexShrink: 0,
                  scrollSnapAlign: 'start',
                  display: 'flex',
                  flexDirection: 'column',
                  textDecoration: 'none',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  border: '1px solid #1E293B',
                  backgroundColor: '#090D16',
                  boxSizing: 'border-box',
                }}>
                {/* Game Thumbnail */}
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: `${imageHeight}px`,
                    backgroundColor: '#060A14',
                    overflow: 'hidden',
                  }}>
                  {!imgFailed ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background:
                          'linear-gradient(135deg, rgba(16,185,129,0.22), rgba(139,92,246,0.22))',
                        color: '#E2E8F0',
                        fontWeight: 900,
                        fontSize: '20px',
                      }}>
                      {item.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(180deg, rgba(9,13,22,0) 55%, rgba(9,13,22,0.82) 100%)',
                      pointerEvents: 'none',
                    }}
                  />
                  <div
                    className="cd-carousel-arrow"
                    style={{
                      position: 'absolute',
                      top: '6px',
                      right: '6px',
                      width: '22px',
                      height: '22px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(9,13,22,0.78)',
                      border: '1px solid rgba(255,255,255,0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <ArrowUpRight size={12} color="#6EE7B7" />
                  </div>
                </div>

                {/* Card Copy & Play Micro-CTA */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    flex: 1,
                    padding: '9px 10px 10px',
                    gap: '6px',
                  }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div
                      style={{
                        color: '#F8FAFC',
                        fontSize: isDesktop ? `${scalePx(13, desktopScale, 12, 14)}px` : '13px',
                        fontWeight: 800,
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                      {item.name}
                    </div>
                    {item.kicker ? (
                      <div
                        style={{
                          color: '#94A3B8',
                          fontSize: isDesktop ? `${scalePx(11, desktopScale, 10.5, 12)}px` : '11px',
                          fontWeight: 500,
                          lineHeight: 1.32,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}>
                        {item.kicker}
                      </div>
                    ) : null}
                  </div>

                  <div
                    className="cd-carousel-cta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      color: '#34D399',
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                    }}>
                    <span>{t.results.moreDailyGamesPlayCta}</span>
                    <ArrowUpRight size={11} color="#34D399" />
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + 10}
          decelerationRate="fast"
          contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
          {games.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="link"
              accessibilityLabel={t.results.moreDailyGamesOpenA11y(item.name)}
              onPress={() => {
                handleTrackClick(item);
                void Linking.openURL(item.url);
              }}
              style={{ width: cardWidth }}
              className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#090D16] active:scale-[0.98]">
              <Image
                source={{ uri: item.image }}
                style={{ width: cardWidth, height: imageHeight }}
                resizeMode="cover"
              />
              <View className="flex-1 justify-between gap-1.5 p-2.5">
                <View className="gap-0.5">
                  <Text className="text-xs font-extrabold text-white" numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.kicker ? (
                    <Text className="text-[11px] leading-4 text-slate-400" numberOfLines={2}>
                      {item.kicker}
                    </Text>
                  ) : null}
                </View>
                <View className="flex-row items-center gap-1">
                  <Text className="text-[11px] font-extrabold text-emerald-400">
                    {t.results.moreDailyGamesPlayCta}
                  </Text>
                  <ArrowUpRight size={11} color="#34D399" />
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
