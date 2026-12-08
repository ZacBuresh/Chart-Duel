import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  Text,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { Volume1, Volume2, VolumeX } from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';

interface VolumeControlProps {
  volume: number;
  isMuted: boolean;
  onChangeVolume: (nextVolume: number) => void;
  onToggleMute: () => void;
}

const DEFAULT_TRACK_WIDTH = 136;
const THUMB_SIZE = 16;

const popoverShadowStyle: ViewStyle =
  Platform.OS === 'web'
    ? ({
        boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)',
      } as unknown as ViewStyle)
    : {
        shadowColor: '#000000',
        shadowOpacity: 0.45,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 16,
      };

const webTrackInteractionStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        cursor: 'pointer',
        touchAction: 'none',
        userSelect: 'none',
      } as unknown as ViewStyle)
    : undefined;

function renderVolumeIcon(volumePercent: number, size: number) {
  if (volumePercent <= 0) {
    return <VolumeX size={size} color="#94A3B8" />;
  }
  if (volumePercent <= 50) {
    return <Volume1 size={size} color="#4ADE80" />;
  }
  return <Volume2 size={size} color="#4ADE80" />;
}

export function VolumeControl({
  volume,
  isMuted,
  onChangeVolume,
  onToggleMute,
}: VolumeControlProps) {
  const { t } = useI18n();
  const { isDesktop, width, scale } = useViewport();
  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [trackWidth, setTrackWidth] = useState(DEFAULT_TRACK_WIDTH);

  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const trackRef = useRef<ComponentRef<typeof View> | null>(null);
  const trackMetricsRef = useRef<{ pageX: number; width: number; measured: boolean }>({
    pageX: 0,
    width: DEFAULT_TRACK_WIDTH,
    measured: false,
  });

  const displayVolume = isMuted ? 0 : Math.max(0, Math.min(1, volume));
  const volumePercent = Math.round(displayVolume * 100);
  const isEffectivelyMuted = volumePercent <= 0;

  const measureTrack = useCallback(() => {
    const node = trackRef.current;
    if (!node) return;

    if (Platform.OS === 'web') {
      const domNode = node as unknown as { getBoundingClientRect?: () => DOMRect };
      if (typeof domNode.getBoundingClientRect === 'function') {
        const rect = domNode.getBoundingClientRect();
        if (rect.width > 0) {
          trackMetricsRef.current = {
            pageX: rect.left + (typeof window !== 'undefined' ? window.scrollX : 0),
            width: rect.width,
            measured: true,
          };
          setTrackWidth(rect.width);
        }
      }
      return;
    }

    node.measureInWindow((x, _y, width) => {
      if (width > 0) {
        trackMetricsRef.current = { pageX: x, width, measured: true };
        setTrackWidth(width);
      }
    });
  }, []);

  const updateVolumeFromEvent = useCallback(
    (event: GestureResponderEvent, preferLocationX: boolean) => {
      const { pageX: trackPageX, width, measured } = trackMetricsRef.current;
      const safeWidth = width > 0 ? width : DEFAULT_TRACK_WIDTH;

      let relativeX: number;
      if (Platform.OS === 'web') {
        const node = trackRef.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
        if (node && typeof node.getBoundingClientRect === 'function') {
          const rect = node.getBoundingClientRect();
          const scrollX = typeof window !== 'undefined' ? window.scrollX : 0;
          const left = rect.left + scrollX;
          const rectWidth = rect.width > 0 ? rect.width : safeWidth;
          trackMetricsRef.current = { pageX: left, width: rectWidth, measured: true };
          relativeX = event.nativeEvent.pageX - left;
          const ratio = Math.max(0, Math.min(1, relativeX / rectWidth));
          onChangeVolume(Math.round(ratio * 100) / 100);
          return;
        }
      }

      if (preferLocationX || !measured) {
        relativeX = event.nativeEvent.locationX;
      } else {
        relativeX = event.nativeEvent.pageX - trackPageX;
      }

      const ratio = Math.max(0, Math.min(1, relativeX / safeWidth));
      onChangeVolume(Math.round(ratio * 100) / 100);
    },
    [onChangeVolume]
  );

  const handleResponderGrant = useCallback(
    (event: GestureResponderEvent) => {
      setIsDragging(true);
      measureTrack();
      updateVolumeFromEvent(event, true);
    },
    [measureTrack, updateVolumeFromEvent]
  );

  const handleResponderMove = useCallback(
    (event: GestureResponderEvent) => {
      updateVolumeFromEvent(event, false);
    },
    [updateVolumeFromEvent]
  );

  const handleResponderEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Close the popover when clicking outside or pressing Escape on Web
  useEffect(() => {
    if (!isOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;

    const handlePointerDown = (event: PointerEvent) => {
      const containerNode = containerRef.current as unknown as Node | null;
      if (containerNode && event.target instanceof Node && !containerNode.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const handleTrackLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const width = event.nativeEvent.layout.width;
      if (width > 0) {
        trackMetricsRef.current.width = width;
        setTrackWidth(width);
      }
      measureTrack();
    },
    [measureTrack]
  );

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName === 'increment') {
        onChangeVolume(Math.min(1, displayVolume + 0.1));
      } else if (event.nativeEvent.actionName === 'decrement') {
        onChangeVolume(Math.max(0, displayVolume - 0.1));
      }
    },
    [displayVolume, onChangeVolume]
  );

  const usableTrackWidth = Math.max(THUMB_SIZE, trackWidth);
  const thumbLeft = Math.max(
    0,
    Math.min(usableTrackWidth - THUMB_SIZE, displayVolume * (usableTrackWidth - THUMB_SIZE))
  );
  const fillWidth = isEffectivelyMuted ? 0 : thumbLeft + THUMB_SIZE / 2;

  // On desktop viewports >= 960px wide, render an always-accessible inline volume slider pill
  if (isDesktop && width >= 960) {
    const barHeight = scalePx(44, scale, 40, 52);
    const sliderWidth = scalePx(124, scale, 108, 152);
    const iconSize = scalePx(18, scale, 16, 21);

    return (
      <View
        ref={containerRef}
        style={{ height: barHeight }}
        className="flex-row items-center gap-2.5 rounded-xl border border-[#1E293B] bg-[#111827] px-2.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isEffectivelyMuted ? t.volumeControl.unmuteA11y : t.volumeControl.muteA11y
          }
          onPress={onToggleMute}
          style={{
            height: scalePx(32, scale, 28, 38),
            width: scalePx(32, scale, 28, 38),
          }}
          className="items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:bg-[#1E293B]">
          {renderVolumeIcon(volumePercent, iconSize)}
        </Pressable>

        <View
          ref={trackRef}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t.volumeControl.sliderA11y}
          accessibilityValue={{ min: 0, max: 100, now: volumePercent }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={handleAccessibilityAction}
          onLayout={handleTrackLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={handleResponderGrant}
          onResponderMove={handleResponderMove}
          onResponderRelease={handleResponderEnd}
          onResponderTerminate={handleResponderEnd}
          style={[webTrackInteractionStyle, { width: sliderWidth }]}
          className="h-8 justify-center">
          <View
            pointerEvents="none"
            className="h-2 w-full overflow-hidden rounded-full bg-[#1E293B]">
            <View
              className={`h-full rounded-full ${
                isEffectivelyMuted ? 'bg-slate-500' : 'bg-[#22C55E]'
              }`}
              style={{ width: fillWidth }}
            />
          </View>

          <View
            pointerEvents="none"
            style={{
              left: thumbLeft,
              transform: [{ scale: isDragging ? 1.15 : 1 }],
            }}
            className={`absolute h-4 w-4 rounded-full border-2 border-[#090D16] ${
              isEffectivelyMuted ? 'bg-slate-400' : 'bg-[#4ADE80]'
            }`}
          />
        </View>

        <Text
          style={{
            fontSize: scalePx(13, scale, 12, 15),
            minWidth: scalePx(44, scale, 40, 52),
            paddingRight: 2,
            fontVariant: ['tabular-nums'],
          }}
          className={`text-right font-mono font-extrabold ${
            isEffectivelyMuted ? 'text-slate-400' : 'text-emerald-300'
          }`}>
          {volumePercent}%
        </Text>
      </View>
    );
  }

  return (
    <View ref={containerRef} className="relative z-50">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isOpen
            ? t.volumeControl.closeControlsA11y
            : t.volumeControl.openControlsA11y(volumePercent)
        }
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((prev) => !prev)}
        style={
          isDesktop
            ? {
                height: scalePx(44, scale, 40, 48),
                width: scalePx(44, scale, 40, 48),
              }
            : undefined
        }
        className={`relative h-9 w-9 items-center justify-center rounded-xl border ${
          isOpen
            ? 'border-emerald-400/50 bg-[#1E293B]'
            : 'border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]'
        }`}>
        {renderVolumeIcon(volumePercent, 16)}
        <View
          pointerEvents="none"
          className="absolute bottom-1 left-2 right-2 h-[2px] overflow-hidden rounded-full bg-[#1E293B]">
          <View
            className={`h-full rounded-full ${
              isEffectivelyMuted ? 'bg-slate-500' : 'bg-[#4ADE80]'
            }`}
            style={{ width: `${volumePercent}%` }}
          />
        </View>
      </Pressable>

      {isOpen && (
        <View
          style={popoverShadowStyle}
          className="absolute left-0 top-11 z-50 flex-row items-center gap-2.5 rounded-2xl border border-[#334155] bg-[#111827] px-2.5 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isEffectivelyMuted ? t.volumeControl.unmuteA11y : t.volumeControl.muteA11y
            }
            onPress={onToggleMute}
            className="h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:bg-[#1E293B]">
            {renderVolumeIcon(volumePercent, 15)}
          </Pressable>

          <View
            ref={trackRef}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t.volumeControl.sliderA11y}
            accessibilityValue={{ min: 0, max: 100, now: volumePercent }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={handleAccessibilityAction}
            onLayout={handleTrackLayout}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={handleResponderGrant}
            onResponderMove={handleResponderMove}
            onResponderRelease={handleResponderEnd}
            onResponderTerminate={handleResponderEnd}
            style={webTrackInteractionStyle}
            className="h-8 w-[136px] justify-center">
            <View
              pointerEvents="none"
              className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
              <View
                className={`h-full rounded-full ${
                  isEffectivelyMuted ? 'bg-slate-500' : 'bg-[#22C55E]'
                }`}
                style={{ width: fillWidth }}
              />
            </View>

            <View
              pointerEvents="none"
              style={{
                left: thumbLeft,
                transform: [{ scale: isDragging ? 1.15 : 1 }],
              }}
              className={`absolute h-4 w-4 rounded-full border-2 border-[#090D16] ${
                isEffectivelyMuted ? 'bg-slate-400' : 'bg-[#4ADE80]'
              }`}
            />
          </View>

          <Text
            className={`w-9 text-right font-mono text-[11px] font-extrabold ${
              isEffectivelyMuted ? 'text-slate-400' : 'text-emerald-300'
            }`}>
            {volumePercent}%
          </Text>
        </View>
      )}
    </View>
  );
}
