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
  CheckCircle2,
  Lightbulb,
  Mail,
  MessageSquare,
  Music,
  Send,
  X,
} from 'lucide-react-native';

import {
  buildFeedbackMailtoUrl,
  getFeedbackEmail,
  submitPlayerFeedback,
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

const TOPICS: {
  id: FeedbackTopic;
  label: string;
  placeholder: string;
}[] = [
  {
    id: 'bug',
    label: 'Bug',
    placeholder: 'What went wrong? Mention the category or card if you remember.',
  },
  {
    id: 'idea',
    label: 'Idea',
    placeholder: 'Share a mode, feature, or tweak you would love to see in Chart Duel.',
  },
  {
    id: 'song',
    label: 'Song / Chart',
    placeholder: 'Spotted a broken snippet, wrong artist, or weird matchup? Let us know.',
  },
  {
    id: 'other',
    label: 'Other',
    placeholder: 'Say hi or share any thoughts about Chart Duel.',
  },
];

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
  const [topic, setTopic] = useState<FeedbackTopic>(initialTopic);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitFeedbackResult | null>(null);

  const feedbackEmail = getFeedbackEmail();
  const activeTopicMeta = TOPICS.find((item) => item.id === topic) ?? TOPICS[0];

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async () => {
    const trimmedMessage = message.trim();
    const trimmedEmail = email.trim();

    if (trimmedMessage.length < 4) {
      setErrorText('Please enter at least a few words before sending.');
      return;
    }

    if (trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail)) {
      setErrorText('That reply email looks invalid — fix it or leave it blank.');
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
        setResult(submission);
      } else {
        setErrorText(
          feedbackEmail
            ? 'In-app feedback is not connected yet. Use the direct email button below instead.'
            : 'In-app feedback is not configured yet. Add EXPO_PUBLIC_SENTRY_DSN or EXPO_PUBLIC_FEEDBACK_EMAIL.'
        );
      }
    } catch {
      setErrorText(
        feedbackEmail
          ? 'Could not send feedback right now. Try again or use the email button below.'
          : 'Could not send feedback right now. Please try again in a moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEmail = async () => {
    const mailtoUrl = buildFeedbackMailtoUrl({
      topic,
      message,
      associatedEventId,
    });
    if (!mailtoUrl) return;
    try {
      await Linking.openURL(mailtoUrl);
    } catch {
      setErrorText(`Could not open your email app. You can write to ${feedbackEmail} directly.`);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-black/75">
      <ScrollView
        contentContainerClassName="flex-grow items-center justify-center p-4"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
          <View className="w-full max-w-md rounded-3xl border border-[#1E293B] bg-[#111827] p-6">
            {/* Header */}
            <View className="mb-4 flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15">
                  <MessageSquare size={18} color="#4ADE80" />
                </View>
                <View className="flex-1">
                  <Text className="text-lg font-black text-white">Send Feedback</Text>
                  <Text className="text-xs text-slate-400">
                    Report a bug, song issue, or feature idea
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close feedback modal"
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
                  Thanks for the note!
                </Text>
                <Text className="mt-1.5 text-center text-sm leading-5 text-slate-300">
                  {email.trim()
                    ? 'Your feedback was logged with device context. We can follow up at the email you provided.'
                    : 'Your feedback was logged with device context so we can improve Chart Duel.'}
                </Text>

                {result.delivery === 'dev_preview' ? (
                  <View className="mt-4 w-full rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3">
                    <Text className="text-center text-xs leading-4 text-amber-200">
                      Dev preview mode: add EXPO_PUBLIC_SENTRY_DSN in .env to deliver live reports
                      to your Sentry inbox.
                    </Text>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={handleClose}
                  className="mt-5 w-full items-center rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
                  <Text className="text-sm font-black uppercase tracking-wider text-[#052E16]">
                    Back to Chart Duel
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="gap-4">
                {associatedEventId ? (
                  <View className="flex-row items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5">
                    <Bug size={14} color="#FBBF24" />
                    <Text className="flex-1 text-xs font-semibold text-amber-200">
                      Attached automatically to your recent crash report.
                    </Text>
                  </View>
                ) : null}

                {/* Topic selector */}
                <View className="gap-2">
                  <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                    Topic
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {TOPICS.map((item) => {
                      const active = item.id === topic;
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setTopic(item.id)}
                          className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/20'
                              : 'border-[#1E293B] bg-[#090D16] hover:bg-[#1E293B]/60'
                          }`}>
                          <TopicIcon topic={item.id} active={active} />
                          <Text
                            className={`text-xs font-extrabold ${
                              active ? 'text-emerald-200' : 'text-slate-300'
                            }`}>
                            {item.label}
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
                      Message
                    </Text>
                    <Text className="text-[11px] text-slate-500">{message.length}/1500</Text>
                  </View>
                  <TextInput
                    value={message}
                    onChangeText={setMessage}
                    placeholder={activeTopicMeta.placeholder}
                    placeholderTextColor="#64748B"
                    multiline
                    maxLength={1500}
                    textAlignVertical="top"
                    className="min-h-[108px] rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 text-sm text-white"
                  />
                </View>

                {/* Optional Contact Fields */}
                <View className="gap-3">
                  <View className="gap-1.5">
                    <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      Your Email (Optional)
                    </Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com — if you'd like a reply"
                      placeholderTextColor="#64748B"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      className="rounded-2xl border border-[#1E293B] bg-[#090D16] px-3.5 py-3 text-sm text-white"
                    />
                  </View>

                  <View className="gap-1.5">
                    <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      Name or Handle (Optional)
                    </Text>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder="Optional"
                      placeholderTextColor="#64748B"
                      maxLength={80}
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
                  accessibilityLabel="Submit feedback"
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
                    {submitting ? 'Sending...' : 'Send Feedback'}
                  </Text>
                </Pressable>

                {/* Optional Direct Email Fallback */}
                {feedbackEmail ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={`Email ${feedbackEmail} directly`}
                    onPress={handleOpenEmail}
                    className="flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] px-4 py-3 hover:bg-[#1E293B]/60">
                    <Mail size={14} color="#94A3B8" />
                    <Text className="text-xs font-bold text-slate-300">
                      Or email <Text className="text-emerald-300">{feedbackEmail}</Text> directly
                    </Text>
                  </Pressable>
                ) : __DEV__ ? (
                  <Text className="text-center text-[11px] text-slate-500">
                    Tip: set EXPO_PUBLIC_FEEDBACK_EMAIL in .env to also show a direct mailto link.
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
