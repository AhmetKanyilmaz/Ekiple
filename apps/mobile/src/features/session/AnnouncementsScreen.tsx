import type { Announcement } from "@workforce/contracts";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { apiRequest } from "../../lib/api";
import { EmptyState } from "../../ui/EmptyState";
import { PressableSurface } from "../../ui/PressableSurface";
import { StatusBadge } from "../../ui/StatusBadge";
import { colors, fonts } from "../../ui/tokens";
import {
  announcementAccessibilityLabel,
  announcementBodyText,
  announcementStatusLabel,
} from "./announcement-presentation";
import { ui } from "./ui";

export function AnnouncementsScreen({
  initialAnnouncementId,
}: {
  initialAnnouncementId: string | null;
}) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [selected, setSelected] = useState<Announcement | null>(null);
  const [history, setHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showHistory: boolean) => {
    setLoading(true);
    try {
      const data = await apiRequest<Announcement[]>(
        `/api/v1/announcements${showHistory ? "?history=true" : ""}`,
      );
      setAnnouncements(data);
      setError(null);
    } catch {
      setError(
        "Duyurular alınamadı. Bağlantınızı kontrol edip tekrar deneyin.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const openAnnouncement = useCallback(async (announcement: Announcement) => {
    setSelected(announcement);
    if (announcement.readAt) return;
    try {
      const result = await apiRequest<{ id: string; readAt: string }>(
        `/api/v1/announcements/${announcement.id}/read`,
        { method: "POST" },
      );
      const read = { ...announcement, readAt: result.readAt };
      setSelected(read);
      setAnnouncements((current) =>
        current.map((item) => (item.id === read.id ? read : item)),
      );
    } catch {
      setError("Duyuru okundu olarak işaretlenemedi. Tekrar deneyin.");
    }
  }, []);

  useEffect(() => {
    const initialLoad = setTimeout(() => void load(false), 0);
    return () => clearTimeout(initialLoad);
  }, [load]);

  useEffect(() => {
    if (!initialAnnouncementId) return;
    let active = true;
    apiRequest<Announcement>(`/api/v1/announcements/${initialAnnouncementId}`)
      .then((announcement) => {
        if (active) void openAnnouncement(announcement);
      })
      .catch(() => {
        if (active) {
          setSelected(null);
          setError(
            "Bu duyuru artık hesabınızdan açılamıyor. Duyuru listesi gösterildi.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [initialAnnouncementId, openAnnouncement]);

  if (selected) {
    return (
      <View>
        <PressableSurface
          accessibilityLabel="Duyuru listesine dön"
          onPress={() => setSelected(null)}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>Duyurulara dön</Text>
        </PressableSurface>
        <View
          accessibilityLabel={announcementAccessibilityLabel(selected)}
          style={styles.detail}
        >
          <View style={styles.detailTopline}>
            <StatusBadge
              tone={selected.status === "CURRENT" ? "success" : "neutral"}
            >
              {announcementStatusLabel(selected)}
            </StatusBadge>
            <Text style={styles.date}>
              {new Date(selected.publishedAt).toLocaleString("tr-TR")}
            </Text>
          </View>
          <Text style={styles.detailTitle}>{selected.title}</Text>
          <Text selectable style={styles.body}>
            {announcementBodyText(selected.body)}
          </Text>
          {selected.status === "WITHDRAWN" && selected.withdrawalReason ? (
            <Text style={styles.notice}>{selected.withdrawalReason}</Text>
          ) : null}
          {selected.expiresAt ? (
            <Text style={styles.footerText}>
              Gösterim bitişi:{" "}
              {new Date(selected.expiresAt).toLocaleString("tr-TR")}
            </Text>
          ) : null}
        </View>
        {error ? <Text style={ui.error}>{error}</Text> : null}
      </View>
    );
  }

  return (
    <View>
      <Text style={ui.title}>Duyurular</Text>
      <Text style={ui.description}>
        Şirketinizden ve görev yaptığınız şubelerden paylaşılan bilgiler.
      </Text>
      <View style={styles.filterRow}>
        <PressableSurface
          accessibilityLabel="Güncel duyurular"
          accessibilityRole="tab"
          accessibilityState={{ selected: !history }}
          onPress={() => {
            setHistory(false);
            void load(false);
          }}
          style={[styles.filter, !history ? styles.activeFilter : null]}
        >
          <Text
            style={[
              styles.filterText,
              !history ? styles.activeFilterText : null,
            ]}
          >
            Güncel
          </Text>
        </PressableSurface>
        <PressableSurface
          accessibilityLabel="Duyuru geçmişi"
          accessibilityRole="tab"
          accessibilityState={{ selected: history }}
          onPress={() => {
            setHistory(true);
            void load(true);
          }}
          style={[styles.filter, history ? styles.activeFilter : null]}
        >
          <Text
            style={[
              styles.filterText,
              history ? styles.activeFilterText : null,
            ]}
          >
            Geçmiş
          </Text>
        </PressableSurface>
      </View>

      {error ? (
        <View>
          <Text style={ui.error}>{error}</Text>
          <PressableSurface
            accessibilityLabel="Duyuruları yeniden dene"
            onPress={() => void load(history)}
            style={ui.secondaryButton}
          >
            <Text style={ui.secondaryButtonText}>Yeniden dene</Text>
          </PressableSurface>
        </View>
      ) : null}
      {loading ? (
        <ActivityIndicator
          color={colors.accent}
          size="large"
          style={styles.loading}
        />
      ) : announcements.length ? (
        announcements.map((announcement) => (
          <PressableSurface
            accessibilityLabel={announcementAccessibilityLabel(announcement)}
            key={announcement.id}
            onPress={() => void openAnnouncement(announcement)}
            style={[
              styles.card,
              !announcement.readAt ? styles.unreadCard : null,
            ]}
          >
            <View style={styles.cardHeader}>
              <Text numberOfLines={2} style={styles.cardTitle}>
                {announcement.title}
              </Text>
              {!announcement.readAt ? (
                <View accessibilityLabel="Okunmadı" style={styles.dot} />
              ) : null}
            </View>
            <Text numberOfLines={2} style={styles.preview}>
              {announcementBodyText(announcement.body)}
            </Text>
            <View style={styles.cardFooter}>
              <Text style={styles.date}>
                {new Date(announcement.publishedAt).toLocaleDateString("tr-TR")}
              </Text>
              {announcement.status !== "CURRENT" ? (
                <Text style={styles.state}>
                  {announcementStatusLabel(announcement)}
                </Text>
              ) : null}
            </View>
          </PressableSurface>
        ))
      ) : (
        <EmptyState
          description={
            history
              ? "Süresi dolan veya geri çekilen duyurular burada kalır."
              : "Yeni bir duyuru yayınlandığında burada göreceksiniz."
          }
          title={history ? "Duyuru geçmişi boş" : "Güncel duyuru yok"}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  activeFilter: { backgroundColor: colors.brand },
  activeFilterText: { color: "#fff" },
  backButton: {
    alignSelf: "flex-start",
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  backButtonText: {
    color: colors.brand,
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  body: {
    color: colors.ink,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 24,
    marginTop: 18,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 12,
    padding: 16,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
  },
  cardHeader: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  cardTitle: {
    color: colors.ink,
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
  date: { color: colors.muted, fontFamily: fonts.regular, fontSize: 11 },
  detail: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  detailTitle: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 24,
    letterSpacing: -0.4,
    marginTop: 18,
  },
  detailTopline: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dot: {
    backgroundColor: colors.cyan,
    borderRadius: 5,
    height: 9,
    marginTop: 5,
    width: 9,
  },
  filter: {
    alignItems: "center",
    borderRadius: 10,
    flex: 1,
    paddingVertical: 10,
  },
  filterRow: {
    backgroundColor: colors.brandSoft,
    borderRadius: 12,
    flexDirection: "row",
    marginTop: 18,
    padding: 3,
  },
  filterText: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13 },
  footerText: { color: colors.muted, fontSize: 12, marginTop: 18 },
  loading: { marginTop: 36 },
  notice: {
    backgroundColor: colors.warningSoft,
    borderRadius: 12,
    color: colors.warning,
    lineHeight: 19,
    marginTop: 18,
    padding: 12,
  },
  preview: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  state: { color: colors.warning, fontFamily: fonts.semibold, fontSize: 11 },
  unreadCard: { borderColor: colors.cyan },
});
