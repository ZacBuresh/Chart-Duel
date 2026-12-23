import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BarChart3, ChevronDown } from 'lucide-react-native';

import { scalePx } from '../../../hooks/useViewport';
import type { RankGrade } from '../../../services/scoring';
import { DAILY_RANK_GRADES, type DailyRankHistory } from '../../../services/storage';

interface RankHistoryChartProps {
  history: DailyRankHistory;
  currentGrade?: RankGrade;
  title: string;
  totalLabel: string;
  yAxisLabel: string;
  emptyHint?: string;
  compact?: boolean;
  nested?: boolean;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  desktopScale?: number;
}

const RANK_BAR_STYLES: Record<
  RankGrade,
  {
    barBg: string;
    activeBarBg: string;
    activeBorder: string;
    countText: string;
    activePill: string;
    activePillText: string;
  }
> = {
  S: {
    barBg: 'bg-amber-400/75',
    activeBarBg: 'bg-amber-400',
    activeBorder: 'border-amber-200',
    countText: 'text-amber-300',
    activePill: 'border-amber-400/70 bg-amber-500/25',
    activePillText: 'text-amber-200',
  },
  A: {
    barBg: 'bg-emerald-400/75',
    activeBarBg: 'bg-emerald-400',
    activeBorder: 'border-emerald-200',
    countText: 'text-emerald-300',
    activePill: 'border-emerald-400/70 bg-emerald-500/25',
    activePillText: 'text-emerald-200',
  },
  B: {
    barBg: 'bg-sky-400/75',
    activeBarBg: 'bg-sky-400',
    activeBorder: 'border-sky-200',
    countText: 'text-sky-300',
    activePill: 'border-sky-400/70 bg-sky-500/25',
    activePillText: 'text-sky-200',
  },
  C: {
    barBg: 'bg-violet-400/75',
    activeBarBg: 'bg-violet-400',
    activeBorder: 'border-violet-200',
    countText: 'text-violet-300',
    activePill: 'border-violet-400/70 bg-violet-500/25',
    activePillText: 'text-violet-200',
  },
  D: {
    barBg: 'bg-orange-400/75',
    activeBarBg: 'bg-orange-400',
    activeBorder: 'border-orange-200',
    countText: 'text-orange-300',
    activePill: 'border-orange-400/70 bg-orange-500/25',
    activePillText: 'text-orange-200',
  },
  F: {
    barBg: 'bg-rose-400/75',
    activeBarBg: 'bg-rose-400',
    activeBorder: 'border-rose-200',
    countText: 'text-rose-300',
    activePill: 'border-rose-400/70 bg-rose-500/25',
    activePillText: 'text-rose-200',
  },
};

function computeYAxisScale(maxCount: number): { yMax: number; ticks: [number, number, number] } {
  if (maxCount <= 2) return { yMax: 2, ticks: [2, 1, 0] };
  if (maxCount <= 4) return { yMax: 4, ticks: [4, 2, 0] };
  if (maxCount <= 6) return { yMax: 6, ticks: [6, 3, 0] };
  if (maxCount <= 10) return { yMax: 10, ticks: [10, 5, 0] };

  const baseStep = Math.pow(10, Math.floor(Math.log10(maxCount / 2)));
  const multipliers = [1, 1.5, 2, 2.5, 5, 10];
  let halfStep = Math.ceil(maxCount / 2);

  for (const mult of multipliers) {
    const candidate = Math.ceil(baseStep * mult);
    if (candidate * 2 >= maxCount) {
      halfStep = candidate;
      break;
    }
  }

  return {
    yMax: halfStep * 2,
    ticks: [halfStep * 2, halfStep, 0],
  };
}

export function RankHistoryChart({
  history,
  currentGrade,
  title,
  totalLabel,
  yAxisLabel,
  emptyHint,
  compact = false,
  nested = false,
  collapsible = false,
  defaultExpanded = false,
  desktopScale,
}: RankHistoryChartProps) {
  const [expanded, setExpanded] = useState(!collapsible || defaultExpanded);
  const isExpanded = collapsible ? expanded : true;
  const isDesktop = typeof desktopScale === 'number';
  const maxCount = Math.max(...DAILY_RANK_GRADES.map((grade) => history.counts[grade] ?? 0), 0);
  const { yMax, ticks } = computeYAxisScale(maxCount);

  const plotHeight = compact
    ? isDesktop
      ? scalePx(84, desktopScale, 72, 98)
      : 72
    : isDesktop
      ? scalePx(116, desktopScale, 96, 136)
      : 100;
  const countLabelHeight = compact
    ? isDesktop
      ? scalePx(16, desktopScale, 14, 18)
      : 14
    : isDesktop
      ? scalePx(18, desktopScale, 16, 20)
      : 16;
  const barAreaHeight = plotHeight - countLabelHeight;
  const cardPadding = compact
    ? isDesktop
      ? scalePx(14, desktopScale, 12, 18)
      : 12
    : isDesktop
      ? scalePx(16, desktopScale, 14, 20)
      : 14;
  const titleSize = isDesktop ? scalePx(12, desktopScale, 11, 14) : 11;
  const tickFontSize = isDesktop ? scalePx(11, desktopScale, 10, 12) : 10;
  const countFontSize = compact
    ? isDesktop
      ? scalePx(11, desktopScale, 10, 13)
      : 10
    : isDesktop
      ? scalePx(12, desktopScale, 11, 14)
      : 11;
  const xLabelSize = isDesktop ? scalePx(12, desktopScale, 11, 14) : 11;

  const headerContent = (
    <View
      className={`${isExpanded ? (compact ? 'mb-2' : 'mb-3') : ''} flex-row items-center justify-between gap-2`}>
      <View className="flex-row items-center gap-1.5">
        <BarChart3 size={isDesktop ? scalePx(15, desktopScale, 14, 18) : 14} color="#34D399" />
        <Text
          style={{ fontSize: titleSize }}
          className="font-extrabold uppercase tracking-widest text-slate-300">
          {title}
        </Text>
      </View>

      <View className="flex-row items-center gap-1.5">
        <View
          className={`rounded-full border border-[#1E293B] px-2.5 py-0.5 ${
            nested ? 'bg-[#111827]' : 'bg-[#090D16]'
          }`}>
          <Text
            style={{
              fontSize: tickFontSize,
              fontVariant: ['tabular-nums'],
            }}
            className="font-bold text-slate-400">
            {totalLabel}
          </Text>
        </View>
        {collapsible ? (
          <View
            style={{
              transform: [{ rotate: isExpanded ? '180deg' : '0deg' }],
            }}>
            <ChevronDown size={isDesktop ? scalePx(16, desktopScale, 14, 18) : 15} color="#94A3B8" />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <View
      style={{ padding: cardPadding }}
      className={`rounded-2xl border border-[#1E293B] ${nested ? 'bg-[#090D16]' : 'bg-[#111827]'}`}>
      {/* Header (Toggleable Dropdown when collapsible) */}
      {collapsible ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityState={{ expanded: isExpanded }}
          onPress={() => setExpanded((prev) => !prev)}
          className="active:opacity-80">
          {headerContent}
        </Pressable>
      ) : (
        headerContent
      )}

      {isExpanded ? (
        <>
          {/* Chart Area: Y-Axis + Bars */}
      <View className="flex-row items-end gap-2">
        {/* Y-Axis Column */}
        <View style={{ width: 36, height: plotHeight }} className="justify-between">
          <Text
            style={{
              fontSize: tickFontSize - 1,
              lineHeight: countLabelHeight,
            }}
            className="text-right font-semibold uppercase text-slate-500"
            numberOfLines={1}>
            {yAxisLabel}
          </Text>
          <View style={{ height: barAreaHeight }} className="justify-between">
            {ticks.map((tick) => (
              <Text
                key={tick}
                style={{
                  fontSize: tickFontSize,
                  fontVariant: ['tabular-nums'],
                }}
                className="text-right font-mono font-bold leading-none text-slate-500">
                {tick}
              </Text>
            ))}
          </View>
        </View>

        {/* Plot Area with Gridlines + Vertical Bars */}
        <View className="flex-1">
          <View style={{ height: plotHeight }} className="relative justify-end">
            {/* Horizontal gridlines aligned with barAreaHeight */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: barAreaHeight,
              }}
              className="justify-between">
              <View className="border-t border-dashed border-[#1E293B]" />
              <View className="border-t border-dashed border-[#1E293B]" />
              <View className="border-t border-[#334155]" />
            </View>

            {/* 6 Rank Columns */}
            <View className="flex-row items-end gap-2 px-1">
              {DAILY_RANK_GRADES.map((grade) => {
                const count = history.counts[grade] ?? 0;
                const isCurrent = grade === currentGrade;
                const style = RANK_BAR_STYLES[grade];
                const rawHeight = yMax > 0 ? Math.round((count / yMax) * barAreaHeight) : 0;
                const barHeight = count > 0 ? Math.max(8, Math.min(barAreaHeight, rawHeight)) : 3;

                return (
                  <View key={grade} className="flex-1 items-center justify-end">
                    <Text
                      style={{
                        fontSize: countFontSize,
                        height: countLabelHeight,
                        lineHeight: countLabelHeight,
                        fontVariant: ['tabular-nums'],
                      }}
                      className={`font-mono font-extrabold ${
                        count > 0
                          ? isCurrent
                            ? style.countText
                            : 'text-slate-200'
                          : 'text-slate-600'
                      }`}>
                      {count}
                    </Text>

                    <View
                      style={{ height: barHeight }}
                      className={`w-full max-w-[38px] rounded-t-lg ${
                        count > 0
                          ? isCurrent
                            ? `${style.activeBarBg} border border-b-0 ${style.activeBorder}`
                            : style.barBg
                          : 'bg-[#1E293B]'
                      }`}
                    />
                  </View>
                );
              })}
            </View>
          </View>

          {/* X-Axis Labels (S, A, B, C, D, F) */}
          <View className={`${compact ? 'mt-1.5' : 'mt-2'} flex-row items-center gap-2 px-1`}>
            {DAILY_RANK_GRADES.map((grade) => {
              const isCurrent = currentGrade !== undefined && grade === currentGrade;
              const style = RANK_BAR_STYLES[grade];

              return (
                <View key={grade} className="flex-1 items-center">
                  <View
                    className={`min-w-[26px] items-center justify-center rounded-md border px-1.5 py-0.5 ${
                      isCurrent ? style.activePill : 'border-transparent bg-transparent'
                    }`}>
                    <Text
                      style={{ fontSize: xLabelSize }}
                      className={`font-black ${
                        isCurrent ? style.activePillText : 'text-slate-400'
                      }`}>
                      {grade}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {history.totalCompleted === 0 && emptyHint ? (
        <Text
          style={{ fontSize: tickFontSize }}
          className="mt-2 text-center font-medium text-slate-500">
          {emptyHint}
        </Text>
      ) : null}
        </>
      ) : null}
    </View>
  );
}
