import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, router } from "expo-router";
import { fetch } from "expo/fetch";
import { useQuery } from "@tanstack/react-query";
import { getSession, getGetSessionQueryKey } from "@workspace/api-client-react";
import type { Message as ApiMessage } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { supabase } from "@/lib/supabase";

interface Source {
  documentId: number;
  documentName: string;
  chunkText: string;
  relevanceScore: number;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  confidence?: number;
  streaming?: boolean;
}

let msgCounter = 0;
function genId(): string {
  msgCounter++;
  return `msg-${Date.now()}-${msgCounter}-${Math.random().toString(36).substr(2, 9)}`;
}

function apiMessageToChatMessage(m: ApiMessage): ChatMessage {
  return {
    id: genId(),
    role: m.role,
    content: m.content,
    sources: m.sources as Source[],
    confidence: m.confidenceScore ?? undefined,
  };
}

function TypingIndicator({ colors }: { colors: ReturnType<typeof import("@/hooks/useColors").useColors> }) {
  return (
    <View style={[tiStyles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <ActivityIndicator size="small" color={colors.primary} />
      <Text style={[tiStyles.text, { color: colors.mutedForeground }]}>Thinking…</Text>
    </View>
  );
}

const tiStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  text: { fontSize: 13 },
});

function MessageBubble({
  message,
  colors,
}: {
  message: ChatMessage;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  const isUser = message.role === "user";
  return (
    <View style={[bubStyles.wrapper, isUser && bubStyles.wrapperUser]}>
      <View
        style={[
          bubStyles.bubble,
          isUser
            ? { backgroundColor: colors.primary }
            : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
        ]}
      >
        <Text
          style={[
            bubStyles.text,
            { color: isUser ? "#fff" : colors.foreground },
          ]}
        >
          {message.content}
        </Text>
      </View>
      {!isUser && message.sources && message.sources.length > 0 && (
        <View style={bubStyles.sources}>
          {message.sources.slice(0, 2).map((s, i) => (
            <View key={i} style={[bubStyles.sourceChip, { backgroundColor: colors.accent, borderColor: colors.border }]}>
              <Feather name="file-text" size={10} color={colors.accentForeground} />
              <Text style={[bubStyles.sourceText, { color: colors.accentForeground }]} numberOfLines={1}>
                {s.documentName}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const bubStyles = StyleSheet.create({
  wrapper: { paddingHorizontal: 16, marginBottom: 12, alignItems: "flex-start" },
  wrapperUser: { alignItems: "flex-end" },
  bubble: {
    maxWidth: "80%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  text: { fontSize: 15, lineHeight: 22, fontFamily: "Inter_400Regular" },
  sources: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 },
  sourceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    maxWidth: 200,
  },
  sourceText: { fontSize: 11, flex: 1 },
});

export default function ChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessionId = Number(id);
  const isWeb = Platform.OS === "web";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showTyping, setShowTyping] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const { data: sessionData } = useQuery({
    queryKey: getGetSessionQueryKey(sessionId),
    queryFn: () => getSession(sessionId),
    enabled: Boolean(sessionId),
  });

  useEffect(() => {
    if (sessionData?.messages && !initialized) {
      setMessages(sessionData.messages.map(apiMessageToChatMessage));
      setInitialized(true);
    }
  }, [sessionData?.messages, initialized]);

  const handleSend = useCallback(async () => {
    if (!input.trim() || isStreaming) return;
    const question = input.trim();
    setInput("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const userMsg: ChatMessage = { id: genId(), role: "user", content: question };
    setMessages((prev) => [...prev, userMsg]);
    setIsStreaming(true);
    setShowTyping(true);

    try {
      const { data: authData } = await supabase.auth.getSession();
      const token = authData.session?.access_token;

      const baseUrl = process.env.EXPO_PUBLIC_DOMAIN
        ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
        : "";

      const response = await fetch(`${baseUrl}/api/chat/sessions/${sessionId}/ask`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ question }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No stream body");

      const decoder = new TextDecoder();
      let buffer = "";
      let fullContent = "";
      let assistantAdded = false;
      let finalSources: Source[] = [];
      let finalConfidence: number | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          try {
            const parsed = JSON.parse(raw);

            if (parsed.error) {
              setShowTyping(false);
              setMessages((prev) => [
                ...prev,
                { id: genId(), role: "assistant", content: parsed.error },
              ]);
              assistantAdded = true;
              break;
            }

            if (parsed.done) {
              finalSources = parsed.sources ?? [];
              finalConfidence = parsed.confidence;
              setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last && last.role === "assistant") {
                  updated[updated.length - 1] = {
                    ...last,
                    sources: finalSources,
                    confidence: finalConfidence,
                    streaming: false,
                  };
                }
                return updated;
              });
            } else if (parsed.content) {
              fullContent += parsed.content;
              if (!assistantAdded) {
                setShowTyping(false);
                setMessages((prev) => [
                  ...prev,
                  {
                    id: genId(),
                    role: "assistant",
                    content: fullContent,
                    streaming: true,
                  },
                ]);
                assistantAdded = true;
              } else {
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    content: fullContent,
                  };
                  return updated;
                });
              }
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    } catch (err) {
      setShowTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          id: genId(),
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setIsStreaming(false);
      setShowTyping(false);
    }
  }, [input, isStreaming, sessionId]);

  const reversedMessages = [...messages].reverse();
  const s = styles(colors);

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <View style={[s.header, { paddingTop: isWeb ? 67 : insets.top }]}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} activeOpacity={0.7}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={[s.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
            {sessionData?.title ?? "Chat"}
          </Text>
          {sessionData?.documentIds && (
            <Text style={[s.headerSub, { color: colors.mutedForeground }]}>
              {sessionData.documentIds.length} doc{sessionData.documentIds.length !== 1 ? "s" : ""}
            </Text>
          )}
        </View>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <FlatList
          data={reversedMessages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageBubble message={item} colors={colors} />}
          inverted={messages.length > 0}
          ListHeaderComponent={showTyping ? <TypingIndicator colors={colors} /> : null}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            messages.length === 0 && !showTyping ? (
              <View style={s.emptyChat}>
                <View style={[s.emptyIcon, { backgroundColor: colors.accent }]}>
                  <Feather name="message-circle" size={28} color={colors.primary} />
                </View>
                <Text style={[s.emptyTitle, { color: colors.foreground }]}>Ask anything</Text>
                <Text style={[s.emptyText, { color: colors.mutedForeground }]}>
                  Chat with your selected documents using AI
                </Text>
              </View>
            ) : null
          }
        />

        <View
          style={[
            s.inputContainer,
            {
              borderTopColor: colors.border,
              backgroundColor: colors.background,
              paddingBottom: isWeb ? 34 : insets.bottom + 8,
            },
          ]}
        >
          <View style={[s.inputRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              ref={inputRef}
              style={[s.textInput, { color: colors.foreground }]}
              placeholder="Ask a question…"
              placeholderTextColor={colors.mutedForeground}
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={2000}
              blurOnSubmit={false}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />
            <TouchableOpacity
              style={[
                s.sendBtn,
                {
                  backgroundColor: input.trim() && !isStreaming ? colors.primary : colors.muted,
                },
              ]}
              onPress={() => {
                handleSend();
                inputRef.current?.focus();
              }}
              disabled={!input.trim() || isStreaming}
              activeOpacity={0.8}
            >
              <Feather name="send" size={16} color={input.trim() && !isStreaming ? "#fff" : colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = (colors: ReturnType<typeof import("@/hooks/useColors").useColors>) =>
  StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      paddingBottom: 12,
      gap: 8,
    },
    backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
    headerCenter: { flex: 1, alignItems: "center" },
    headerTitle: { fontSize: 16, fontWeight: "600", fontFamily: "Inter_600SemiBold" },
    headerSub: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 1 },
    listContent: { paddingTop: 16 },
    emptyChat: { paddingTop: 100, alignItems: "center", paddingHorizontal: 40 },
    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    emptyTitle: { fontSize: 18, fontWeight: "600", fontFamily: "Inter_600SemiBold", marginBottom: 6 },
    emptyText: { fontSize: 14, textAlign: "center", lineHeight: 20 },
    inputContainer: {
      borderTopWidth: 1,
      paddingTop: 10,
      paddingHorizontal: 12,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      borderWidth: 1,
      borderRadius: 24,
      paddingLeft: 16,
      paddingRight: 6,
      paddingVertical: 6,
      gap: 8,
    },
    textInput: {
      flex: 1,
      fontSize: 15,
      fontFamily: "Inter_400Regular",
      maxHeight: 120,
      paddingTop: Platform.OS === "ios" ? 4 : 2,
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
  });
