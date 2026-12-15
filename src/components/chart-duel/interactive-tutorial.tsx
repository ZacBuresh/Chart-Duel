import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Flame,
  Layers,
  Play,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';

export type TutorialStepId =
  | 'anchor'
  | 'snippet'
  | 'volume'
  | 'back'
  | 'progress'
  | 'scoreCombo'
  | 'timer'
  | 'guess';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';

export interface TutorialStepDefinition {
  id: TutorialStepId;
  title: string;
  body: string;
  accentColor: string;
  spotlightPadding?: number;
  spotlightRadius?: number;
  allowTargetInteraction?: boolean;
  hint?: string;
  isFinalAction?: boolean;
  preferredDesktopPlacement?: TooltipPlacement;
  preferredMobilePlacement?: TooltipPlacement;
}

interface InteractiveTutorialProps {
  visible: boolean;
  steps: TutorialStepDefinition[];
  stepIndex: number;
  getTargetNode: (stepId: TutorialStepId) => ComponentRef<typeof View> | null;
  onStepChange: (nextIndex: number) => void;
  onSkip: () => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Measurement {
  containerWidth: number;
  containerHeight: number;
  target: Rect | null;
}

const SCRIM_COLOR = 'rgba(4, 7, 16, 0.78)';
const EDGE_MARGIN = 12;
const TOOLTIP_GAP = 14;
const ARROW_SIZE = 12;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

function renderStepIcon(id: TutorialStepId, color: string, size: number) {
  switch (id) {
    case 'anchor':
      return <Flame size={size} color={color} />;
    case 'snippet':
      return <Play size={size} color={color} fill={color} />;
    case 'volume':
      return <Volume2 size={size} color={color} />;
    case 'back':
      return <ArrowLeft size={size} color={color} />;
    case 'progress':
      return <Layers size={size} color={color} />;
    case 'scoreCombo':
      return <Trophy size={size} color={color} />;
    case 'timer':
      return <Clock size={size} color={color} />;
    case 'guess':
      return <Sparkles size={size} color={color} />;
    default:
      return <Disc3 size={size} color={color} />;
  }
}

const tooltipShadowStyle: ViewStyle =
  Platform.OS === 'web'
    ? ({
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65)',
      } as unknown as ViewStyle)
    : {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.55,
        shadowRadius: 20,
        elevation: 24,
      };

export function InteractiveTutorial({
  visible,
  steps,
  stepIndex,
  getTargetNode,
  onStepChange,
  onSkip,
}: InteractiveTutorialProps) {
  const { t } = useI18n();
  const { isDesktop, width: viewportWidth, height: viewportHeight, scale } = useViewport();
  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const [measurement, setMeasurement] = useState<Measurement>({
    containerWidth: viewportWidth,
    containerHeight: viewportHeight,
    target: null,
  });
  const [tooltipSize, setTooltipSize] = useState<{ width: number; height: number }>({
    width: isDesktop ? 370 : 340,
    height: 220,
  });

  const [pulseAnim] = useState(() => new Animated.Value(0.65));

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.6,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulseAnim, visible]);

  const safeIndex = Math.max(0, Math.min(stepIndex, Math.max(0, steps.length - 1)));
  const currentStep = steps[safeIndex] ?? null;

  const measureTarget = useCallback(() => {
    if (!visible || !currentStep) return;
    const containerNode = containerRef.current;
    const targetNode = getTargetNode(currentStep.id);
    if (!containerNode) return;

    if (Platform.OS === 'web') {
      const containerDom = containerNode as unknown as {
        getBoundingClientRect?: () => DOMRect;
      };
      if (typeof containerDom.getBoundingClientRect !== 'function') return;
      const cRect = containerDom.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) return;

      const targetDom = targetNode as unknown as {
        getBoundingClientRect?: () => DOMRect;
      } | null;

      if (targetDom && typeof targetDom.getBoundingClientRect === 'function') {
        const tRect = targetDom.getBoundingClientRect();
        if (tRect.width > 0 && tRect.height > 0) {
          setMeasurement({
            containerWidth: cRect.width,
            containerHeight: cRect.height,
            target: {
              x: tRect.left - cRect.left,
              y: tRect.top - cRect.top,
              width: tRect.width,
              height: tRect.height,
            },
          });
          return;
        }
      }

      setMeasurement({
        containerWidth: cRect.width,
        containerHeight: cRect.height,
        target: null,
      });
      return;
    }

    containerNode.measureInWindow((cx, cy, cw, ch) => {
      if (cw <= 0 || ch <= 0) return;
      if (!targetNode) {
        setMeasurement({
          containerWidth: cw,
          containerHeight: ch,
          target: null,
        });
        return;
      }

      targetNode.measureInWindow((tx, ty, tw, th) => {
        if (tw > 0 && th > 0) {
          setMeasurement({
            containerWidth: cw,
            containerHeight: ch,
            target: {
              x: tx - cx,
              y: ty - cy,
              width: tw,
              height: th,
            },
          });
        } else {
          setMeasurement({
            containerWidth: cw,
            containerHeight: ch,
            target: null,
          });
        }
      });
    });
  }, [currentStep, getTargetNode, visible]);

  useEffect(() => {
    if (!visible) return;

    measureTarget();
    const rafId =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(() => measureTarget())
        : null;
    const settleTimer = setTimeout(measureTarget, 140);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleRelayout = () => measureTarget();
      window.addEventListener('resize', handleRelayout);
      window.addEventListener('scroll', handleRelayout, true);
      return () => {
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
        }
        clearTimeout(settleTimer);
        window.removeEventListener('resize', handleRelayout);
        window.removeEventListener('scroll', handleRelayout, true);
      };
    }

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      clearTimeout(settleTimer);
    };
  }, [isDesktop, measureTarget, stepIndex, viewportHeight, viewportWidth, visible]);

  const handleContainerLayout = useCallback(() => {
    measureTarget();
  }, [measureTarget]);

  const handleTooltipLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setTooltipSize((prev) =>
        Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2
          ? prev
          : { width, height }
      );
    }
  }, []);

  const computedLayout = useMemo(() => {
    const cw = Math.max(280, measurement.containerWidth || viewportWidth);
    const ch = Math.max(360, measurement.containerHeight || viewportHeight);
    const cardWidth = isDesktop
      ? Math.min(cw - EDGE_MARGIN * 2, scalePx(392, scale, 330, 440))
      : Math.min(cw - EDGE_MARGIN * 2, 396);
    const cardHeight = Math.min(ch - EDGE_MARGIN * 2, Math.max(150, tooltipSize.height));

    if (!currentStep || !measurement.target) {
      return {
        spotlight: null as Rect | null,
        tooltipLeft: Math.round((cw - cardWidth) / 2),
        tooltipTop: Math.round((ch - cardHeight) / 2),
        tooltipWidth: cardWidth,
        placement: 'center' as TooltipPlacement,
        arrowOffset: 0,
      };
    }

    const pad = currentStep.spotlightPadding ?? 6;
    const raw = measurement.target;
    const hx = clamp(raw.x - pad, 2, cw - 4);
    const hy = clamp(raw.y - pad, 2, ch - 4);
    const rightEdge = clamp(raw.x + raw.width + pad, hx + 8, cw - 2);
    const bottomEdge = clamp(raw.y + raw.height + pad, hy + 8, ch - 2);
    const spotlight: Rect = {
      x: hx,
      y: hy,
      width: rightEdge - hx,
      height: bottomEdge - hy,
    };

    const spaceAbove = spotlight.y - EDGE_MARGIN - TOOLTIP_GAP;
    const spaceBelow = ch - (spotlight.y + spotlight.height) - EDGE_MARGIN - TOOLTIP_GAP;
    const spaceLeft = spotlight.x - EDGE_MARGIN - TOOLTIP_GAP;
    const spaceRight = cw - (spotlight.x + spotlight.width) - EDGE_MARGIN - TOOLTIP_GAP;

    const preferred = isDesktop
      ? currentStep.preferredDesktopPlacement
      : currentStep.preferredMobilePlacement;

    const candidates: TooltipPlacement[] = isDesktop
      ? [
          ...(preferred && preferred !== 'center' ? [preferred] : []),
          'bottom',
          'top',
          'right',
          'left',
        ]
      : [...(preferred && preferred !== 'center' ? [preferred] : []), 'bottom', 'top'];

    const uniqueCandidates = candidates.filter((item, idx) => candidates.indexOf(item) === idx);

    const fits = (p: TooltipPlacement): boolean => {
      if (p === 'bottom') return spaceBelow >= cardHeight;
      if (p === 'top') return spaceAbove >= cardHeight;
      if (p === 'right') return spaceRight >= cardWidth;
      if (p === 'left') return spaceLeft >= cardWidth;
      return true;
    };

    let placement: TooltipPlacement =
      uniqueCandidates.find((candidate) => fits(candidate)) ??
      (spaceBelow >= spaceAbove ? 'bottom' : 'top');

    // On desktop, if neither top nor bottom fits and a side has more space, use that side
    if (isDesktop && !fits(placement)) {
      const bestSide =
        spaceRight >= spaceLeft ? ('right' as const) : ('left' as const);
      const bestSideSpace = Math.max(spaceRight, spaceLeft);
      const bestVerticalSpace = Math.max(spaceAbove, spaceBelow);
      if (bestSideSpace >= cardWidth * 0.85 && bestSideSpace > bestVerticalSpace) {
        placement = bestSide;
      }
    }

    const targetCenterX = spotlight.x + spotlight.width / 2;
    const targetCenterY = spotlight.y + spotlight.height / 2;

    let tooltipLeft = (cw - cardWidth) / 2;
    let tooltipTop = (ch - cardHeight) / 2;
    let arrowOffset = 0;

    if (placement === 'bottom') {
      tooltipLeft = clamp(targetCenterX - cardWidth / 2, EDGE_MARGIN, cw - cardWidth - EDGE_MARGIN);
      tooltipTop = clamp(
        spotlight.y + spotlight.height + TOOLTIP_GAP,
        EDGE_MARGIN,
        ch - cardHeight - EDGE_MARGIN
      );
      arrowOffset = clamp(targetCenterX - tooltipLeft - ARROW_SIZE / 2, 20, cardWidth - 32);
    } else if (placement === 'top') {
      tooltipLeft = clamp(targetCenterX - cardWidth / 2, EDGE_MARGIN, cw - cardWidth - EDGE_MARGIN);
      tooltipTop = clamp(
        spotlight.y - TOOLTIP_GAP - cardHeight,
        EDGE_MARGIN,
        ch - cardHeight - EDGE_MARGIN
      );
      arrowOffset = clamp(targetCenterX - tooltipLeft - ARROW_SIZE / 2, 20, cardWidth - 32);
    } else if (placement === 'right') {
      tooltipLeft = clamp(
        spotlight.x + spotlight.width + TOOLTIP_GAP,
        EDGE_MARGIN,
        cw - cardWidth - EDGE_MARGIN
      );
      tooltipTop = clamp(targetCenterY - cardHeight / 2, EDGE_MARGIN, ch - cardHeight - EDGE_MARGIN);
      arrowOffset = clamp(targetCenterY - tooltipTop - ARROW_SIZE / 2, 22, cardHeight - 34);
    } else if (placement === 'left') {
      tooltipLeft = clamp(
        spotlight.x - TOOLTIP_GAP - cardWidth,
        EDGE_MARGIN,
        cw - cardWidth - EDGE_MARGIN
      );
      tooltipTop = clamp(targetCenterY - cardHeight / 2, EDGE_MARGIN, ch - cardHeight - EDGE_MARGIN);
      arrowOffset = clamp(targetCenterY - tooltipTop - ARROW_SIZE / 2, 22, cardHeight - 34);
    }

    return {
      spotlight,
      tooltipLeft: Math.round(tooltipLeft),
      tooltipTop: Math.round(tooltipTop),
      tooltipWidth: Math.round(cardWidth),
      placement,
      arrowOffset: Math.round(arrowOffset),
    };
  }, [
    currentStep,
    isDesktop,
    measurement.containerHeight,
    measurement.containerWidth,
    measurement.target,
    scale,
    tooltipSize.height,
    viewportHeight,
    viewportWidth,
  ]);

  if (!visible || !currentStep || steps.length === 0) {
    return null;
  }

  const { spotlight, tooltipLeft, tooltipTop, tooltipWidth, placement, arrowOffset } =
    computedLayout;
  const radius = currentStep.spotlightRadius ?? 18;
  const isFirstStep = safeIndex === 0;
  const isLastStep = safeIndex >= steps.length - 1;
  const isFinalAction = Boolean(currentStep.isFinalAction);

  return (
    <View
      ref={containerRef}
      collapsable={false}
      onLayout={handleContainerLayout}
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 100,
        elevation: 100,
      }}>
      {/* 4-Panel Spotlight Cutout Scrim (or full scrim while measuring) */}
      {spotlight ? (
        <>
          <View
            pointerEvents="auto"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: Math.max(0, spotlight.y),
              backgroundColor: SCRIM_COLOR,
            }}
          />
          <View
            pointerEvents="auto"
            style={{
              position: 'absolute',
              top: spotlight.y + spotlight.height,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: SCRIM_COLOR,
            }}
          />
          <View
            pointerEvents="auto"
            style={{
              position: 'absolute',
              top: spotlight.y,
              left: 0,
              width: Math.max(0, spotlight.x),
              height: spotlight.height,
              backgroundColor: SCRIM_COLOR,
            }}
          />
          <View
            pointerEvents="auto"
            style={{
              position: 'absolute',
              top: spotlight.y,
              left: spotlight.x + spotlight.width,
              right: 0,
              height: spotlight.height,
              backgroundColor: SCRIM_COLOR,
            }}
          />

          {/* Block accidental presses inside spotlight for non-interactive tour steps */}
          {!currentStep.allowTargetInteraction && (
            <View
              pointerEvents="auto"
              style={{
                position: 'absolute',
                left: spotlight.x,
                top: spotlight.y,
                width: spotlight.width,
                height: spotlight.height,
              }}
            />
          )}

          {/* Pulsing Spotlight Highlight Ring */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: spotlight.x - 2,
              top: spotlight.y - 2,
              width: spotlight.width + 4,
              height: spotlight.height + 4,
              borderRadius: radius,
              borderWidth: 2.5,
              borderColor: currentStep.accentColor,
              opacity: pulseAnim,
              ...(Platform.OS === 'web'
                ? ({
                    boxShadow: `0 0 0 2px rgba(9, 13, 22, 0.7), 0 0 24px ${currentStep.accentColor}88`,
                  } as unknown as ViewStyle)
                : {
                    shadowColor: currentStep.accentColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.7,
                    shadowRadius: 12,
                  }),
            }}
          />
        </>
      ) : (
        <View
          pointerEvents="auto"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: SCRIM_COLOR,
          }}
        />
      )}

      {/* Interactive Tutorial Coach-Mark Card */}
      <View
        onLayout={handleTooltipLayout}
        pointerEvents="auto"
        style={[
          tooltipShadowStyle,
          {
            position: 'absolute',
            left: tooltipLeft,
            top: tooltipTop,
            width: tooltipWidth,
            zIndex: 110,
            elevation: 28,
          },
        ]}
        className="rounded-3xl border border-[#2D3352] bg-[#13172A]">
        {/* Directional Pointer Caret */}
        {spotlight && placement === 'bottom' && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -ARROW_SIZE / 2,
              left: arrowOffset,
              width: ARROW_SIZE,
              height: ARROW_SIZE,
              transform: [{ rotate: '45deg' }],
            }}
            className="border-l border-t border-[#2D3352] bg-[#13172A]"
          />
        )}
        {spotlight && placement === 'top' && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: -ARROW_SIZE / 2,
              left: arrowOffset,
              width: ARROW_SIZE,
              height: ARROW_SIZE,
              transform: [{ rotate: '45deg' }],
            }}
            className="border-b border-r border-[#2D3352] bg-[#13172A]"
          />
        )}
        {spotlight && placement === 'right' && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: -ARROW_SIZE / 2,
              top: arrowOffset,
              width: ARROW_SIZE,
              height: ARROW_SIZE,
              transform: [{ rotate: '45deg' }],
            }}
            className="border-b border-l border-[#2D3352] bg-[#13172A]"
          />
        )}
        {spotlight && placement === 'left' && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: -ARROW_SIZE / 2,
              top: arrowOffset,
              width: ARROW_SIZE,
              height: ARROW_SIZE,
              transform: [{ rotate: '45deg' }],
            }}
            className="border-r border-t border-[#2D3352] bg-[#13172A]"
          />
        )}

        <View
          style={{
            padding: isDesktop ? scalePx(20, scale, 16, 24) : 16,
            gap: isDesktop ? scalePx(12, scale, 10, 14) : 10,
          }}>
          {/* Top Row: Step Badge + Skip Button */}
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <View
                style={{
                  backgroundColor: `${currentStep.accentColor}22`,
                  borderColor: `${currentStep.accentColor}55`,
                }}
                className="h-8 w-8 items-center justify-center rounded-xl border">
                {renderStepIcon(currentStep.id, currentStep.accentColor, 16)}
              </View>
              <View>
                <Text
                  style={{ color: currentStep.accentColor }}
                  className="text-[10px] font-black uppercase tracking-widest">
                  {t.tutorial.badge}
                </Text>
                <Text className="text-[11px] font-bold text-slate-400">
                  {t.tutorial.stepCounter(safeIndex + 1, steps.length)}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.tutorial.skipA11y}
              onPress={onSkip}
              className="flex-row items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-white/15">
              <Text className="text-xs font-extrabold text-slate-300">{t.tutorial.skipButton}</Text>
              <X size={13} color="#CBD5E1" />
            </Pressable>
          </View>

          {/* Title & Explanation */}
          <View className="gap-1">
            <Text
              style={isDesktop ? { fontSize: scalePx(18, scale, 16, 21) } : undefined}
              className="text-base font-black text-white">
              {currentStep.title}
            </Text>
            <Text
              style={
                isDesktop
                  ? {
                      fontSize: scalePx(14, scale, 13, 16),
                      lineHeight: scalePx(20, scale, 18, 23),
                    }
                  : undefined
              }
              className="text-[13px] font-medium leading-5 text-slate-200">
              {currentStep.body}
            </Text>
          </View>

          {/* Optional Interactive Callout / Hint */}
          {currentStep.hint && (
            <View
              className={`flex-row items-center gap-2 rounded-2xl border px-3 py-2 ${
                isFinalAction
                  ? 'border-emerald-400/50 bg-emerald-500/15'
                  : 'border-sky-400/35 bg-sky-500/12'
              }`}>
              {isFinalAction ? (
                <View className="flex-row items-center gap-0.5">
                  <ArrowUp size={13} color="#4ADE80" strokeWidth={3} />
                  <ArrowDown size={13} color="#FB7185" strokeWidth={3} />
                </View>
              ) : (
                <Sparkles size={13} color="#7DD3FC" />
              )}
              <Text
                className={`flex-1 text-xs font-extrabold leading-4 ${
                  isFinalAction ? 'text-emerald-200' : 'text-sky-200'
                }`}>
                {currentStep.hint}
              </Text>
            </View>
          )}

          {/* Bottom Row: Step Progress Dots + Back / Next Buttons */}
          <View className="mt-1 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5">
              {steps.map((step, idx) => {
                const isActive = idx === safeIndex;
                const isPassed = idx < safeIndex;
                return (
                  <Pressable
                    key={step.id}
                    accessibilityRole="button"
                    accessibilityLabel={t.tutorial.stepCounter(idx + 1, steps.length)}
                    onPress={() => onStepChange(idx)}
                    className="py-1">
                    <View
                      style={{
                        width: isActive ? 18 : 7,
                        height: 7,
                        borderRadius: 999,
                        backgroundColor: isActive
                          ? currentStep.accentColor
                          : isPassed
                            ? 'rgba(74, 222, 128, 0.45)'
                            : 'rgba(148, 163, 184, 0.3)',
                      }}
                    />
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row items-center gap-2">
              {!isFirstStep && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onStepChange(Math.max(0, safeIndex - 1))}
                  className="flex-row items-center gap-1 rounded-xl border border-[#2D3352] bg-[#0B0F1E] px-3 py-2 hover:bg-[#1E293B]">
                  <ChevronLeft size={15} color="#CBD5E1" />
                  <Text className="text-xs font-extrabold text-slate-200">
                    {t.tutorial.backButton}
                  </Text>
                </Pressable>
              )}

              {!isLastStep && !isFinalAction && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onStepChange(Math.min(steps.length - 1, safeIndex + 1))}
                  className="flex-row items-center gap-1 rounded-xl border-b-2 border-emerald-700 bg-[#22C55E] px-3.5 py-2 hover:bg-[#16A34A]">
                  <Text className="text-xs font-black uppercase tracking-wider text-[#052E16]">
                    {t.tutorial.nextButton}
                  </Text>
                  <ChevronRight size={15} color="#052E16" strokeWidth={3} />
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
