import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Link, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Calendar,
  CheckCircle2,
  Eye,
  Flame,
  HelpCircle,
  Infinity as InfinityIcon,
  Lock,
  MessageSquare,
  Play,
  QrCode,
} from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { HowToPlayModal } from '@/components/chart-duel/how-to-play-modal';
import { LanguageSelector } from '@/components/chart-duel/language-selector';
import { useI18n } from '@/i18n';
import { trackFeatureUsed } from '../../services/monitoring';
import {
  clearAllDailyDuelStates,
  loadAllDailyDuelStates,
  type PersistedDailyDuelState,
} from '../../services/storage';
import {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  getLocalIsoDate,
  type DuelCategory,
} from '../../services/supabase';

const appIcon = require('../../assets/images/icon.png');

interface LockedModeCardProps {
  badgeLabel: string;
  title: string;
  description: string;
  icon: 'qr' | 'infinite';
}

function LockedModeCard({ badgeLabel, title, description, icon }: LockedModeCardProps) {
  return (
    <View className="rounded-3xl border border-[#1E293B] bg-[#111827] p-5 opacity-50">
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1">
          <Lock size={12} color="#94A3B8" />
          <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-300">
            {badgeLabel}
          </Text>
        </View>

        <View className="h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/70">
          {icon === 'qr' ? (
            <QrCode size={18} color="#94A3B8" />
          ) : (
            <InfinityIcon size={18} color="#94A3B8" />
          )}
        </View>
      </View>

      <Text className="text-lg font-extrabold text-white">{title}</Text>
      <Text className="mt-1 text-sm leading-5 text-slate-400">{description}</Text>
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
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  const [selectedCategory, setSelectedCategory] = useState<DuelCategory>(DEFAULT_CATEGORY);
  const [todayDate, setTodayDate] = useState<string>(() => getLocalIsoDate());
  const [savedRuns, setSavedRuns] = useState<
    Record<DuelCategory, PersistedDailyDuelState | null>
  >(() => ({
    general: null,
    pop: null,
    rap: null,
    rock: null,
  }));
  const [showHelp, setShowHelp] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const currentDate = getLocalIsoDate();
      if (__DEV__ && reset === '1') {
        clearAllDailyDuelStates(currentDate);
        router.replace('/');
      }
      setTodayDate(currentDate);
      setSavedRuns(loadAllDailyDuelStates(currentDate));
    }, [reset])
  );

  const totalCards = 10;
  const formattedDate = formatIsoDate(todayDate);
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

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <ScrollView
        contentContainerClassName="flex-grow px-5 py-6"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 justify-between gap-6">
          <View className="gap-5">
            {/* Header */}
            <View className="z-40 flex-row items-center justify-between gap-2.5">
              <View className="min-w-0 flex-1 flex-row items-center gap-3">
                <View className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#090D16]">
                  <Image
                    source={appIcon}
                    accessibilityLabel="Chart Duel logo"
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                </View>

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

              <Text className="text-xl font-black text-white">
                {t.home.dailyDuelTitle(selectedCategoryCopy.label)}
              </Text>
              <View className="mt-1 flex-row items-center gap-1.5">
                <Calendar size={13} color="#94A3B8" />
                <Text className="text-xs font-semibold text-slate-400">{formattedDate}</Text>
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
            </View>

            {/* Card 2 (Locked): QR Lobby Live Duel */}
            <LockedModeCard
              icon="qr"
              badgeLabel={t.home.comingSoon}
              title={t.home.qrModeTitle}
              description={t.home.qrModeDescription}
            />

            {/* Card 3 (Locked): Chart Run (Infinite Survival) */}
            <LockedModeCard
              icon="infinite"
              badgeLabel={t.home.comingSoon}
              title={t.home.infiniteModeTitle}
              description={t.home.infiniteModeDescription}
            />
          </View>

          <View className="gap-3 pt-1">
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

            <Text className="text-center text-xs text-slate-500">{t.home.footerRules}</Text>
          </View>
        </View>
      </ScrollView>

      <HowToPlayModal visible={showHelp} onClose={() => setShowHelp(false)} />
      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        screen="home"
      />
    </SafeAreaView>
  );
}
