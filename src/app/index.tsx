import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useFocusEffect } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  Disc3,
  Flame,
  HelpCircle,
  Infinity as InfinityIcon,
  Lock,
  Play,
  QrCode,
  Sparkles,
} from 'lucide-react-native';

import { HowToPlayModal } from '@/components/chart-duel/how-to-play-modal';
import { loadDailyDuelState, type PersistedDailyDuelState } from '../../services/storage';
import {
  FALLBACK_DAILY_CLASH,
  fetchDailyClash,
  getLocalIsoDate,
  type DailyClash,
} from '../../services/supabase';

interface LockedModeCardProps {
  title: string;
  description: string;
  icon: 'qr' | 'infinite';
}

function LockedModeCard({ title, description, icon }: LockedModeCardProps) {
  return (
    <View className="rounded-3xl border border-[#1E293B] bg-[#111827] p-5 opacity-50">
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1">
          <Lock size={12} color="#94A3B8" />
          <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-300">
            COMING SOON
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

export default function HomeScreen() {
  const [clash, setClash] = useState<DailyClash>(FALLBACK_DAILY_CLASH);
  const [savedRun, setSavedRun] = useState<PersistedDailyDuelState | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 4000, easing: Easing.linear }),
      -1,
      false
    );
  }, [rotation]);

  const vinylSpinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const todayDate = getLocalIsoDate();

      async function loadHomeData() {
        const [{ clash: fetchedClash }, persisted] = await Promise.all([
          fetchDailyClash(todayDate),
          Promise.resolve(loadDailyDuelState(todayDate)),
        ]);
        if (!active) return;
        setClash(fetchedClash);
        setSavedRun(persisted);
      }

      loadHomeData();

      return () => {
        active = false;
      };
    }, [])
  );

  const totalCards = clash.matchups.length || 10;

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <ScrollView
        contentContainerClassName="flex-grow px-5 py-6"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 justify-between gap-6">
          <View className="gap-5">
            {/* Header */}
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-3.5">
                <View className="h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15">
                  <Animated.View style={vinylSpinStyle}>
                    <Disc3 size={26} color="#22C55E" />
                  </Animated.View>
                </View>

                <View className="flex-1">
                  <Text className="text-2xl font-black tracking-tight text-white">
                    CHART DUEL
                  </Text>
                  <Text className="text-xs font-medium text-slate-400">
                    The Daily Spotify Popularity Battle
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="How to play"
                onPress={() => setShowHelp(true)}
                className="h-10 w-10 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]">
                <HelpCircle size={18} color="#CBD5E1" />
              </Pressable>
            </View>

            {/* Card 1 (Active): Daily Duel — The Perfect 10 */}
            <View className="rounded-3xl border border-emerald-500/40 bg-[#111827] p-5 shadow-lg">
              <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
                <View className="flex-row items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1">
                  <Sparkles size={12} color="#4ADE80" />
                  <Text className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                    {clash.theme_title}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1 rounded-full border border-[#1E293B] bg-[#090D16] px-2.5 py-1">
                  <Flame size={12} color="#F59E0B" />
                  <Text className="text-[11px] font-bold text-slate-300">
                    {savedRun?.completed
                      ? `${savedRun.score.toLocaleString()} PTS`
                      : savedRun && savedRun.results.length > 0
                        ? `Card ${savedRun.currentCardIndex + 1}/${totalCards}`
                        : clash.play_date}
                  </Text>
                </View>
              </View>

              <Text className="text-xl font-black text-white">
                Daily Duel — The Perfect 10
              </Text>
              <Text className="mt-1.5 text-sm leading-5 text-slate-300">
                Beat 10 head-to-head track matchups in 5 seconds per card. Stack your combo up to
                1.5x for a 10,000-point run.
              </Text>

              <Link href="/daily" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Play Today's Deck"
                  className="mt-5 flex-row items-center justify-center gap-2 rounded-2xl bg-[#22C55E] py-4 shadow-md hover:bg-[#16A34A] active:scale-[0.98]">
                  <Play size={18} color="#052E16" fill="#052E16" />
                  <Text className="text-base font-black tracking-wide text-[#052E16]">
                    Play Today&apos;s Deck
                  </Text>
                </Pressable>
              </Link>
            </View>

            {/* Card 2 (Locked): QR Lobby Live Duel */}
            <LockedModeCard
              icon="qr"
              title="QR Lobby Live Duel"
              description="Scan a friend's room code to face off head-to-head on the exact same live track deck."
            />

            {/* Card 3 (Locked): Chart Run (Infinite Survival) */}
            <LockedModeCard
              icon="infinite"
              title="Chart Run (Infinite Survival)"
              description="Endless higher-or-lower streak challenge across global charts until your first miss."
            />
          </View>

          <Text className="text-center text-xs text-slate-500">
            10 daily matchups • 5.0s timer per card • Saved locally
          </Text>
        </View>
      </ScrollView>

      <HowToPlayModal visible={showHelp} onClose={() => setShowHelp(false)} />
    </SafeAreaView>
  );
}
