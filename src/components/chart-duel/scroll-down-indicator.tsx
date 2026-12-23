import { Platform, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { ChevronDown } from 'lucide-react-native';

import { useI18n } from '@/i18n';

const appIcon = require('../../../assets/images/header-logo.png');

interface ScrollDownIndicatorProps {
  visible: boolean;
  onPress?: () => void;
  /** Use fixed positioning for document-level scrolling on web; absolute inside modals/containers. */
  positionMode?: 'fixed' | 'absolute';
  bottomOffset?: number;
}

export function ScrollDownIndicator({
  visible,
  onPress,
  positionMode = 'absolute',
  bottomOffset = 14,
}: ScrollDownIndicatorProps) {
  const { t } = useI18n();

  if (!visible) return null;

  const content = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.home.scrollDownA11y}
      onPress={onPress}
      style={{
        shadowColor: '#10B981',
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
      className="flex-col items-center justify-center rounded-full border border-emerald-400/60 bg-[#090D16]/95 px-2.5 pb-1.5 pt-2 hover:border-emerald-300 hover:bg-[#111827] active:scale-95">
      <Image
        source={appIcon}
        style={{ width: 22, height: 22 }}
        contentFit="contain"
        accessibilityLabel="Chart Duel"
      />
      <View className="-mt-0.5">
        <ChevronDown size={15} color="#34D399" strokeWidth={3} />
      </View>
    </Pressable>
  );

  if (Platform.OS === 'web') {
    return (
      <div
        style={{
          position: positionMode,
          left: 0,
          right: 0,
          bottom: `${bottomOffset}px`,
          display: 'flex',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 45,
        }}>
        <div
          className="cd-scroll-indicator-bounce"
          style={{ pointerEvents: 'auto' }}>
          {content}
        </div>
      </div>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: bottomOffset,
        alignItems: 'center',
        zIndex: 45,
      }}>
      {content}
    </View>
  );
}
