import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Link, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Heart,
  HelpCircle,
  Infinity as InfinityIcon,
  MessageSquare,
  Play,
  QrCode,
  Swords,
  Trophy,
  Users,
} from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { HowToPlayModal } from '@/components/chart-duel/how-to-play-modal';
import { LanguageSelector } from '@/components/chart-duel/language-selector';
import { RankHistoryChart } from '@/components/chart-duel/rank-history-chart';
import { ScrollDownIndicator } from '@/components/chart-duel/scroll-down-indicator';
import { SocialLinksBar } from '@/components/chart-duel/social-links-bar';
import { useI18n } from '@/i18n';
import { useMidnightCountdown } from '../../hooks/useMidnightCountdown';
import { scalePx, useViewport } from '../../hooks/useViewport';
import { trackFeatureUsed } from '../../services/monitoring';
import {
  clearAllDailyDuelStates,
  getActivePlayStreak,
  loadActiveChartRunState,
  loadAllDailyDuelStates,
  loadChartRunStats,
  loadDailyRankHistory,
  resetDailyPlaysAndOnboarding,
  type ActivePlayStreak,
  type DailyRankHistory,
  type PersistedDailyDuelState,
} from '../../services/storage';
import {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  getLocalIsoDate,
  type DuelCategory,
} from '../../services/supabase';

const headerLogo = require('../../assets/images/header-logo.png');

interface ChartRunModeCardProps {
  badgeLabel: string;
  highScoreLabel: string;
  title: string;
  description: string;
  playCtaLabel: string;
  desktopScale?: number;
}

function ChartRunModeCard({
  badgeLabel,
  highScoreLabel,
  title,
  description,
  playCtaLabel,
  desktopScale,
}: ChartRunModeCardProps) {
  if (typeof desktopScale === 'number') {
    const iconBoxSize = scalePx(42, desktopScale, 36, 50);
    const iconSize = scalePx(20, desktopScale, 17, 24);

    return (
      <View
        style={{
          flexGrow: 1,
          flexShrink: 0,
          flexBasis: 'auto',
          padding: scalePx(22, desktopScale, 18, 28),
          gap: scalePx(16, desktopScale, 12, 20),
        }}
        className="justify-between rounded-3xl border border-violet-500/45 bg-[#111827]/95 shadow-2xl">
        <View style={{ gap: scalePx(10, desktopScale, 8, 14) }}>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1">
              <InfinityIcon size={scalePx(14, desktopScale, 12, 16)} color="#C4B5FD" />
              <Text
                style={{ fontSize: scalePx(12, desktopScale, 11, 13) }}
                className="font-extrabold uppercase tracking-widest text-violet-200">
                {badgeLabel}
              </Text>
            </View>

            <View className="flex-row items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1">
              <Trophy size={scalePx(14, desktopScale, 12, 16)} color="#FBBF24" />
              <Text
                style={{
                  fontSize: scalePx(12, desktopScale, 11, 14),
                  fontVariant: ['tabular-nums'],
                }}
                className="font-extrabold text-amber-200">
                {highScoreLabel}
              </Text>
            </View>
          </View>

          <View className="flex-row items-start justify-between gap-3">
            <View className="min-w-0 flex-1">
              <Text
                style={{
                  fontSize: scalePx(21, desktopScale, 18, 25),
                  lineHeight: scalePx(26, desktopScale, 22, 31),
                }}
                className="font-black text-white">
                {title}
              </Text>
              <Text
                style={{
                  fontSize: scalePx(14, desktopScale, 13, 16),
                  lineHeight: scalePx(20, desktopScale, 18, 23),
                  marginTop: scalePx(6, desktopScale, 4, 8),
                }}
                className="text-slate-300">
                {description}
              </Text>
            </View>

            <View
              style={{ height: iconBoxSize, width: iconBoxSize }}
              className="shrink-0 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15">
              <Heart size={iconSize} color="#FB7185" fill="#F43F5E" />
            </View>
          </View>
        </View>

        <Link href="/chart-run" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playCtaLabel}
            style={{
              paddingVertical: scalePx(14, desktopScale, 12, 17),
              paddingHorizontal: scalePx(20, desktopScale, 16, 24),
            }}
            className="w-full shrink-0 flex-row items-center justify-center gap-2.5 rounded-2xl border-b-4 border-violet-800 bg-violet-500 shadow-lg active:scale-[0.99] hover:bg-violet-400">
            <Play size={scalePx(17, desktopScale, 15, 20)} color="#FFFFFF" fill="#FFFFFF" />
            <Text
              style={{ fontSize: scalePx(16, desktopScale, 14, 18) }}
              className="font-black tracking-wide text-white"
              numberOfLines={1}>
              {playCtaLabel}
            </Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  return (
    <View className="rounded-3xl border border-violet-500/45 bg-[#111827] p-5 shadow-lg">
      <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1">
          <InfinityIcon size={12} color="#C4B5FD" />
          <Text className="text-[11px] font-extrabold uppercase tracking-widest text-violet-200">
            {badgeLabel}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1">
          <Trophy size={12} color="#FBBF24" />
          <Text
            style={{ fontVariant: ['tabular-nums'] }}
            className="text-xs font-extrabold text-amber-200">
            {highScoreLabel}
          </Text>
        </View>
      </View>

      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-black text-white">{title}</Text>
          <Text className="mt-1.5 text-sm leading-5 text-slate-300">{description}</Text>
        </View>

        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15">
          <Heart size={19} color="#FB7185" fill="#F43F5E" />
        </View>
      </View>

      <Link href="/chart-run" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playCtaLabel}
          className="mt-4 flex-row items-center justify-center gap-2 rounded-2xl border-b-4 border-violet-800 bg-violet-500 py-3.5 shadow-md active:scale-[0.98] hover:bg-violet-400">
          <Play size={17} color="#FFFFFF" fill="#FFFFFF" />
          <Text className="text-base font-black tracking-wide text-white">{playCtaLabel}</Text>
        </Pressable>
      </Link>
    </View>
  );
}

interface FriendDuelModeCardProps {
  badgeLabel: string;
  playersBadgeLabel: string;
  title: string;
  description: string;
  hostCtaLabel: string;
  joinCtaLabel: string;
  desktopScale?: number;
}

function FriendDuelModeCard({
  badgeLabel,
  playersBadgeLabel,
  title,
  description,
  hostCtaLabel,
  joinCtaLabel,
  desktopScale,
}: FriendDuelModeCardProps) {
  if (typeof desktopScale === 'number') {
    const iconBoxSize = scalePx(42, desktopScale, 36, 50);
    const iconSize = scalePx(20, desktopScale, 17, 24);

    return (
      <View
        style={{
          flexGrow: 1,
          flexShrink: 0,
          flexBasis: 'auto',
          padding: scalePx(22, desktopScale, 18, 28),
          gap: scalePx(16, desktopScale, 12, 20),
        }}
        className="justify-between rounded-3xl border border-cyan-500/45 bg-[#111827]/95 shadow-2xl">
        <View style={{ gap: scalePx(10, desktopScale, 8, 14) }}>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1">
              <QrCode size={scalePx(14, desktopScale, 12, 16)} color="#67E8F9" />
              <Text
                style={{ fontSize: scalePx(12, desktopScale, 11, 13) }}
                className="font-extrabold uppercase tracking-widest text-cyan-200">
                {badgeLabel}
              </Text>
            </View>

            <View className="flex-row items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1">
              <Users size={scalePx(13, desktopScale, 12, 15)} color="#4ADE80" />
              <Text
                style={{ fontSize: scalePx(12, desktopScale, 11, 14) }}
                className="font-extrabold text-emerald-200">
                {playersBadgeLabel}
              </Text>
            </View>
          </View>

          <View className="flex-row items-start justify-between gap-3">
            <View className="min-w-0 flex-1">
              <Text
                style={{
                  fontSize: scalePx(21, desktopScale, 18, 25),
                  lineHeight: scalePx(26, desktopScale, 22, 31),
                }}
                className="font-black text-white">
                {title}
              </Text>
              <Text
                style={{
                  fontSize: scalePx(14, desktopScale, 13, 16),
                  lineHeight: scalePx(20, desktopScale, 18, 23),
                  marginTop: scalePx(6, desktopScale, 4, 8),
                }}
                className="text-slate-300">
                {description}
              </Text>
            </View>

            <View
              style={{ height: iconBoxSize, width: iconBoxSize }}
              className="shrink-0 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15">
              <Swords size={iconSize} color="#67E8F9" />
            </View>
          </View>
        </View>

        <View className="flex-row items-center gap-2.5">
          <Link href={{ pathname: '/friend-duel', params: { mode: 'host' } }} asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hostCtaLabel}
              style={{
                paddingVertical: scalePx(14, desktopScale, 12, 17),
                paddingHorizontal: scalePx(18, desktopScale, 14, 22),
              }}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border-b-4 border-cyan-700 bg-cyan-400 shadow-lg active:scale-[0.99] hover:bg-cyan-300">
              <Play size={scalePx(17, desktopScale, 15, 20)} color="#042F2E" fill="#042F2E" />
              <Text
                style={{ fontSize: scalePx(16, desktopScale, 14, 18) }}
                className="font-black tracking-wide text-[#042F2E]"
                numberOfLines={1}>
                {hostCtaLabel}
              </Text>
            </Pressable>
          </Link>

          <Link href="/friend-duel" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={joinCtaLabel}
              style={{
                paddingVertical: scalePx(14, desktopScale, 12, 17),
                paddingHorizontal: scalePx(14, desktopScale, 12, 18),
              }}
              className="shrink-0 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25">
              <Text
                style={{ fontSize: scalePx(14, desktopScale, 12, 16) }}
                className="font-extrabold text-cyan-200"
                numberOfLines={1}>
                {joinCtaLabel}
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>
    );
  }

  return (
    <View className="rounded-3xl border border-cyan-500/45 bg-[#111827] p-5 shadow-lg">
      <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1">
          <QrCode size={12} color="#67E8F9" />
          <Text className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-200">
            {badgeLabel}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1">
          <Users size={12} color="#4ADE80" />
          <Text className="text-xs font-extrabold text-emerald-200">{playersBadgeLabel}</Text>
        </View>
      </View>

      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-black text-white">{title}</Text>
          <Text className="mt-1.5 text-sm leading-5 text-slate-300">{description}</Text>
        </View>

        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15">
          <Swords size={19} color="#67E8F9" />
        </View>
      </View>

      <View className="mt-4 flex-row items-center gap-2.5">
        <Link href={{ pathname: '/friend-duel', params: { mode: 'host' } }} asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hostCtaLabel}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border-b-4 border-cyan-700 bg-cyan-400 py-3.5 shadow-md active:scale-[0.98] hover:bg-cyan-300">
            <Play size={17} color="#042F2E" fill="#042F2E" />
            <Text className="text-base font-black tracking-wide text-[#042F2E]">
              {hostCtaLabel}
            </Text>
          </Pressable>
        </Link>

        <Link href="/friend-duel" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={joinCtaLabel}
            className="shrink-0 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-3.5 hover:bg-cyan-500/25">
            <Text className="text-sm font-extrabold text-cyan-200">{joinCtaLabel}</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

const CATEGORY_BADGE_STYLES: Record<
  DuelCategory,
  { pill: string; dot: string; text: string; activeTab: string; activeTabText: string }
> = {
  general: {
    pill: 'border-emerald-400/35 bg-emerald-500/15',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
    activeTab: 'border-emerald-400/60 bg-emerald-500/20',
    activeTabText: 'text-emerald-200',
  },
  pop: {
    pill: 'border-pink-400/35 bg-pink-500/15',
    dot: 'bg-pink-400',
    text: 'text-pink-300',
    activeTab: 'border-pink-400/60 bg-pink-500/20',
    activeTabText: 'text-pink-200',
  },
  rap: {
    pill: 'border-amber-400/35 bg-amber-500/15',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
    activeTab: 'border-amber-400/60 bg-amber-500/20',
    activeTabText: 'text-amber-200',
  },
  rock: {
    pill: 'border-sky-400/35 bg-sky-500/15',
    dot: 'bg-sky-400',
    text: 'text-sky-300',
    activeTab: 'border-sky-400/60 bg-sky-500/20',
    activeTabText: 'text-sky-200',
  },
};

export default function HomeScreen() {
  const { t, formatNumber, formatIsoDate } = useI18n();
  const { isDesktop, isReady, scale, stageMaxWidth } = useViewport();
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  const [selectedCategory, setSelectedCategory] = useState<DuelCategory>(DEFAULT_CATEGORY);
  // Defer reading local calendar date on web until post-hydration effect so static SSR HTML
  // (built on a different day/timezone) always matches the client hydration pass (CHART-DUEL-8).
  const [todayDate, setTodayDate] = useState<string | null>(() =>
    Platform.OS === 'web' ? null : getLocalIsoDate()
  );
  const [savedRuns, setSavedRuns] = useState<
    Record<DuelCategory, PersistedDailyDuelState | null>
  >(() => ({
    general: null,
    pop: null,
    rap: null,
    rock: null,
  }));
  const [chartRunHighScore, setChartRunHighScore] = useState(0);
  const [isChartRunInProgress, setIsChartRunInProgress] = useState(false);
  const [playStreak, setPlayStreak] = useState<ActivePlayStreak>({
    streakDays: 0,
    playedToday: false,
  });
  const [dailyRankHistory, setDailyRankHistory] = useState<DailyRankHistory>({
    counts: { S: 0, A: 0, B: 0, C: 0, D: 0, F: 0 },
    totalCompleted: 0,
  });
  const [showHelp, setShowHelp] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [scrollHintState, setScrollHintState] = useState<{ isDesktop: boolean; show: boolean }>({
    isDesktop: false,
    show: false,
  });
  const showScrollHint = scrollHintState.isDesktop === isDesktop && scrollHintState.show;
  const homeScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const scrollMetricsRef = useRef({ layoutHeight: 0, contentHeight: 0, offsetY: 0 });

  const syncScrollViewIndicator = useCallback(() => {
    const { layoutHeight, contentHeight, offsetY } = scrollMetricsRef.current;
    if (layoutHeight <= 0 || contentHeight <= 0) {
      setScrollHintState({ isDesktop, show: false });
      return;
    }
    const canScrollMore =
      contentHeight > layoutHeight + 24 && offsetY + layoutHeight < contentHeight - 36;
    setScrollHintState({ isDesktop, show: canScrollMore });
  }, [isDesktop]);

  const handleHomeScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollMetricsRef.current.offsetY = event.nativeEvent.contentOffset.y;
      scrollMetricsRef.current.layoutHeight = event.nativeEvent.layoutMeasurement.height;
      scrollMetricsRef.current.contentHeight = event.nativeEvent.contentSize.height;
      syncScrollViewIndicator();
    },
    [syncScrollViewIndicator]
  );

  // On mobile web, the document body scrolls rather than an inner ScrollView.
  useEffect(() => {
    if (Platform.OS !== 'web' || isDesktop || typeof window === 'undefined') {
      return;
    }
    const checkDocumentScroll = () => {
      const doc = document.documentElement;
      const scrollHeight = Math.max(doc.scrollHeight, document.body?.scrollHeight ?? 0);
      const viewportHeight = window.innerHeight;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const canScrollMore =
        scrollHeight > viewportHeight + 24 && scrollTop + viewportHeight < scrollHeight - 36;
      setScrollHintState({ isDesktop: false, show: canScrollMore });
    };

    const rafId = window.requestAnimationFrame(checkDocumentScroll);
    window.addEventListener('scroll', checkDocumentScroll, { passive: true });
    window.addEventListener('resize', checkDocumentScroll);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkDocumentScroll) : null;
    if (resizeObserver && document.body) {
      resizeObserver.observe(document.body);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', checkDocumentScroll);
      window.removeEventListener('resize', checkDocumentScroll);
      resizeObserver?.disconnect();
    };
  }, [isDesktop]);

  const handleScrollDownPress = useCallback(() => {
    if (Platform.OS === 'web' && !isDesktop && typeof window !== 'undefined') {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.55), behavior: 'smooth' });
      return;
    }
    const nextY = scrollMetricsRef.current.offsetY + 260;
    homeScrollRef.current?.scrollTo({ y: nextY, animated: true });
  }, [isDesktop]);

  const handleMidnightRollover = useCallback((nextIsoDate: string) => {
    setTodayDate(nextIsoDate);
    setSavedRuns(loadAllDailyDuelStates(nextIsoDate));
    setPlayStreak(getActivePlayStreak(nextIsoDate));
    setDailyRankHistory(loadDailyRankHistory());
  }, []);

  const midnightCountdown = useMidnightCountdown(true, handleMidnightRollover);

  useFocusEffect(
    useCallback(() => {
      const currentDate = getLocalIsoDate();
      if (__DEV__ && reset === '1') {
        clearAllDailyDuelStates(currentDate);
        resetDailyPlaysAndOnboarding();
        router.replace('/');
      }
      setTodayDate(currentDate);
      setSavedRuns(loadAllDailyDuelStates(currentDate));
      setPlayStreak(getActivePlayStreak(currentDate));
      setDailyRankHistory(loadDailyRankHistory());
      setChartRunHighScore(loadChartRunStats().highScore);
      const activeRun = loadActiveChartRunState();
      setIsChartRunInProgress(Boolean(activeRun && activeRun.hearts > 0 && activeRun.roundsPlayed > 0));
    }, [reset])
  );

  // Refresh displayed date and daily completion status when returning to an open tab after midnight
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    const syncDateOnResume = () => {
      if (document.visibilityState !== 'visible') return;
      const currentDate = getLocalIsoDate();
      setDailyRankHistory(loadDailyRankHistory());
      if (currentDate !== todayDate) {
        setTodayDate(currentDate);
        setSavedRuns(loadAllDailyDuelStates(currentDate));
        setPlayStreak(getActivePlayStreak(currentDate));
      }
    };

    document.addEventListener('visibilitychange', syncDateOnResume);
    window.addEventListener('focus', syncDateOnResume);
    return () => {
      document.removeEventListener('visibilitychange', syncDateOnResume);
      window.removeEventListener('focus', syncDateOnResume);
    };
  }, [todayDate]);

  const totalCards = 10;
  const formattedDate = todayDate ? formatIsoDate(todayDate) : '\u00A0';
  const selectedCategoryCopy = t.categories[selectedCategory];
  const selectedStyle = CATEGORY_BADGE_STYLES[selectedCategory];
  const savedRun = savedRuns[selectedCategory];
  const isDailyCompleted = Boolean(savedRun?.completed);
  const isDailyInProgress = Boolean(
    savedRun && !savedRun.completed && savedRun.results.length > 0
  );
  const completedCount = DUEL_CATEGORIES.filter((cat) => savedRuns[cat.id]?.completed).length;

  const primaryCtaLabel = isDailyCompleted
    ? t.home.inspectDuelCta(selectedCategoryCopy.label)
    : isDailyInProgress
      ? t.home.resumeDuelCta(selectedCategoryCopy.label)
      : t.home.playDuelCta(selectedCategoryCopy.label);
  const chartRunHighScoreLabel = t.home.infiniteHighScore(formatNumber(chartRunHighScore));
  const chartRunCtaLabel = isChartRunInProgress
    ? t.home.infiniteResumeCta
    : t.home.infinitePlayCta;

  if (isDesktop) {
    const logoSize = scalePx(72, scale, 58, 88);
    const headerButtonHeight = scalePx(44, scale, 40, 52);
    const gridGap = scalePx(24, scale, 16, 32);
    const sideGap = scalePx(18, scale, 14, 24);
    const heroPadding = scalePx(32, scale, 22, 42);

    return (
      <SafeAreaView className="relative flex-1 bg-transparent">
        <ScrollView
          ref={homeScrollRef}
          className="flex-1"
          onLayout={(event) => {
            scrollMetricsRef.current.layoutHeight = event.nativeEvent.layout.height;
            syncScrollViewIndicator();
          }}
          onContentSizeChange={(_w, h) => {
            scrollMetricsRef.current.contentHeight = h;
            syncScrollViewIndicator();
          }}
          onScroll={handleHomeScroll}
          scrollEventThrottle={60}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: scalePx(28, scale, 20, 48),
            paddingVertical: scalePx(24, scale, 18, 36),
          }}
          showsVerticalScrollIndicator={false}>
          <View
            style={{
              width: '100%',
              maxWidth: stageMaxWidth,
              alignSelf: 'center',
              flex: 1,
              justifyContent: 'space-between',
              gap: scalePx(24, scale, 18, 32),
            }}>
            {/* Desktop Header */}
            <View className="z-40 flex-row items-center justify-between gap-4">
              <View className="min-w-0 flex-1 flex-row items-center gap-4">
                <Image
                  source={headerLogo}
                  accessibilityLabel={t.home.logoA11y}
                  style={{ width: logoSize, height: logoSize, flexShrink: 0 }}
                  contentFit="contain"
                />

                <View className="min-w-0 flex-1">
                  <Text
                    style={{
                      fontSize: scalePx(36, scale, 28, 46),
                      lineHeight: scalePx(40, scale, 32, 50),
                    }}
                    className="font-black tracking-tight text-white"
                    numberOfLines={1}>
                    CHART DUEL
                  </Text>
                  <Text
                    style={{ fontSize: scalePx(15, scale, 13, 18) }}
                    className="mt-0.5 font-medium text-slate-400"
                    numberOfLines={1}>
                    {t.home.tagline}
                  </Text>
                </View>
              </View>

              <View className="z-50 flex-row items-center gap-3">
                <LanguageSelector />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.home.howToPlayA11y}
                  onPress={() => {
                    trackFeatureUsed('how_to_play_open');
                    setShowHelp(true);
                  }}
                  style={{
                    height: headerButtonHeight,
                    paddingHorizontal: scalePx(16, scale, 14, 20),
                  }}
                  className="flex-row items-center justify-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-600 hover:bg-[#1E293B]">
                  <HelpCircle size={scalePx(18, scale, 16, 21)} color="#CBD5E1" />
                  <Text
                    style={{ fontSize: scalePx(14, scale, 13, 16) }}
                    className="font-extrabold text-slate-200">
                    {t.howToPlay.title}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Desktop Bento Stage: Primary Daily Duel (Left) + Upcoming Modes & Feedback (Right) */}
            <View
              style={{ gap: gridGap }}
              className="my-auto flex-row items-stretch">
              {/* Primary Hero Card: Daily Duel — 4 Categories */}
              <View
                style={{
                  flex: 1.45,
                  padding: heroPadding,
                  gap: scalePx(20, scale, 16, 26),
                }}
                className="justify-between rounded-3xl border border-emerald-500/40 bg-[#111827]/95 shadow-2xl">
                <View style={{ gap: scalePx(12, scale, 10, 16) }}>
                  <View className="flex-row flex-wrap items-center justify-between gap-3">
                    <View
                      className={`flex-row items-center gap-2 rounded-full border px-4 py-1.5 ${selectedStyle.pill}`}>
                      <View className={`h-2.5 w-2.5 rounded-full ${selectedStyle.dot}`} />
                      <Text
                        style={{ fontSize: scalePx(13, scale, 12, 15) }}
                        className={`font-extrabold uppercase tracking-wider ${selectedStyle.text}`}>
                        {t.home.categoryBadge(selectedCategoryCopy.label)}
                      </Text>
                    </View>

                    <View
                      className={`flex-row items-center gap-1.5 rounded-full border px-3.5 py-1.5 ${
                        isDailyCompleted
                          ? 'border-emerald-400/35 bg-emerald-500/15'
                          : 'border-[#1E293B] bg-[#090D16]'
                      }`}>
                      {isDailyCompleted ? (
                        <CheckCircle2 size={scalePx(15, scale, 13, 17)} color="#4ADE80" />
                      ) : (
                        <Flame size={scalePx(15, scale, 13, 17)} color="#F59E0B" />
                      )}
                      <Text
                        style={{ fontSize: scalePx(13, scale, 12, 15) }}
                        className={`font-bold ${
                          isDailyCompleted ? 'text-emerald-200' : 'text-slate-300'
                        }`}>
                        {isDailyCompleted && savedRun
                          ? t.home.statusDone(formatNumber(savedRun.score))
                          : isDailyInProgress && savedRun
                            ? t.home.statusInProgress(savedRun.currentCardIndex + 1, totalCards)
                            : t.home.statusReady}
                      </Text>
                    </View>
                  </View>

                  <View style={{ marginTop: scalePx(4, scale, 2, 8) }}>
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="min-w-0 flex-1">
                        <Text
                          style={{
                            fontSize: scalePx(34, scale, 26, 44),
                            lineHeight: scalePx(40, scale, 31, 50),
                          }}
                          className="font-black text-white">
                          {t.home.dailyDuelTitle(selectedCategoryCopy.label)}
                        </Text>
                        <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1.5">
                          <View className="flex-row items-center gap-2">
                            <Calendar size={scalePx(16, scale, 14, 18)} color="#94A3B8" />
                            <Text
                              style={{ fontSize: scalePx(15, scale, 13, 17) }}
                              className="font-semibold text-slate-400">
                              {formattedDate}
                            </Text>
                          </View>
                          {completedCount > 0 && midnightCountdown ? (
                            <View className="flex-row items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5">
                              <Clock size={scalePx(13, scale, 12, 15)} color="#C4B5FD" />
                              <Text
                                style={{
                                  fontSize: scalePx(13, scale, 12, 15),
                                  fontVariant: ['tabular-nums'],
                                }}
                                className="font-mono font-bold text-violet-200">
                                {t.home.nextDuelCountdown(midnightCountdown)}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      {playStreak.streakDays > 0 ? (
                        <View
                          accessibilityLabel={t.home.streakDaysBadge(playStreak.streakDays)}
                          style={{
                            height: scalePx(42, scale, 36, 48),
                            minWidth: scalePx(42, scale, 36, 48),
                            paddingHorizontal: scalePx(10, scale, 8, 12),
                          }}
                          className={`shrink-0 flex-row items-center justify-center gap-0.5 rounded-full border ${
                            playStreak.playedToday
                              ? 'border-amber-400/60 bg-amber-500/15'
                              : 'border-orange-400/70 bg-orange-500/15'
                          }`}>
                          <Text style={{ fontSize: scalePx(15, scale, 13, 17) }}>🔥</Text>
                          <Text
                            style={{
                              fontSize: scalePx(15, scale, 13, 17),
                              fontVariant: ['tabular-nums'],
                            }}
                            className="font-black text-amber-200">
                            {playStreak.streakDays}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={{
                        fontSize: scalePx(17, scale, 15, 20),
                        lineHeight: scalePx(25, scale, 22, 29),
                        marginTop: scalePx(12, scale, 8, 16),
                      }}
                      className="text-slate-300">
                      {isDailyCompleted
                        ? t.home.completedDescription(selectedCategoryCopy.label)
                        : t.home.readyDescription(selectedCategoryCopy.subtitle)}
                    </Text>
                  </View>
                </View>

                {/* Category Switcher + Primary CTA */}
                <View style={{ gap: scalePx(18, scale, 14, 24) }}>
                  <View style={{ gap: scalePx(10, scale, 8, 12) }}>
                    <View className="flex-row items-center justify-between">
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-extrabold uppercase tracking-widest text-slate-400">
                        {t.home.chooseCategory}
                      </Text>
                      <Text
                        style={{ fontSize: scalePx(13, scale, 12, 15) }}
                        className={`font-bold ${
                          completedCount === DUEL_CATEGORIES.length
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }`}>
                        {t.home.playedToday(completedCount, DUEL_CATEGORIES.length)}
                      </Text>
                    </View>

                    <View className="flex-row gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] p-2">
                      {DUEL_CATEGORIES.map((cat) => {
                        const isSelected = cat.id === selectedCategory;
                        const catRun = savedRuns[cat.id];
                        const catDone = Boolean(catRun?.completed);
                        const catInProgress = Boolean(
                          catRun && !catRun.completed && catRun.results.length > 0
                        );
                        const catStyle = CATEGORY_BADGE_STYLES[cat.id];
                        const catLabel = t.categories[cat.id].label;

                        return (
                          <Pressable
                            key={cat.id}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: isSelected }}
                            accessibilityLabel={t.home.categoryTabA11y(catLabel, catDone)}
                            onPress={() => {
                              if (cat.id !== selectedCategory) {
                                trackFeatureUsed('category_switch', {
                                  category: cat.id,
                                  location: 'home',
                                });
                              }
                              setSelectedCategory(cat.id);
                            }}
                            style={{ paddingVertical: scalePx(14, scale, 11, 18) }}
                            className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border ${
                              isSelected
                                ? catStyle.activeTab
                                : 'border-transparent bg-transparent hover:bg-[#111827]'
                            }`}>
                            {catDone ? (
                              <CheckCircle2 size={scalePx(15, scale, 13, 17)} color="#4ADE80" />
                            ) : catInProgress ? (
                              <View className="h-2 w-2 rounded-full bg-amber-400" />
                            ) : null}
                            <Text
                              style={{ fontSize: scalePx(15, scale, 13, 18) }}
                              className={`font-extrabold ${
                                isSelected ? catStyle.activeTabText : 'text-slate-400'
                              }`}>
                              {catLabel}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <Link
                    href={{ pathname: '/daily', params: { category: selectedCategory } }}
                    asChild>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={primaryCtaLabel}
                      style={{
                        paddingVertical: scalePx(18, scale, 15, 22),
                        paddingHorizontal: scalePx(24, scale, 18, 30),
                      }}
                      className={`w-full shrink-0 flex-row items-center justify-center gap-3 rounded-2xl shadow-lg active:scale-[0.99] ${
                        isDailyCompleted
                          ? 'border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30'
                          : 'border-b-4 border-emerald-700 bg-[#22C55E] hover:bg-[#16A34A]'
                      }`}>
                      {isDailyCompleted ? (
                        <Eye size={scalePx(22, scale, 19, 26)} color="#7DD3FC" />
                      ) : (
                        <Play
                          size={scalePx(22, scale, 19, 26)}
                          color="#052E16"
                          fill="#052E16"
                        />
                      )}
                      <Text
                        style={{ fontSize: scalePx(20, scale, 17, 24) }}
                        className={`font-black tracking-wide ${
                          isDailyCompleted ? 'text-sky-200' : 'text-[#052E16]'
                        }`}>
                        {primaryCtaLabel}
                      </Text>
                    </Pressable>
                  </Link>

                  <RankHistoryChart
                    history={dailyRankHistory}
                    title={t.results.rankHistoryTitle}
                    totalLabel={t.results.rankHistoryTotal(dailyRankHistory.totalCompleted)}
                    yAxisLabel={t.results.rankHistoryYAxis}
                    emptyHint={t.results.rankHistoryEmptyHint}
                    compact
                    nested
                    collapsible
                    desktopScale={scale}
                  />
                </View>
              </View>

              {/* Right Column: Active Chart Run + Upcoming Mode + Feedback Banner */}
              <View style={{ flex: 1, gap: sideGap }} className="justify-between">
                <ChartRunModeCard
                  badgeLabel={t.home.infiniteBadge}
                  highScoreLabel={chartRunHighScoreLabel}
                  title={t.home.infiniteModeTitle}
                  description={t.home.infiniteModeDescription}
                  playCtaLabel={chartRunCtaLabel}
                  desktopScale={scale}
                />

                <FriendDuelModeCard
                  badgeLabel={t.home.friendDuelBadge}
                  playersBadgeLabel={t.home.friendDuelPlayersBadge}
                  title={t.home.qrModeTitle}
                  description={t.home.qrModeDescription}
                  hostCtaLabel={t.home.friendDuelHostCta}
                  joinCtaLabel={t.home.friendDuelJoinCta}
                  desktopScale={scale}
                />

                <SocialLinksBar screen="home" variant="banner" desktopScale={scale} />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.home.feedbackBannerA11y}
                  onPress={() => {
                    trackFeatureUsed('feedback_open', { screen: 'home' });
                    setShowFeedback(true);
                  }}
                  style={{
                    paddingHorizontal: scalePx(20, scale, 16, 26),
                    paddingVertical: scalePx(18, scale, 14, 22),
                  }}
                  className="flex-row items-center justify-between gap-3 rounded-3xl border border-[#1E293B] bg-[#111827]/95 hover:border-emerald-500/40 hover:bg-[#162033]">
                  <View className="flex-1 flex-row items-center gap-3.5">
                    <View
                      style={{
                        height: scalePx(44, scale, 38, 52),
                        width: scalePx(44, scale, 38, 52),
                      }}
                      className="items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/10">
                      <MessageSquare size={scalePx(20, scale, 17, 23)} color="#4ADE80" />
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text
                        style={{ fontSize: scalePx(16, scale, 14, 18) }}
                        className="font-extrabold text-white"
                        numberOfLines={1}>
                        {t.home.feedbackBannerTitle}
                      </Text>
                      <Text
                        style={{
                          fontSize: scalePx(13, scale, 12, 15),
                          lineHeight: scalePx(18, scale, 16, 21),
                        }}
                        className="mt-0.5 text-slate-400"
                        numberOfLines={2}>
                        {t.home.feedbackBannerSubtitle}
                      </Text>
                    </View>
                  </View>
                  <View className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5">
                    <Text
                      style={{ fontSize: scalePx(12, scale, 11, 14) }}
                      className="font-extrabold uppercase tracking-wider text-emerald-300">
                      {t.home.feedbackBannerAction}
                    </Text>
                  </View>
                </Pressable>
              </View>
            </View>

            {/* Desktop Footer */}
            <View className="flex-row flex-wrap items-center justify-center gap-2">
              <Link href="/privacy" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t.home.privacyLinkA11y}>
                  <Text
                    style={{ fontSize: scalePx(13, scale, 12, 15) }}
                    className="font-semibold text-slate-400 underline hover:text-emerald-300">
                    {t.home.privacyLinkLabel}
                  </Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>

        <ScrollDownIndicator
          visible={showScrollHint}
          onPress={handleScrollDownPress}
          positionMode="absolute"
          bottomOffset={16}
        />

        <HowToPlayModal visible={showHelp} onClose={() => setShowHelp(false)} />
        <FeedbackModal
          visible={showFeedback}
          onClose={() => setShowFeedback(false)}
          screen="home"
        />
      </SafeAreaView>
    );
  }

  const mobileBody = (
    <View className="flex-1 justify-between gap-6">
          <View className="gap-5">
            {/* Header */}
            <View className="z-40 flex-row items-center justify-between gap-2.5">
              <View className="min-w-0 flex-1 flex-row items-center gap-3">
                <Image
                  source={headerLogo}
                  accessibilityLabel={t.home.logoA11y}
                  style={{ width: 56, height: 56, flexShrink: 0 }}
                  contentFit="contain"
                />

                <View className="min-w-0 flex-1">
                  <Text
                    className="text-2xl font-black tracking-tight text-white"
                    numberOfLines={1}
                    adjustsFontSizeToFit>
                    CHART DUEL
                  </Text>
                  <Text className="text-xs font-medium text-slate-400" numberOfLines={2}>
                    {t.home.tagline}
                  </Text>
                </View>
              </View>

              <View className="z-50 flex-row items-center gap-2">
                <LanguageSelector />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.home.howToPlayA11y}
                  onPress={() => {
                    trackFeatureUsed('how_to_play_open');
                    setShowHelp(true);
                  }}
                  className="h-10 w-10 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]">
                  <HelpCircle size={18} color="#CBD5E1" />
                </Pressable>
              </View>
            </View>

            {/* Card 1 (Active): Daily Duel — 4 Categories */}
            <View className="rounded-3xl border border-emerald-500/40 bg-[#111827] p-5 shadow-lg">
              <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
                <View
                  className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1 ${selectedStyle.pill}`}>
                  <View className={`h-2 w-2 rounded-full ${selectedStyle.dot}`} />
                  <Text
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${selectedStyle.text}`}>
                    {t.home.categoryBadge(selectedCategoryCopy.label)}
                  </Text>
                </View>

                <View
                  className={`flex-row items-center gap-1 rounded-full border px-2.5 py-1 ${
                    isDailyCompleted
                      ? 'border-emerald-400/35 bg-emerald-500/15'
                      : 'border-[#1E293B] bg-[#090D16]'
                  }`}>
                  {isDailyCompleted ? (
                    <CheckCircle2 size={12} color="#4ADE80" />
                  ) : (
                    <Flame size={12} color="#F59E0B" />
                  )}
                  <Text
                    className={`text-[11px] font-bold ${
                      isDailyCompleted ? 'text-emerald-200' : 'text-slate-300'
                    }`}>
                    {isDailyCompleted && savedRun
                      ? t.home.statusDone(formatNumber(savedRun.score))
                      : isDailyInProgress && savedRun
                        ? t.home.statusInProgress(savedRun.currentCardIndex + 1, totalCards)
                        : t.home.statusReady}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-start justify-between gap-3">
                <View className="min-w-0 flex-1">
                  <Text className="text-xl font-black text-white">
                    {t.home.dailyDuelTitle(selectedCategoryCopy.label)}
                  </Text>
                  <View className="mt-1 flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
                    <View className="flex-row items-center gap-1.5">
                      <Calendar size={13} color="#94A3B8" />
                      <Text className="text-xs font-semibold text-slate-400">{formattedDate}</Text>
                    </View>
                    {completedCount > 0 && midnightCountdown ? (
                      <View className="flex-row items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2 py-0.5">
                        <Clock size={11} color="#C4B5FD" />
                        <Text
                          style={{ fontVariant: ['tabular-nums'] }}
                          className="font-mono text-[11px] font-bold text-violet-200">
                          {t.home.nextDuelCountdown(midnightCountdown)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {playStreak.streakDays > 0 ? (
                  <View
                    accessibilityLabel={t.home.streakDaysBadge(playStreak.streakDays)}
                    className={`h-9 min-w-[36px] shrink-0 flex-row items-center justify-center gap-0.5 rounded-full border px-2 ${
                      playStreak.playedToday
                        ? 'border-amber-400/60 bg-amber-500/15'
                        : 'border-orange-400/70 bg-orange-500/15'
                    }`}>
                    <Text className="text-xs">🔥</Text>
                    <Text
                      style={{ fontVariant: ['tabular-nums'] }}
                      className="text-xs font-black text-amber-200">
                      {playStreak.streakDays}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text className="mt-2 text-sm leading-5 text-slate-300">
                {isDailyCompleted
                  ? t.home.completedDescription(selectedCategoryCopy.label)
                  : t.home.readyDescription(selectedCategoryCopy.subtitle)}
              </Text>

              {/* Category Switcher */}
              <View className="mt-4 gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                    {t.home.chooseCategory}
                  </Text>
                  <Text
                    className={`text-[11px] font-bold ${
                      completedCount === DUEL_CATEGORIES.length
                        ? 'text-emerald-400'
                        : 'text-slate-400'
                    }`}>
                    {t.home.playedToday(completedCount, DUEL_CATEGORIES.length)}
                  </Text>
                </View>

                <View className="flex-row gap-1.5 rounded-2xl border border-[#1E293B] bg-[#090D16] p-1.5">
                  {DUEL_CATEGORIES.map((cat) => {
                    const isSelected = cat.id === selectedCategory;
                    const catRun = savedRuns[cat.id];
                    const catDone = Boolean(catRun?.completed);
                    const catInProgress = Boolean(
                      catRun && !catRun.completed && catRun.results.length > 0
                    );
                    const catStyle = CATEGORY_BADGE_STYLES[cat.id];
                    const catLabel = t.categories[cat.id].label;

                    return (
                      <Pressable
                        key={cat.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={t.home.categoryTabA11y(catLabel, catDone)}
                        onPress={() => {
                          if (cat.id !== selectedCategory) {
                            trackFeatureUsed('category_switch', {
                              category: cat.id,
                              location: 'home',
                            });
                          }
                          setSelectedCategory(cat.id);
                        }}
                        className={`flex-1 flex-row items-center justify-center gap-1 rounded-xl border py-2.5 ${
                          isSelected
                            ? catStyle.activeTab
                            : 'border-transparent bg-transparent hover:bg-[#111827]'
                        }`}>
                        {catDone ? (
                          <CheckCircle2 size={12} color="#4ADE80" />
                        ) : catInProgress ? (
                          <View className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        ) : null}
                        <Text
                          className={`text-xs font-extrabold ${
                            isSelected ? catStyle.activeTabText : 'text-slate-400'
                          }`}>
                          {catLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Link href={{ pathname: '/daily', params: { category: selectedCategory } }} asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={primaryCtaLabel}
                  className={`mt-4 flex-row items-center justify-center gap-2 rounded-2xl py-4 shadow-md active:scale-[0.98] ${
                    isDailyCompleted
                      ? 'border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30'
                      : 'bg-[#22C55E] hover:bg-[#16A34A]'
                  }`}>
                  {isDailyCompleted ? (
                    <Eye size={18} color="#7DD3FC" />
                  ) : (
                    <Play size={18} color="#052E16" fill="#052E16" />
                  )}
                  <Text
                    className={`text-base font-black tracking-wide ${
                      isDailyCompleted ? 'text-sky-200' : 'text-[#052E16]'
                    }`}>
                    {primaryCtaLabel}
                  </Text>
                </Pressable>
              </Link>

              <View className="mt-4">
                <RankHistoryChart
                  history={dailyRankHistory}
                  title={t.results.rankHistoryTitle}
                  totalLabel={t.results.rankHistoryTotal(dailyRankHistory.totalCompleted)}
                  yAxisLabel={t.results.rankHistoryYAxis}
                  emptyHint={t.results.rankHistoryEmptyHint}
                  compact
                  nested
                  collapsible
                />
              </View>
            </View>

            {/* Card 2 (Active): Chart Run - Infinite Survival */}
            <ChartRunModeCard
              badgeLabel={t.home.infiniteBadge}
              highScoreLabel={chartRunHighScoreLabel}
              title={t.home.infiniteModeTitle}
              description={t.home.infiniteModeDescription}
              playCtaLabel={chartRunCtaLabel}
            />

            {/* Card 3 (Active): Friend Duel - QR Party Mode */}
            <FriendDuelModeCard
              badgeLabel={t.home.friendDuelBadge}
              playersBadgeLabel={t.home.friendDuelPlayersBadge}
              title={t.home.qrModeTitle}
              description={t.home.qrModeDescription}
              hostCtaLabel={t.home.friendDuelHostCta}
              joinCtaLabel={t.home.friendDuelJoinCta}
            />
          </View>

          <View className="gap-3 pt-1">
            <SocialLinksBar screen="home" variant="card" />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.home.feedbackBannerA11y}
              onPress={() => {
                trackFeatureUsed('feedback_open', { screen: 'home' });
                setShowFeedback(true);
              }}
              className="flex-row items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#111827] px-4 py-3.5 hover:border-emerald-500/40 hover:bg-[#162033]">
              <View className="flex-1 flex-row items-center gap-3">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10">
                  <MessageSquare size={16} color="#4ADE80" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-extrabold text-white">
                    {t.home.feedbackBannerTitle}
                  </Text>
                  <Text className="text-xs text-slate-400">
                    {t.home.feedbackBannerSubtitle}
                  </Text>
                </View>
              </View>
              <View className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1">
                <Text className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  {t.home.feedbackBannerAction}
                </Text>
              </View>
            </Pressable>

            <View className="items-center gap-1.5">
              <Link href="/privacy" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t.home.privacyLinkA11y}>
                  <Text className="text-xs font-semibold text-slate-400 underline hover:text-emerald-300">
                    {t.home.privacyLinkLabel}
                  </Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>
  );

  return (
    <SafeAreaView
      className={
        Platform.OS === 'web' && !isReady
          ? 'flex-1 bg-[#090D16] cd-ssr-mobile'
          : 'flex-1 bg-[#090D16]'
      }>
      {Platform.OS === 'web' ? (
        <View className="flex-1 px-5 pt-6 pb-12">{mobileBody}</View>
      ) : (
        <ScrollView
          ref={homeScrollRef}
          className="flex-1"
          onLayout={(event) => {
            scrollMetricsRef.current.layoutHeight = event.nativeEvent.layout.height;
            syncScrollViewIndicator();
          }}
          onContentSizeChange={(_w, h) => {
            scrollMetricsRef.current.contentHeight = h;
            syncScrollViewIndicator();
          }}
          onScroll={handleHomeScroll}
          scrollEventThrottle={60}
          contentContainerClassName="flex-grow px-5 pt-6 pb-12"
          showsVerticalScrollIndicator={false}>
          {mobileBody}
        </ScrollView>
      )}

      <ScrollDownIndicator
        visible={showScrollHint}
        onPress={handleScrollDownPress}
        positionMode={Platform.OS === 'web' ? 'fixed' : 'absolute'}
        bottomOffset={16}
      />

      <HowToPlayModal visible={showHelp} onClose={() => setShowHelp(false)} />
      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        screen="home"
      />
    </SafeAreaView>
  );
}
