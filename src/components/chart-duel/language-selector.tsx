import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View, type ViewStyle } from 'react-native';
import { Check, ChevronDown, Globe } from 'lucide-react-native';

import { SUPPORTED_LANGUAGES, useI18n, type AppLanguage } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';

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

export function LanguageSelector() {
  const { language, languageOption, setLanguage, t } = useI18n();
  const { isDesktop, scale } = useViewport();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<ComponentRef<typeof View> | null>(null);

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

  const handleSelect = (nextLanguage: AppLanguage) => {
    setLanguage(nextLanguage);
    setIsOpen(false);
  };

  if (isDesktop) {
    const triggerHeight = scalePx(44, scale, 40, 52);
    const triggerPadX = scalePx(14, scale, 12, 18);
    const triggerFontSize = scalePx(14, scale, 13, 16);
    const iconSize = scalePx(17, scale, 15, 20);
    const menuWidth = scalePx(216, scale, 196, 248);

    return (
      <View ref={containerRef} className="relative z-50">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.languageSelector.triggerA11y(languageOption.nativeLabel)}
          accessibilityState={{ expanded: isOpen }}
          onPress={() => setIsOpen((prev) => !prev)}
          style={{
            height: triggerHeight,
            paddingHorizontal: triggerPadX,
          }}
          className={`flex-row items-center gap-2 rounded-xl border ${
            isOpen
              ? 'border-emerald-400/50 bg-[#1E293B]'
              : 'border-[#1E293B] bg-[#111827] hover:border-slate-600 hover:bg-[#1E293B]'
          }`}>
          <Globe size={iconSize} color={isOpen ? '#4ADE80' : '#CBD5E1'} />
          <Text
            style={{ fontSize: triggerFontSize }}
            className="font-extrabold tracking-wide text-slate-200">
            {languageOption.nativeLabel}
          </Text>
          <ChevronDown
            size={scalePx(15, scale, 14, 18)}
            color={isOpen ? '#4ADE80' : '#94A3B8'}
            style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
          />
        </Pressable>

        {isOpen && (
          <View
            style={[
              popoverShadowStyle,
              {
                width: menuWidth,
                top: triggerHeight + 8,
              },
            ]}
            className="absolute right-0 z-50 rounded-2xl border border-[#334155] bg-[#111827] p-2">
            <Text
              style={{ fontSize: scalePx(11, scale, 11, 13) }}
              className="px-3 pb-2 pt-1 font-extrabold uppercase tracking-widest text-slate-400">
              {t.languageSelector.menuTitle}
            </Text>

            <View className="gap-1">
              {SUPPORTED_LANGUAGES.map((option) => {
                const isSelected = option.code === language;
                return (
                  <Pressable
                    key={option.code}
                    accessibilityRole="menuitem"
                    accessibilityLabel={t.languageSelector.optionA11y(option.nativeLabel, isSelected)}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => handleSelect(option.code)}
                    className={`flex-row items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 ${
                      isSelected
                        ? 'border-emerald-400/50 bg-emerald-500/15'
                        : 'border-transparent bg-transparent hover:bg-[#1E293B]'
                    }`}>
                    <View className="flex-row items-center gap-2.5">
                      <View
                        className={`rounded-md border px-2 py-0.5 ${
                          isSelected
                            ? 'border-emerald-400/40 bg-emerald-500/20'
                            : 'border-[#1E293B] bg-[#090D16]'
                        }`}>
                        <Text
                          style={{ fontSize: scalePx(11, scale, 10, 13) }}
                          className={`font-black tracking-wider ${
                            isSelected ? 'text-emerald-200' : 'text-slate-400'
                          }`}>
                          {option.shortLabel}
                        </Text>
                      </View>
                      <Text
                        style={{ fontSize: scalePx(14, scale, 13, 16) }}
                        className={`font-extrabold ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                        {option.nativeLabel}
                      </Text>
                    </View>

                    {isSelected ? <Check size={scalePx(16, scale, 14, 18)} color="#4ADE80" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  }

  return (
    <View ref={containerRef} className="relative z-50">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.languageSelector.triggerA11y(languageOption.nativeLabel)}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((prev) => !prev)}
        className={`h-10 flex-row items-center gap-1.5 rounded-xl border px-2.5 ${
          isOpen
            ? 'border-emerald-400/50 bg-[#1E293B]'
            : 'border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]'
        }`}>
        <Globe size={15} color={isOpen ? '#4ADE80' : '#CBD5E1'} />
        <Text className="text-xs font-extrabold tracking-wide text-slate-200">
          {languageOption.shortLabel}
        </Text>
        <ChevronDown
          size={13}
          color={isOpen ? '#4ADE80' : '#94A3B8'}
          style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
        />
      </Pressable>

      {isOpen && (
        <View
          style={popoverShadowStyle}
          className="absolute right-0 top-12 z-50 w-44 rounded-2xl border border-[#334155] bg-[#111827] p-1.5">
          <Text className="px-2.5 pb-1.5 pt-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
            {t.languageSelector.menuTitle}
          </Text>

          <View className="gap-1">
            {SUPPORTED_LANGUAGES.map((option) => {
              const isSelected = option.code === language;
              return (
                <Pressable
                  key={option.code}
                  accessibilityRole="menuitem"
                  accessibilityLabel={t.languageSelector.optionA11y(option.nativeLabel, isSelected)}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => handleSelect(option.code)}
                  className={`flex-row items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                    isSelected
                      ? 'border-emerald-400/50 bg-emerald-500/15'
                      : 'border-transparent bg-transparent hover:bg-[#1E293B]'
                  }`}>
                  <View className="flex-row items-center gap-2">
                    <View
                      className={`rounded-md border px-1.5 py-0.5 ${
                        isSelected
                          ? 'border-emerald-400/40 bg-emerald-500/20'
                          : 'border-[#1E293B] bg-[#090D16]'
                      }`}>
                      <Text
                        className={`text-[10px] font-black tracking-wider ${
                          isSelected ? 'text-emerald-200' : 'text-slate-400'
                        }`}>
                        {option.shortLabel}
                      </Text>
                    </View>
                    <Text
                      className={`text-xs font-extrabold ${
                        isSelected ? 'text-white' : 'text-slate-300'
                      }`}>
                      {option.nativeLabel}
                    </Text>
                  </View>

                  {isSelected ? <Check size={14} color="#4ADE80" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}
