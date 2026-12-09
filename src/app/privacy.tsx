import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import {
  ArrowLeft,
  HardDrive,
  Lock,
  MessageSquare,
  Music,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { LanguageSelector } from '@/components/chart-duel/language-selector';
import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../hooks/useViewport';

interface PolicySectionProps {
  icon: React.ReactNode;
  title: string;
  body: string;
}

function PolicySection({ icon, title, body }: PolicySectionProps) {
  return (
    <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-4">
      <View className="mb-2 flex-row items-center gap-2.5">
        <View className="h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10">
          {icon}
        </View>
        <Text className="flex-1 text-base font-extrabold text-white">{title}</Text>
      </View>
      <Text className="text-sm leading-6 text-slate-300">{body}</Text>
    </View>
  );
}

export default function PrivacyScreen() {
  const { t } = useI18n();
  const { isDesktop, width, scale } = useViewport();
  const [showFeedback, setShowFeedback] = useState(false);

  const maxWidth = isDesktop ? Math.min(width - 48, scalePx(820, scale, 680, 920)) : 480;

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: isDesktop ? 28 : 20,
          paddingTop: isDesktop ? 28 : 16,
          paddingBottom: Platform.OS === 'web' ? 40 : 28,
          alignItems: 'center',
        }}
        showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth }} className="gap-4">
          {/* Top Bar */}
          <View className="z-40 flex-row items-center justify-between gap-3">
            <Link href="/" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t.privacy.backToHomeA11y}
                className="flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827] px-3.5 py-2 hover:bg-[#1E293B]">
                <ArrowLeft size={16} color="#CBD5E1" />
                <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  {t.privacy.backToHome}
                </Text>
              </Pressable>
            </Link>

            <LanguageSelector />
          </View>

          {/* Hero Card */}
          <View className="rounded-3xl border border-emerald-500/35 bg-[#111827] p-5">
            <View className="mb-3 self-start flex-row items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1">
              <ShieldCheck size={13} color="#4ADE80" />
              <Text className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">
                {t.privacy.badge}
              </Text>
            </View>
            <Text className="text-2xl font-black tracking-tight text-white">
              {t.privacy.title}
            </Text>
            <Text className="mt-2 text-sm leading-6 text-slate-300">{t.privacy.subtitle}</Text>
          </View>

          {/* Policy Sections */}
          <PolicySection
            icon={<Sparkles size={16} color="#4ADE80" />}
            title={t.privacy.aboutTitle}
            body={t.privacy.aboutBody}
          />

          <PolicySection
            icon={<HardDrive size={16} color="#38BDF8" />}
            title={t.privacy.localStorageTitle}
            body={t.privacy.localStorageBody}
          />

          <PolicySection
            icon={<ShieldCheck size={16} color="#A78BFA" />}
            title={t.privacy.monitoringTitle}
            body={t.privacy.monitoringBody}
          />

          <PolicySection
            icon={<Music size={16} color="#FBBF24" />}
            title={t.privacy.mediaTitle}
            body={t.privacy.mediaBody}
          />

          <PolicySection
            icon={<Lock size={16} color="#34D399" />}
            title={t.privacy.permissionsTitle}
            body={t.privacy.permissionsBody}
          />

          {/* Contact / Feedback Card */}
          <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-4">
            <View className="mb-2 flex-row items-center gap-2.5">
              <View className="h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10">
                <MessageSquare size={16} color="#4ADE80" />
              </View>
              <Text className="flex-1 text-base font-extrabold text-white">
                {t.privacy.contactTitle}
              </Text>
            </View>
            <Text className="text-sm leading-6 text-slate-300">{t.privacy.contactBody}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowFeedback(true)}
              className="mt-3.5 flex-row items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-3 hover:bg-[#16A34A]">
              <MessageSquare size={15} color="#052E16" />
              <Text className="text-xs font-black uppercase tracking-wider text-[#052E16]">
                {t.privacy.contactButton}
              </Text>
            </Pressable>
          </View>

          <Text className="pt-1 text-center text-xs text-slate-500">{t.privacy.lastUpdated}</Text>
        </View>
      </ScrollView>

      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        screen="privacy"
      />
    </SafeAreaView>
  );
}
