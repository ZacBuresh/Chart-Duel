import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx } from '../../../hooks/useViewport';
import { trackFeatureUsed } from '../../../services/monitoring';

export type SocialPlatform = 'instagram' | 'tiktok' | 'youtube';

interface SocialLinkDef {
  id: SocialPlatform;
  name: string;
  handle: string;
  url: string;
  accentColor: string;
  hoverClass: string;
}

const CHART_DUEL_SOCIALS: readonly SocialLinkDef[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@chartduelgame',
    url: 'https://www.instagram.com/chartduelgame/',
    accentColor: '#F472B6',
    hoverClass: 'cd-social-instagram',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: '@chart.duel',
    url: 'https://www.tiktok.com/@chart.duel',
    accentColor: '#22D3EE',
    hoverClass: 'cd-social-tiktok',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    handle: '@ChartDuelGame',
    url: 'https://www.youtube.com/@ChartDuelGame',
    accentColor: '#FB7185',
    hoverClass: 'cd-social-youtube',
  },
] as const;

function SocialBrandIcon({ platform, size, color }: { platform: SocialPlatform; size: number; color: string }) {
  if (Platform.OS !== 'web') {
    return <ArrowUpRight size={size} color={color} />;
  }

  switch (platform) {
    case 'instagram':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ flexShrink: 0, display: 'block' }}>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="17.5" cy="6.5" r="1.2" fill={color} stroke="none" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={color}
          aria-hidden="true"
          style={{ flexShrink: 0, display: 'block' }}>
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={color}
          aria-hidden="true"
          style={{ flexShrink: 0, display: 'block' }}>
          <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.54 15.57V8.43L15.82 12l-6.28 3.57z" />
        </svg>
      );
  }
}

interface SocialLinksBarProps {
  screen: 'home' | 'results';
  variant?: 'inline' | 'card' | 'banner';
  desktopScale?: number;
}

export function SocialLinksBar({
  screen,
  variant = 'card',
  desktopScale,
}: SocialLinksBarProps) {
  const { t } = useI18n();
  const isDesktop = typeof desktopScale === 'number';
  const iconSize = isDesktop ? scalePx(15, desktopScale, 14, 17) : 14;
  const labelSize = isDesktop ? scalePx(12, desktopScale, 11, 14) : 11;
  const headingSize = isDesktop ? scalePx(11, desktopScale, 10, 12) : 10;

  const handleTrack = (social: SocialLinkDef) => {
    trackFeatureUsed('social_link_click', {
      platform: social.id,
      screen,
    });
  };

  const renderItem = (social: SocialLinkDef) => {
    const a11yLabel = t.home.socialOpenA11y(social.name, social.handle);

    if (Platform.OS === 'web') {
      return (
        <a
          key={social.id}
          href={social.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={a11yLabel}
          onClick={() => handleTrack(social)}
          className={`cd-social-pill ${social.hoverClass}`}
          style={{
            flex: variant === 'card' ? '1 1 0%' : '0 0 auto',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding:
              variant === 'inline' || variant === 'banner'
                ? isDesktop
                  ? `${scalePx(7, desktopScale, 6, 9)}px ${scalePx(11, desktopScale, 9, 13)}px`
                  : '7px 10px'
                : isDesktop
                  ? `${scalePx(9, desktopScale, 8, 11)}px ${scalePx(10, desktopScale, 8, 12)}px`
                  : '8px 8px',
            borderRadius: '12px',
            border: '1px solid #1E293B',
            backgroundColor: '#090D16',
            color: '#E2E8F0',
            fontSize: `${labelSize}px`,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
            boxSizing: 'border-box',
          }}>
          <SocialBrandIcon platform={social.id} size={iconSize} color={social.accentColor} />
          <span>{social.name}</span>
        </a>
      );
    }

    return (
      <Pressable
        key={social.id}
        accessibilityRole="link"
        accessibilityLabel={a11yLabel}
        onPress={() => {
          handleTrack(social);
          void Linking.openURL(social.url);
        }}
        className={`${
          variant === 'card' ? 'flex-1' : ''
        } flex-row items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#090D16] px-2.5 py-2 active:scale-95`}>
        <SocialBrandIcon platform={social.id} size={iconSize} color={social.accentColor} />
        <Text style={{ fontSize: labelSize }} className="font-extrabold text-slate-200">
          {social.name}
        </Text>
      </Pressable>
    );
  };

  if (variant === 'inline') {
    return (
      <View className="flex-row flex-wrap items-center justify-center gap-2">
        <Text
          style={{ fontSize: headingSize }}
          className="font-extrabold uppercase tracking-widest text-slate-500">
          {t.home.followChartDuelLabel}
        </Text>
        <View className="flex-row items-center gap-2">
          {CHART_DUEL_SOCIALS.map(renderItem)}
        </View>
      </View>
    );
  }

  if (variant === 'banner') {
    return (
      <View
        style={
          isDesktop
            ? {
                paddingHorizontal: scalePx(18, desktopScale, 14, 24),
                paddingVertical: scalePx(12, desktopScale, 10, 15),
              }
            : undefined
        }
        className="flex-row flex-wrap items-center justify-between gap-2.5 rounded-3xl border border-[#1E293B] bg-[#111827]/95 px-4 py-3">
        <Text
          style={{ fontSize: headingSize }}
          className="font-extrabold uppercase tracking-widest text-slate-400">
          {t.home.followChartDuelLabel}
        </Text>
        <View className="flex-row items-center gap-2">
          {CHART_DUEL_SOCIALS.map(renderItem)}
        </View>
      </View>
    );
  }

  return (
    <View
      style={isDesktop ? { padding: scalePx(14, desktopScale, 12, 16) } : undefined}
      className="rounded-2xl border border-[#1E293B] bg-[#111827] p-3">
      <Text
        style={{ fontSize: headingSize }}
        className="mb-2 text-center font-extrabold uppercase tracking-widest text-slate-400">
        {t.home.followChartDuelLabel}
      </Text>
      <View className="flex-row items-center gap-2">{CHART_DUEL_SOCIALS.map(renderItem)}</View>
    </View>
  );
}
