import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, Clock, Sparkles, X, Zap } from 'lucide-react-native';

import { useI18n } from '@/i18n';

interface HowToPlayModalProps {
  visible: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ visible, onClose }: HowToPlayModalProps) {
  const { t } = useI18n();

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
          contentContainerClassName="flex-grow items-center justify-center px-4 pt-4 pb-10"
          showsVerticalScrollIndicator={false}>
          <View className="w-full max-w-md rounded-3xl border border-[#2A2E47] bg-[#141625] p-6">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Sparkles size={20} color="#A78BFA" />
              <Text className="text-lg font-extrabold text-white">{t.howToPlay.title}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.howToPlay.closeA11y}
              onPress={onClose}
              className="rounded-full bg-white/10 p-1.5 hover:bg-white/20">
              <X size={18} color="#CBD5E1" />
            </Pressable>
          </View>

          <View className="gap-3">
            <Text className="text-sm leading-5 text-slate-300">
              {t.howToPlay.introBeforeCategories}
              <Text className="font-bold text-white">{t.howToPlay.introCategoriesBold}</Text>
              {t.howToPlay.introMiddle}
              <Text className="font-bold text-white">{t.howToPlay.introMatchupsBold}</Text>
              {t.howToPlay.introAfterMatchups}
            </Text>

            <View className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <ArrowUp size={16} color="#34D399" />
                <Text className="text-sm font-bold text-emerald-300">
                  {t.howToPlay.higherTitle}
                </Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">{t.howToPlay.higherBody}</Text>
            </View>

            <View className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <ArrowDown size={16} color="#FB7185" />
                <Text className="text-sm font-bold text-rose-300">{t.howToPlay.lowerTitle}</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">{t.howToPlay.lowerBody}</Text>
            </View>

            <View className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <Clock size={16} color="#FBBF24" />
                <Zap size={16} color="#FBBF24" />
                <Text className="text-sm font-bold text-amber-300">{t.howToPlay.scoringTitle}</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">{t.howToPlay.scoringBody}</Text>
            </View>

            <Text className="text-xs leading-5 text-slate-400">{t.howToPlay.footerNote}</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            className="mt-5 items-center rounded-2xl bg-violet-600 py-3 hover:bg-violet-500">
            <Text className="text-sm font-extrabold uppercase tracking-wider text-white">
              {t.howToPlay.gotItButton}
            </Text>
          </Pressable>
        </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
