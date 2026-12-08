import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, MessageSquare, RefreshCw } from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';

interface CrashFallbackProps {
  eventId?: string | null;
  resetError: () => void;
}

export function CrashFallback({ eventId, resetError }: CrashFallbackProps) {
  const { t } = useI18n();
  const { isDesktop, scale } = useViewport();
  const [showFeedback, setShowFeedback] = useState(false);

  const handleReload = () => {
    resetError();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <View className="flex-1 items-center justify-center px-6">
        <View
          style={
            isDesktop
              ? {
                  width: '100%',
                  maxWidth: scalePx(520, scale, 440, 600),
                  padding: scalePx(32, scale, 24, 40),
                }
              : undefined
          }
          className={
            isDesktop
              ? 'rounded-3xl border border-rose-500/35 bg-[#111827] shadow-2xl'
              : 'w-full max-w-sm rounded-3xl border border-rose-500/35 bg-[#111827] p-6'
          }>
          <View className="mb-4 items-center">
            <View
              style={
                isDesktop
                  ? {
                      height: scalePx(64, scale, 56, 74),
                      width: scalePx(64, scale, 56, 74),
                    }
                  : undefined
              }
              className="h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15">
              <AlertTriangle size={isDesktop ? scalePx(30, scale, 26, 36) : 26} color="#FB7185" />
            </View>
          </View>

          <Text
            style={isDesktop ? { fontSize: scalePx(26, scale, 22, 32) } : undefined}
            className="text-center text-xl font-black text-white">
            {t.crashFallback.title}
          </Text>
          <Text
            style={
              isDesktop
                ? {
                    fontSize: scalePx(16, scale, 14, 19),
                    lineHeight: scalePx(24, scale, 21, 28),
                  }
                : undefined
            }
            className="mt-2 text-center text-sm leading-5 text-slate-300">
            {t.crashFallback.description}
          </Text>

          <View className="mt-5 gap-2.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.crashFallback.reloadA11y}
              onPress={handleReload}
              style={isDesktop ? { paddingVertical: scalePx(16, scale, 14, 20) } : undefined}
              className="flex-row items-center justify-center gap-2 rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
              <RefreshCw size={isDesktop ? scalePx(18, scale, 16, 21) : 16} color="#052E16" />
              <Text
                style={isDesktop ? { fontSize: scalePx(16, scale, 14, 19) } : undefined}
                className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                {t.crashFallback.reloadButton}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.crashFallback.reportA11y}
              onPress={() => setShowFeedback(true)}
              style={isDesktop ? { paddingVertical: scalePx(15, scale, 13, 18) } : undefined}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] py-3.5 hover:bg-[#1E293B]">
              <MessageSquare size={isDesktop ? scalePx(17, scale, 15, 20) : 15} color="#CBD5E1" />
              <Text
                style={isDesktop ? { fontSize: scalePx(14, scale, 13, 16) } : undefined}
                className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                {t.crashFallback.reportButton}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        initialTopic="bug"
        associatedEventId={eventId}
        screen="crash-fallback"
      />
    </SafeAreaView>
  );
}
