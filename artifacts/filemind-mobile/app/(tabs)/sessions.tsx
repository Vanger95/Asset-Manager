import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Platform,
  Modal,
  TextInput,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  listSessions,
  listDocuments,
  useCreateSession,
  useDeleteSession,
  getListSessionsQueryKey,
  getListDocumentsQueryKey,
} from "@workspace/api-client-react";
import type { Session, Document } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function SessionCard({
  session,
  onPress,
  onDelete,
  colors,
}: {
  session: Session;
  onPress: () => void;
  onDelete: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  return (
    <TouchableOpacity
      style={[sessStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[sessStyles.iconBox, { backgroundColor: colors.accent }]}>
        <Feather name="message-square" size={18} color={colors.primary} />
      </View>
      <View style={sessStyles.info}>
        <Text style={[sessStyles.title, { color: colors.foreground }]} numberOfLines={1}>
          {session.title}
        </Text>
        <Text style={[sessStyles.meta, { color: colors.mutedForeground }]}>
          {session.messageCount} message{session.messageCount !== 1 ? "s" : ""} ·{" "}
          {formatDate(session.updatedAt)}
        </Text>
      </View>
      <View style={sessStyles.right}>
        <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          style={sessStyles.deleteBtn}
          activeOpacity={0.7}
        >
          <Feather name="trash-2" size={14} color={colors.destructive} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const sessStyles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 10,
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, gap: 3 },
  title: { fontSize: 15, fontWeight: "600", fontFamily: "Inter_600SemiBold" },
  meta: { fontSize: 12, fontFamily: "Inter_400Regular" },
  right: { alignItems: "center", gap: 8 },
  deleteBtn: { padding: 2 },
});

function CreateSessionModal({
  visible,
  onClose,
  onCreated,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (id: number) => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  const [title, setTitle] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);

  const { data: docs } = useQuery({
    queryKey: getListDocumentsQueryKey(),
    queryFn: () => listDocuments(),
    enabled: visible,
  });

  const indexedDocs = (docs ?? []).filter((d) => d.status === "indexed");
  const createMutation = useCreateSession();

  const toggleDoc = (id: number) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    if (selectedDocIds.length === 0) {
      Alert.alert("Select documents", "Choose at least one indexed document.");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    createMutation.mutate(
      { data: { title: title.trim(), documentIds: selectedDocIds } },
      {
        onSuccess: (sess) => {
          setTitle("");
          setSelectedDocIds([]);
          onClose();
          onCreated(sess.id);
        },
        onError: () => {
          Alert.alert("Error", "Failed to create session. Please try again.");
        },
      }
    );
  };

  const isWeb = Platform.OS === "web";
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[mStyles.root, { backgroundColor: colors.background }]}>
        <View style={[mStyles.handle, { backgroundColor: colors.border }]} />
        <View style={[mStyles.header, { paddingTop: isWeb ? 20 : 8 }]}>
          <TouchableOpacity onPress={onClose} style={mStyles.cancelBtn}>
            <Feather name="x" size={22} color={colors.mutedForeground} />
          </TouchableOpacity>
          <Text style={[mStyles.headerTitle, { color: colors.foreground }]}>New Session</Text>
          <TouchableOpacity
            onPress={handleCreate}
            disabled={createMutation.isPending}
            style={[mStyles.createBtn, { backgroundColor: colors.primary, opacity: createMutation.isPending ? 0.6 : 1 }]}
          >
            {createMutation.isPending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={mStyles.createText}>Create</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
          <Text style={[mStyles.label, { color: colors.mutedForeground }]}>SESSION TITLE</Text>
          <View style={[mStyles.inputRow, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <TextInput
              style={[mStyles.input, { color: colors.foreground }]}
              placeholder="e.g. Q4 Report Analysis"
              placeholderTextColor={colors.mutedForeground}
              value={title}
              onChangeText={setTitle}
              autoFocus
            />
          </View>

          <Text style={[mStyles.label, { color: colors.mutedForeground, marginTop: 24 }]}>
            SELECT DOCUMENTS ({selectedDocIds.length} selected)
          </Text>

          {indexedDocs.length === 0 ? (
            <View style={[mStyles.emptyDocs, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="info" size={16} color={colors.mutedForeground} />
              <Text style={[mStyles.emptyDocsText, { color: colors.mutedForeground }]}>
                No indexed documents available. Upload and index documents first.
              </Text>
            </View>
          ) : (
            indexedDocs.map((doc: Document) => {
              const selected = selectedDocIds.includes(doc.id);
              return (
                <TouchableOpacity
                  key={doc.id}
                  style={[
                    mStyles.docRow,
                    {
                      backgroundColor: selected ? colors.accent : colors.card,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => toggleDoc(doc.id)}
                  activeOpacity={0.75}
                >
                  <View style={[mStyles.checkbox, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : "transparent" }]}>
                    {selected && <Feather name="check" size={12} color="#fff" />}
                  </View>
                  <Text style={[mStyles.docName, { color: colors.foreground }]} numberOfLines={1}>
                    {doc.name}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}

          <View style={{ height: isWeb ? 34 : insets.bottom + 20 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const mStyles = StyleSheet.create({
  root: { flex: 1 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  cancelBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: "600", fontFamily: "Inter_600SemiBold" },
  createBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  createText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 8 },
  inputRow: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, height: 50 },
  input: { flex: 1, fontSize: 15, height: "100%" as unknown as number },
  emptyDocs: {
    flexDirection: "row",
    gap: 8,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "flex-start",
  },
  emptyDocsText: { flex: 1, fontSize: 13, lineHeight: 18 },
  docRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  docName: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular" },
});

export default function SessionsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const isWeb = Platform.OS === "web";

  const {
    data: sessions,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: getListSessionsQueryKey(),
    queryFn: () => listSessions(),
  });

  const deleteMutation = useDeleteSession({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getListSessionsQueryKey() }),
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleDelete = useCallback(
    (session: Session) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Alert.alert("Delete Session", `Remove "${session.title}" and all its messages?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate({ id: session.id }),
        },
      ]);
    },
    [deleteMutation]
  );

  const handleCreated = useCallback(
    (id: number) => {
      qc.invalidateQueries({ queryKey: getListSessionsQueryKey() });
      router.push(`/chat/${id}`);
    },
    [qc]
  );

  const s = styles(colors);
  const topPad = isWeb ? 67 : insets.top;

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <View style={[s.header, { paddingTop: topPad + 12 }]}>
        <View>
          <Text style={[s.title, { color: colors.foreground }]}>Sessions</Text>
          <Text style={[s.subtitle, { color: colors.mutedForeground }]}>
            {sessions ? `${sessions.length} conversation${sessions.length !== 1 ? "s" : ""}` : ""}
          </Text>
        </View>
        <TouchableOpacity
          style={[s.newBtn, { backgroundColor: colors.primary }]}
          onPress={() => setShowModal(true)}
          activeOpacity={0.8}
        >
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={sessions ?? []}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <SessionCard
              session={item}
              onPress={() => router.push(`/chat/${item.id}`)}
              onDelete={() => handleDelete(item)}
              colors={colors}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={[
            s.list,
            !sessions?.length && s.listEmpty,
            { paddingBottom: isWeb ? 34 : insets.bottom + 80 },
          ]}
          scrollEnabled={!!(sessions && sessions.length > 0)}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={s.emptyState}>
              <View style={[s.emptyIcon, { backgroundColor: colors.accent }]}>
                <Feather name="message-square" size={32} color={colors.primary} />
              </View>
              <Text style={[s.emptyTitle, { color: colors.foreground }]}>No sessions yet</Text>
              <Text style={[s.emptyText, { color: colors.mutedForeground }]}>
                Create a session to start chatting with your documents
              </Text>
              <TouchableOpacity
                style={[s.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={() => setShowModal(true)}
                activeOpacity={0.8}
              >
                <Feather name="plus" size={16} color="#fff" />
                <Text style={s.emptyBtnText}>New Session</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      <CreateSessionModal
        visible={showModal}
        onClose={() => setShowModal(false)}
        onCreated={handleCreated}
        colors={colors}
      />
    </View>
  );
}

const styles = (colors: ReturnType<typeof import("@/hooks/useColors").useColors>) =>
  StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingBottom: 16,
    },
    title: { fontSize: 28, fontWeight: "700", fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
    subtitle: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2 },
    newBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    list: { paddingTop: 8 },
    listEmpty: { flex: 1 },
    emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40, gap: 8 },
    emptyIcon: { width: 72, height: 72, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: 8 },
    emptyTitle: { fontSize: 18, fontWeight: "600", fontFamily: "Inter_600SemiBold" },
    emptyText: { fontSize: 14, textAlign: "center", lineHeight: 20 },
    emptyBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 10,
      marginTop: 8,
    },
    emptyBtnText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  });
