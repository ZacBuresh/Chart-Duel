import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import {
  AlertCircle,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Mail,
  MessageSquare,
  Music,
  Send,
  X,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';
import {
  buildFeedbackMailtoUrl,
  getFeedbackEmail,
  submitPlayerFeedback,
  trackFeatureUsed,
  type FeedbackTopic,
  type SubmitFeedbackResult,
} from '../../../services/monitoring';

interface FeedbackModalProps {
  visible: boolean;
  onClose: () => void;
  initialTopic?: FeedbackTopic;
  associatedEventId?: string | null;
  screen?: string;
}

const TOPIC_IDS: readonly FeedbackTopic[] = ['bug', 'idea', 'song', 'other'];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function TopicIcon({ topic, active }: { topic: FeedbackTopic; active: boolean }) {
  const color = active ? '#4ADE80' : '#94A3B8';
  if (topic === 'bug') return <Bug size={13} color={color} />;
  if (topic === 'idea') return <Lightbulb size={13} color={color} />;
  if (topic === 'song') return <Music size={13} color={color} />;
  return <MessageSquare size={13} color={color} />;
}

function FeedbackModalBody({
  onClose,
  initialTopic = 'bug',
  associatedEventId = null,
  screen = 'home',
}: Omit<FeedbackModalProps, 'visible'>) {
  const { t } = useI18n();
  const { isDesktop, width, scale } = useViewport();
  const [topic, setTopic] = useState<FeedbackTopic>(initialTopic);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitFeedbackResult | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const feedbackEmail = getFeedbackEmail();
  const activeTopicCopy = t.feedback.topics[topic];

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    const trimmedMessage = message.trim();
    const trimmedEmail = email.trim();

    if (trimmedMessage.length < 4) {
      setErrorText(t.feedback.validationTooShort);
      return;
    }

    if (trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail)) {
      setErrorText(t.feedback.validationInvalidEmail);
      return;
    }

    setErrorText(null);
    setSubmitting(true);

    try {
      const submission = await submitPlayerFeedback({
        topic,
        message: trimmedMessage,
        name: name.trim() || undefined,
        email: trimmedEmail || undefined,
        associatedEventId,
        screen,
      });

      if (submission.ok) {
        trackFeatureUsed('feedback_submit', { topic, screen });
        setResult(submission);
      } else {
        setErrorText(
          feedbackEmail ? t.feedback.errorNotConnectedWithEmail : t.feedback.errorNotConfigured
        );
      }
    } catch {
      setErrorText(feedbackEmail ? t.feedback.errorSendFailedWithEmail : t.feedback.errorSendFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEmail = async () => {
    const mailtoUrl = buildFeedbackMailtoUrl({
      topic,
      topicLabel: activeTopicCopy.label,
      message,
      defaultGreeting: t.feedback.emailDefaultGreeting,
      associatedEventId,
    });
    if (!mailtoUrl) return;
    try {
      await Linking.openURL(mailtoUrl);
    } catch {
      setErrorText(t.feedback.errorOpenEmailApp(feedbackEmail ?? ''));
    }
  };

  const handleCopyEmail = async () => {
    if (!feedbackEmail) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(feedbackEmail);
        setCopiedEmail(true);
        setTimeout(() => setCopiedEmail(false), 2000);
      } catch {
        setErrorText(t.feedback.errorOpenEmailApp(feedbackEmail));
      }
    }
  };

  const modalCardStyle = isDesktop
    ? {
        width: '100%' as const,
        maxWidth: Math.min(width - 48, scalePx(640, scale, 520, 740)),
        padding: scalePx(32, scale, 24, 40),
      }
    : undefined;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-black/75">
      <ScrollView
        contentContainerClassName="flex-grow items-center justify-center px-4 pt-4 pb-10"
        style={
          Platform.OS === 'web'
            ? ({
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              } as unknown as object)
            : undefined
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
          <View
            style={modalCardStyle}
            className={
              isDesktop
                ? 'rounded-3xl border border-[#1E293B] bg-[#111827] shadow-2xl'
                : 'w-full max-w-md rounded-3xl border border-[#1E293B] bg-[#111827] p-6'
            }>
            {/* Header */}
            <View className="mb-4 flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15">
                  <MessageSquare size={18} color="#4ADE80" />
                </View>
                <View className="flex-1">
                  <Text className="text-lg font-black text-white">{t.feedback.title}</Text>
                  <Text className="text-xs text-slate-400">{t.feedback.subtitle}</Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.feedback.closeA11y}
                onPress={handleClose}
                className="rounded-full bg-white/10 p-1.5 hover:bg-white/20">
                <X size={18} color="#CBD5E1" />
              </Pressable>
            </View>

            {result?.ok ? (
              <View className="items-center py-4">
                <View className="mb-3 h-14 w-14 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/15">
                  <CheckCircle2 size={28} color="#4ADE80" />
                </View>
                <Text className="text-center text-lg font-black text-white">
                  {t.feedback.thanksTitle}
                </Text>
                <Text className="mt-1.5 text-center text-sm leading-5 text-slate-300">
                  {email.trim() ? t.feedback.thanksWithEmail : t.feedback.thanksWithoutEmail}
                </Text>

                {result.delivery === 'dev_preview' ? (
                  <View className="mt-4 w-full rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3">
                    <Text className="text-center text-xs leading-4 text-amber-200">
                      {t.feedback.devPreviewNote}
                    </Text>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={handleClose}
                  className="mt-5 w-full items-center rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
                  <Text className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                    {t.feedback.backButton}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="gap-4">
                {associatedEventId ? (
                  <View className="flex-row items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5">
                    <Bug size={14} color="#FBBF24" />
                    <Text className="flex-1 text-xs font-semibold text-amber-200">
                      {t.feedback.crashAttachedNote}
                    </Text>
                  </View>
                ) : null}

                {/* Topic selector */}
                <View className="gap-2">
                  <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                    {t.feedback.topicLabel}
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {TOPIC_IDS.map((topicId) => {
                      const active = topicId === topic;
                      return (
                        <Pressable
                          key={topicId}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setTopic(topicId)}
                          className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/20'
                              : 'border-[#1E293B] bg-[#090D16] hover:bg-[#1E293B]/60'
                          }`}>
                          <TopicIcon topic={topicId} active={active} />
                          <Text
                            className={`text-xs font-extrabold ${
                              active ? 'text-emerald-200' : 'text-slate-300'
                            }`}>
                            {t.feedback.topics[topicId].label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Message */}
                <View className="gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      {t.feedback.messageLabel}
                    </Text>
                    <Text className="text-[11px] text-slate-500">{message.length}/1500</Text>
                  </View>
                  <TextInput
                    value={message}
                    onChangeText={setMessage}
                    placeholder={activeTopicCopy.placeholder}
                    placeholderTextColor="#64748B"
                    multiline
                    maxLength={1500}
                    textAlignVertical="top"
                    style={
                      isDesktop
                        ? {
                            fontSize: scalePx(15, scale, 14, 17),
                            minHeight: scalePx(132, scale, 116, 160),
                          }
                        : undefined
                    }
                    className="min-h-[108px] rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 text-sm text-white"
                  />
                </View>

                {/* Optional Contact Fields */}
                <View className={isDesktop ? 'flex-row gap-3.5' : 'gap-3'}>
                  <View className={isDesktop ? 'flex-1 gap-1.5' : 'gap-1.5'}>
                    <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      {t.feedback.emailLabel}
                    </Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder={t.feedback.emailPlaceholder}
                      placeholderTextColor="#64748B"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={isDesktop ? { fontSize: scalePx(15, scale, 14, 17) } : undefined}
                      className="rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 text-sm text-white"
                    />
                  </View>

                  <View className={isDesktop ? 'flex-1 gap-1.5' : 'gap-1.5'}>
                    <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      {t.feedback.nameLabel}
                    </Text>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder={t.feedback.namePlaceholder}
                      placeholderTextColor="#64748B"
                      maxLength={80}
                      style={isDesktop ? { fontSize: scalePx(15, scale, 14, 17) } : undefined}
                      className="rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 text-sm text-white"
                    />
                  </View>
                </View>

                {errorText ? (
                  <View className="flex-row items-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5">
                    <AlertCircle size={15} color="#FB7185" />
                    <Text className="flex-1 text-xs leading-4 text-rose-200">{errorText}</Text>
                  </View>
                ) : null}

                {/* Submit CTA */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.feedback.submitA11y}
                  disabled={submitting}
                  onPress={handleSubmit}
                  className={`flex-row items-center justify-center gap-2 rounded-2xl bg-[#22C55E] py-3.5 ${
                    submitting ? 'opacity-65' : 'hover:bg-[#16A34A]'
                  }`}>
                  {submitting ? (
                    <ActivityIndicator size="small" color="#052E16" />
                  ) : (
                    <Send size={16} color="#052E16" />
                  )}
                  <Text className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                    {submitting ? t.feedback.sendingButton : t.feedback.sendButton}
                  </Text>
                </Pressable>

                {/* Optional Direct Email Fallback + One-Tap Copy */}
                {feedbackEmail ? (
                  <View className="flex-row items-stretch gap-2">
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={t.feedback.emailDirectA11y(feedbackEmail)}
                      onPress={handleOpenEmail}
                      className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 hover:bg-[#1E293B]/60">
                      <Mail size={14} color="#94A3B8" />
                      <Text className="text-xs font-bold text-slate-300" numberOfLines={1}>
                        {t.feedback.emailDirectPrefix}
                        <Text className="text-emerald-300">{feedbackEmail}</Text>
                        {t.feedback.emailDirectSuffix}
                      </Text>
                    </Pressable>

                    {Platform.OS === 'web' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.feedback.copyEmailA11y(feedbackEmail)}
                        onPress={handleCopyEmail}
                        className="flex-row items-center justify-center gap-1 rounded-2xl border border-[#1E293B] bg-[#090D16] px-3 py-3 hover:bg-[#1E293B]/60">
                        {copiedEmail ? (
                          <Check size={13} color="#4ADE80" />
                        ) : (
                          <Copy size={13} color="#94A3B8" />
                        )}
                        <Text
                          className={`text-xs font-extrabold ${
                            copiedEmail ? 'text-emerald-300' : 'text-slate-300'
                          }`}>
                          {copiedEmail ? t.feedback.copiedEmailButton : t.feedback.copyEmailButton}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : __DEV__ ? (
                  <Text className="text-center text-[11px] text-slate-500">
                    {t.feedback.devMailtoTip}
                  </Text>
                ) : null}
              </View>
            )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FeedbackModal({
  visible,
  onClose,
  initialTopic = 'bug',
  associatedEventId = null,
  screen = 'home',
}: FeedbackModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <FeedbackModalBody
          onClose={onClose}
          initialTopic={initialTopic}
          associatedEventId={associatedEventId}
          screen={screen}
        />
      ) : null}
    </Modal>
  );
}
