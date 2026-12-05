import { Modal, Pressable, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, Clock, Sparkles, X, Zap } from 'lucide-react-native';

interface HowToPlayModalProps {
  visible: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ visible, onClose }: HowToPlayModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/75 p-4">
        <View className="w-full max-w-md rounded-3xl border border-[#2A2E47] bg-[#141625] p-6">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Sparkles size={20} color="#A78BFA" />
              <Text className="text-lg font-extrabold text-white">How to Play Chart Duel</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close modal"
              onPress={onClose}
              className="rounded-full bg-white/10 p-1.5 hover:bg-white/20">
              <X size={18} color="#CBD5E1" />
            </Pressable>
          </View>

          <View className="gap-3">
            <Text className="text-sm leading-5 text-slate-300">
              Play <Text className="font-bold text-white">4 daily categories</Text> (General, Pop,
              Rap, and Rock) — each with{' '}
              <Text className="font-bold text-white">10 head-to-head track matchups</Text> ranked
              by Spotify-style popularity scores (0–100).
            </Text>

            <View className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <ArrowUp size={16} color="#34D399" />
                <Text className="text-sm font-bold text-emerald-300">HIGHER (or Tie)</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">
                Pick HIGHER when Track B&apos;s popularity is greater than or equal to Track A&apos;s.
              </Text>
            </View>

            <View className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <ArrowDown size={16} color="#FB7185" />
                <Text className="text-sm font-bold text-rose-300">LOWER</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">
                Pick LOWER when Track B&apos;s popularity is strictly less than Track A&apos;s.
              </Text>
            </View>

            <View className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3.5">
              <View className="flex-row items-center gap-2">
                <Clock size={16} color="#FBBF24" />
                <Zap size={16} color="#FBBF24" />
                <Text className="text-sm font-bold text-amber-300">
                  10-Second Speed &amp; Combo Scoring
                </Text>
              </View>
              <Text className="mt-1 text-xs text-slate-300">
                Answer within 10.0s for a higher speed bonus. Consecutive hits boost your combo
                from 1.0x up to 1.5x; misses or timeouts reset combo to 0.5x. Max score: 10,000.
              </Text>
            </View>

            <Text className="text-xs leading-5 text-slate-400">
              One official run per category each day — once completed, that category locks with no
              replays, and you can inspect every matchup card anytime. Desktop shortcuts: ↑ / W
              (HIGHER), ↓ / S (LOWER), and ← / → to browse completed cards.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            className="mt-5 items-center rounded-2xl bg-violet-600 py-3 hover:bg-violet-500">
            <Text className="text-sm font-extrabold uppercase tracking-wider text-white">
              Got It
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
