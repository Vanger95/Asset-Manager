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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import {
  listDocuments,
  useDeleteDocument,
  useReindexDocument,
  getListDocumentsQueryKey,
} from "@workspace/api-client-react";
import type { Document } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { useQuery } from "@tanstack/react-query";

const STATUS_COLOR: Record<string, string> = {
  indexed: "#22C55E",
  processing: "#F59E0B",
  pending: "#94A3B8",
  failed: "#EF4444",
};

const STATUS_LABEL: Record<string, string> = {
  indexed: "Indexed",
  processing: "Processing",
  pending: "Pending",
  failed: "Failed",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function DocumentCard({
  doc,
  onDelete,
  onReindex,
  colors,
}: {
  doc: Document;
  onDelete: () => void;
  onReindex: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  const statusColor = STATUS_COLOR[doc.status] ?? "#94A3B8";
  const statusLabel = STATUS_LABEL[doc.status] ?? doc.status;

  const ext = doc.name.split(".").pop()?.toUpperCase() ?? "DOC";
  const iconMap: Record<string, React.ComponentProps<typeof Feather>["name"]> = {
    PDF: "file-text",
    DOCX: "file-text",
    DOC: "file-text",
    CSV: "grid",
    XLSX: "grid",
    XLS: "grid",
    TXT: "file",
  };
  const icon: React.ComponentProps<typeof Feather>["name"] = iconMap[ext] ?? "file";

  return (
    <View style={[docStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[docStyles.iconBox, { backgroundColor: colors.accent }]}>
        <Feather name={icon} size={20} color={colors.primary} />
      </View>
      <View style={docStyles.info}>
        <Text style={[docStyles.name, { color: colors.foreground }]} numberOfLines={1}>
          {doc.name}
        </Text>
        <View style={docStyles.meta}>
          <View style={[docStyles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[docStyles.metaText, { color: colors.mutedForeground }]}>
            {statusLabel} · {formatBytes(doc.fileSize)} · {formatDate(doc.createdAt)}
          </Text>
        </View>
        {doc.status === "indexed" && (
          <Text style={[docStyles.chunks, { color: colors.mutedForeground }]}>
            {doc.chunkCount} chunks
          </Text>
        )}
      </View>
      <View style={docStyles.actions}>
        {doc.status === "failed" && (
          <TouchableOpacity onPress={onReindex} style={docStyles.actionBtn} activeOpacity={0.7}>
            <Feather name="refresh-cw" size={16} color={colors.primary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onDelete} style={docStyles.actionBtn} activeOpacity={0.7}>
          <Feather name="trash-2" size={16} color={colors.destructive} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const docStyles = StyleSheet.create({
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
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 14, fontWeight: "600", fontFamily: "Inter_600SemiBold" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  metaText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  chunks: { fontSize: 11, fontFamily: "Inter_400Regular" },
  actions: { flexDirection: "row", gap: 8 },
  actionBtn: { padding: 4 },
});

export default function DocumentsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const isWeb = Platform.OS === "web";

  const {
    data: docs,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: getListDocumentsQueryKey(),
    queryFn: () => listDocuments(),
  });

  const deleteMutation = useDeleteDocument({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getListDocumentsQueryKey() }),
    },
  });

  const reindexMutation = useReindexDocument({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getListDocumentsQueryKey() }),
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleDelete = useCallback(
    (doc: Document) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Alert.alert("Delete Document", `Remove "${doc.name}" and all its data?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate({ id: doc.id }),
        },
      ]);
    },
    [deleteMutation]
  );

  const handleReindex = useCallback(
    (doc: Document) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      reindexMutation.mutate({ id: doc.id });
    },
    [reindexMutation]
  );

  const s = styles(colors);
  const topPad = isWeb ? 67 : insets.top;

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <View style={[s.header, { paddingTop: topPad + 12 }]}>
        <Text style={[s.title, { color: colors.foreground }]}>Documents</Text>
        <Text style={[s.subtitle, { color: colors.mutedForeground }]}>
          {docs ? `${docs.length} file${docs.length !== 1 ? "s" : ""}` : ""}
        </Text>
      </View>

      {isLoading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={docs ?? []}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <DocumentCard
              doc={item}
              onDelete={() => handleDelete(item)}
              onReindex={() => handleReindex(item)}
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
            !docs?.length && s.listEmpty,
            { paddingBottom: isWeb ? 34 : insets.bottom + 80 },
          ]}
          scrollEnabled={!!(docs && docs.length > 0)}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={s.emptyState}>
              <View style={[s.emptyIcon, { backgroundColor: colors.accent }]}>
                <Feather name="file-plus" size={32} color={colors.primary} />
              </View>
              <Text style={[s.emptyTitle, { color: colors.foreground }]}>No documents yet</Text>
              <Text style={[s.emptyText, { color: colors.mutedForeground }]}>
                Upload documents from the web app to get started
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = (colors: ReturnType<typeof import("@/hooks/useColors").useColors>) =>
  StyleSheet.create({
    root: { flex: 1 },
    header: {
      paddingHorizontal: 20,
      paddingBottom: 16,
    },
    title: {
      fontSize: 28,
      fontWeight: "700",
      fontFamily: "Inter_700Bold",
      letterSpacing: -0.5,
    },
    subtitle: {
      fontSize: 14,
      fontFamily: "Inter_400Regular",
      marginTop: 2,
    },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    list: { paddingTop: 8 },
    listEmpty: { flex: 1 },
    emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40 },
    emptyIcon: {
      width: 72,
      height: 72,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: "600",
      fontFamily: "Inter_600SemiBold",
      marginBottom: 8,
    },
    emptyText: { fontSize: 14, textAlign: "center", lineHeight: 20 },
  });
