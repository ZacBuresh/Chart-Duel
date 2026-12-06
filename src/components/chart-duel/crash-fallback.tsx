import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, MessageSquare, RefreshCw } from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';

interface CrashFallbackProps {
  eventId?: string | null;
  resetError: () => void;
}

export function CrashFallback({ eventId, resetError }: CrashFallbackProps) {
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
        <View className="w-full max-w-sm rounded-3xl border border-rose-500/35 bg-[#111827] p-6">
          <View className="mb-4 items-center">
            <View className="h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15">
              <AlertTriangle size={26} color="#FB7185" />
            </View>
          </View>

          <Text className="text-center text-xl font-black text-white">
            Something Hit a Sour Note
          </Text>
          <Text className="mt-2 text-center text-sm leading-5 text-slate-300">
            Chart Duel ran into an unexpected error. Your daily progress is saved locally — try
            reloading or let us know what happened.
          </Text>

          <View className="mt-5 gap-2.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reload Chart Duel"
              onPress={handleReload}
              className="flex-row items-center justify-center gap-2 rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
              <RefreshCw size={16} color="#052E16" />
              <Text className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                Reload Game
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Report what happened"
              onPress={() => setShowFeedback(true)}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] py-3.5 hover:bg-[#1E293B]">
              <MessageSquare size={15} color="#CBD5E1" />
              <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                Tell Us What Happened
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
