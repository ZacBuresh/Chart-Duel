import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, Calendar, Sparkles, Trophy, X, Zap } from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';

interface HowToPlayModalProps {
  visible: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ visible, onClose }: HowToPlayModalProps) {
  const { t } = useI18n();
  const { isDesktop, width, scale } = useViewport();

  if (isDesktop) {
    const modalMaxWidth = Math.min(width - 48, scalePx(680, scale, 560, 780));
    const iconBoxSize = scalePx(38, scale, 34, 44);

    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View className="flex-1 bg-black/75">
          <ScrollView
            contentContainerClassName="flex-grow items-center justify-center px-6 py-8"
            showsVerticalScrollIndicator={false}>
            <View
              style={{
                width: '100%',
                maxWidth: modalMaxWidth,
                padding: scalePx(32, scale, 24, 40),
              }}
              className="rounded-3xl border border-[#2A2E47] bg-[#141625] shadow-2xl">
              {/* Header */}
              <View className="mb-4 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2.5">
                  <Sparkles size={scalePx(24, scale, 20, 28)} color="#4ADE80" />
                  <Text
                    style={{ fontSize: scalePx(26, scale, 22, 32) }}
                    className="font-black text-white">
                    {t.howToPlay.title}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.howToPlay.closeA11y}
                  onPress={onClose}
                  className="rounded-full bg-white/10 p-2 hover:bg-white/20">
                  <X size={scalePx(20, scale, 18, 24)} color="#CBD5E1" />
                </Pressable>
              </View>

              {/* Core Premise */}
              <Text
                style={{
                  fontSize: scalePx(17, scale, 15, 20),
                  lineHeight: scalePx(25, scale, 22, 29),
                }}
                className="font-medium text-slate-200">
                {t.howToPlay.desktopSubtitle}
              </Text>

              {/* Side-by-Side HIGHER / LOWER Chips */}
              <View className="mt-5 flex-row gap-3.5">
                <View
                  style={{ padding: scalePx(18, scale, 14, 22) }}
                  className="flex-1 rounded-2xl border border-emerald-500/35 bg-emerald-500/12">
                  <View className="flex-row items-center gap-2">
                    <ArrowUp size={scalePx(18, scale, 16, 22)} color="#34D399" />
                    <Text
                      style={{ fontSize: scalePx(15, scale, 13, 18) }}
                      className="font-black uppercase tracking-wider text-emerald-300">
                      {t.howToPlay.higherTitle}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: scalePx(14, scale, 13, 16),
                      lineHeight: scalePx(20, scale, 18, 23),
                    }}
                    className="mt-1.5 text-slate-200">
                    {t.howToPlay.desktopHigherBody}
                  </Text>
                </View>

                <View
                  style={{ padding: scalePx(18, scale, 14, 22) }}
                  className="flex-1 rounded-2xl border border-rose-500/35 bg-rose-500/12">
                  <View className="flex-row items-center gap-2">
                    <ArrowDown size={scalePx(18, scale, 16, 22)} color="#FB7185" />
                    <Text
                      style={{ fontSize: scalePx(15, scale, 13, 18) }}
                      className="font-black uppercase tracking-wider text-rose-300">
                      {t.howToPlay.lowerTitle}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: scalePx(14, scale, 13, 16),
                      lineHeight: scalePx(20, scale, 18, 23),
                    }}
                    className="mt-1.5 text-slate-200">
                    {t.howToPlay.desktopLowerBody}
                  </Text>
                </View>
              </View>

              <Text
                style={{ fontSize: scalePx(13, scale, 12, 15) }}
                className="mt-3 text-center font-semibold text-slate-400">
                {t.howToPlay.tieNote}
              </Text>

              {/* Rule Rows */}
              <View className="mt-4 gap-3">
                <View
                  style={{
                    paddingHorizontal: scalePx(18, scale, 14, 22),
                    paddingVertical: scalePx(14, scale, 12, 18),
                  }}
                  className="flex-row items-center gap-3.5 rounded-2xl border border-white/8 bg-[#0E111E]">
                  <View
                    style={{ height: iconBoxSize, width: iconBoxSize }}
                    className="shrink-0 items-center justify-center rounded-xl bg-amber-500/15">
                    <Zap size={scalePx(19, scale, 17, 22)} color="#FBBF24" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontSize: scalePx(15, scale, 14, 17) }}
                      className="font-extrabold text-amber-300">
                      {t.howToPlay.speedTitle}
                    </Text>
                    <Text
                      style={{
                        fontSize: scalePx(14, scale, 13, 16),
                        lineHeight: scalePx(20, scale, 18, 23),
                      }}
                      className="mt-0.5 text-slate-300">
                      {t.howToPlay.speedBody}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    paddingHorizontal: scalePx(18, scale, 14, 22),
                    paddingVertical: scalePx(14, scale, 12, 18),
                  }}
                  className="flex-row items-center gap-3.5 rounded-2xl border border-white/8 bg-[#0E111E]">
                  <View
                    style={{ height: iconBoxSize, width: iconBoxSize }}
                    className="shrink-0 items-center justify-center rounded-xl bg-violet-500/15">
                    <Trophy size={scalePx(19, scale, 17, 22)} color="#C4B5FD" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontSize: scalePx(15, scale, 14, 17) }}
                      className="font-extrabold text-violet-300">
                      {t.howToPlay.scoreTitle}
                    </Text>
                    <Text
                      style={{
                        fontSize: scalePx(14, scale, 13, 16),
                        lineHeight: scalePx(20, scale, 18, 23),
                      }}
                      className="mt-0.5 text-slate-300">
                      {t.howToPlay.scoreBody}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    paddingHorizontal: scalePx(18, scale, 14, 22),
                    paddingVertical: scalePx(14, scale, 12, 18),
                  }}
                  className="flex-row items-center gap-3.5 rounded-2xl border border-white/8 bg-[#0E111E]">
                  <View
                    style={{ height: iconBoxSize, width: iconBoxSize }}
                    className="shrink-0 items-center justify-center rounded-xl bg-sky-500/15">
                    <Calendar size={scalePx(19, scale, 17, 22)} color="#7DD3FC" />
                  </View>
                  <View className="flex-1">
                    <Text
                      style={{ fontSize: scalePx(15, scale, 14, 17) }}
                      className="font-extrabold text-sky-300">
                      {t.howToPlay.dailyTitle}
                    </Text>
                    <Text
                      style={{
                        fontSize: scalePx(14, scale, 13, 16),
                        lineHeight: scalePx(20, scale, 18, 23),
                      }}
                      className="mt-0.5 text-slate-300">
                      {t.howToPlay.dailyBody}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Desktop Shortcuts Highlight */}
              <View className="mt-4 rounded-xl border border-[#1E293B] bg-[#090D16] px-4 py-2.5">
                <Text
                  style={{ fontSize: scalePx(13, scale, 12, 15) }}
                  className="text-center font-semibold text-slate-300">
                  {t.howToPlay.shortcutsHint}
                </Text>
              </View>

              {/* Primary CTA */}
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={{ paddingVertical: scalePx(16, scale, 14, 20) }}
                className="mt-5 items-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] hover:bg-[#16A34A]">
                <Text
                  style={{ fontSize: scalePx(16, scale, 14, 19) }}
                  className="font-black uppercase tracking-wider text-[#052E16]">
                  {t.howToPlay.gotItButton}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        className="flex-1 bg-black/75"
        style={
          Platform.OS === 'web'
            ? ({
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              } as unknown as object)
            : undefined
        }>
        <ScrollView
          contentContainerClassName="flex-grow items-center justify-center px-4 pt-4 pb-8"
          showsVerticalScrollIndicator={false}>
          <View className="w-full max-w-md rounded-3xl border border-[#2A2E47] bg-[#141625] p-5">
            {/* Header */}
            <View className="mb-3 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Sparkles size={19} color="#4ADE80" />
                <Text className="text-lg font-black text-white">{t.howToPlay.title}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.howToPlay.closeA11y}
                onPress={onClose}
                className="rounded-full bg-white/10 p-1.5 hover:bg-white/20">
                <X size={17} color="#CBD5E1" />
              </Pressable>
            </View>

            {/* 1-line Core Premise */}
            <Text className="text-sm font-medium leading-5 text-slate-200">
              {t.howToPlay.subtitle}
            </Text>

            {/* Side-by-Side HIGHER / LOWER Chips */}
            <View className="mt-3.5 flex-row gap-2.5">
              <View className="flex-1 rounded-2xl border border-emerald-500/30 bg-emerald-500/12 p-3">
                <View className="flex-row items-center gap-1.5">
                  <ArrowUp size={15} color="#34D399" />
                  <Text className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    {t.howToPlay.higherTitle}
                  </Text>
                </View>
                <Text className="mt-1 text-xs leading-4 text-slate-300">
                  {t.howToPlay.higherBody}
                </Text>
              </View>

              <View className="flex-1 rounded-2xl border border-rose-500/30 bg-rose-500/12 p-3">
                <View className="flex-row items-center gap-1.5">
                  <ArrowDown size={15} color="#FB7185" />
                  <Text className="text-xs font-black uppercase tracking-wider text-rose-300">
                    {t.howToPlay.lowerTitle}
                  </Text>
                </View>
                <Text className="mt-1 text-xs leading-4 text-slate-300">
                  {t.howToPlay.lowerBody}
                </Text>
              </View>
            </View>

            <Text className="mt-2 text-center text-[11px] font-semibold text-slate-400">
              {t.howToPlay.tieNote}
            </Text>

            {/* Quick Scannable Rule Rows */}
            <View className="mt-3 gap-2">
              <View className="flex-row items-start gap-3 rounded-2xl border border-white/8 bg-[#0E111E] px-3.5 py-2.5">
                <View className="mt-0.5 h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-500/15">
                  <Zap size={15} color="#FBBF24" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-amber-300">
                    {t.howToPlay.speedTitle}
                  </Text>
                  <Text className="mt-0.5 text-xs leading-4 text-slate-300">
                    {t.howToPlay.speedBody}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-start gap-3 rounded-2xl border border-white/8 bg-[#0E111E] px-3.5 py-2.5">
                <View className="mt-0.5 h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-violet-500/15">
                  <Trophy size={15} color="#C4B5FD" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-violet-300">
                    {t.howToPlay.scoreTitle}
                  </Text>
                  <Text className="mt-0.5 text-xs leading-4 text-slate-300">
                    {t.howToPlay.scoreBody}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-start gap-3 rounded-2xl border border-white/8 bg-[#0E111E] px-3.5 py-2.5">
                <View className="mt-0.5 h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500/15">
                  <Calendar size={15} color="#7DD3FC" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-sky-300">
                    {t.howToPlay.dailyTitle}
                  </Text>
                  <Text className="mt-0.5 text-xs leading-4 text-slate-300">
                    {t.howToPlay.dailyBody}
                  </Text>
                </View>
              </View>
            </View>

            {/* Subtle Desktop Shortcuts Hint */}
            <Text className="mt-3 hidden text-center text-[11px] text-slate-500 sm:flex">
              {t.howToPlay.shortcutsHint}
            </Text>

            {/* Primary CTA */}
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              className="mt-4 items-center rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
              <Text className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                {t.howToPlay.gotItButton}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
