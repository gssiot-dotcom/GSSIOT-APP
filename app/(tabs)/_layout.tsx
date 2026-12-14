import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { Redirect, Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAuth } from "@/src/auth/AuthProvider";
import { can, permissions } from "@/src/auth/permissions";
import { useI18n } from "@/src/i18n";
import { notificationTarget } from "@/src/push/pushNotifications";
import { colors } from "@/src/theme/tokens";

/** Survives tab remounts so one tap is routed only once. */
let lastHandledNotificationId: string | null = null;

export default function TabsLayout() {
  const { session, state } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  // Tapping an alarm push (also from a cold start) opens the matching tab once signed in.
  useEffect(() => {
    if (!session || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (lastHandledNotificationId === id) return;
    lastHandledNotificationId = id;
    const target = notificationTarget(response.notification.request.content.data);
    router.push(target === "/(tabs)/alarms" && !can(session, permissions.alarmsView) ? "/(tabs)/notifications" : target);
  }, [response, router, session]);

  if (state.status === "booting") return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  if (!session) return <Redirect href="/login" />;

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: styles.label, tabBarStyle: styles.bar }}>
      <Tabs.Screen name="index" options={{ tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name="view-dashboard-outline" size={size} />, title: t("home") }} />
      <Tabs.Screen name="monitoring" options={{ href: can(session, permissions.monitoringView) ? undefined : null, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name="access-point" size={size} />, title: t("monitoring") }} />
      <Tabs.Screen name="alarms" options={{ href: can(session, permissions.alarmsView) ? undefined : null, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name="alert-outline" size={size} />, title: t("alarms") }} />
      <Tabs.Screen name="notifications" options={{ href: can(session, permissions.notificationsView) ? undefined : null, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name="bell-outline" size={size} />, title: t("notifications") }} />
      <Tabs.Screen name="profile" options={{ tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name="account-outline" size={size} />, title: t("profile") }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 66, paddingBottom: 8, paddingTop: 7 },
  label: { fontSize: 11, fontWeight: "700" },
  loading: { alignItems: "center", flex: 1, justifyContent: "center" },
});
