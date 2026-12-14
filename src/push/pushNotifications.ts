import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { request } from "@/src/api/http";
import { can, permissions } from "@/src/auth/permissions";
import type { AuthSession } from "@/src/types/auth";

/** Android channel the server targets for alarm pushes (`channelId: "alarms"`). */
export const ALARM_CHANNEL_ID = "alarms";

const tokenStorageKey = "gss.mobile.push-token.v1";
const devicesPath = "/company/notifications/app-push/devices";

export type PushLocale = "en" | "ko";
export type PushRegistrationResult = "denied" | "failed" | "registered" | "skipped" | "unsupported";

// Show alarm notifications as a banner with sound even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Only Company users who can read notifications are alarm recipients on the server. */
export function canReceivePush(session: AuthSession): boolean {
  return !session.preview && session.context === "company-user" && can(session, permissions.notificationsView);
}

async function ensureAlarmChannel(locale: PushLocale): Promise<void> {
  if (Platform.OS !== "android") return;
  // Android 13+ shows the permission prompt only after a channel exists.
  await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
    enableVibrate: true,
    importance: Notifications.AndroidImportance.MAX,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    name: locale === "en" ? "Danger alarms" : "위험 알람",
    sound: "default",
    vibrationPattern: [0, 500, 250, 500],
  });
}

function easProjectId(): string | undefined {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return fromConfig ?? Constants.easConfig?.projectId ?? undefined;
}

/**
 * Asks for notification permission, gets this installation's Expo push token and registers it
 * for the signed-in user. Safe to call repeatedly (login, app start, locale change).
 */
export async function registerForPushNotifications(
  session: AuthSession,
  locale: PushLocale,
): Promise<PushRegistrationResult> {
  if (!canReceivePush(session)) return "skipped";
  if (Platform.OS !== "android" && Platform.OS !== "ios") return "unsupported";
  try {
    await ensureAlarmChannel(locale);
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== "granted") return "denied";

    const projectId = easProjectId();
    if (!projectId) return "unsupported";
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await request(devicesPath, {
      body: JSON.stringify({
        appVersion: Constants.expoConfig?.version,
        locale,
        platform: Platform.OS,
        token,
      }),
      method: "POST",
    });
    await AsyncStorage.setItem(tokenStorageKey, token);
    return "registered";
  } catch (error) {
    if (__DEV__) console.warn("Push registration failed", error);
    return "failed";
  }
}

/** Stops pushes to this phone for the current user. Call before the server logout. */
export async function unregisterPushNotifications(): Promise<void> {
  const token = await AsyncStorage.getItem(tokenStorageKey);
  if (!token) return;
  try {
    await request(devicesPath, { body: JSON.stringify({ token }), method: "DELETE" });
  } catch {
    // The server also drops tokens that Expo reports as unregistered.
  }
  await AsyncStorage.removeItem(tokenStorageKey);
}

export function sendTestPush() {
  return request<{ delivered: number; devices: number }>("/company/notifications/app-push/test", {
    method: "POST",
  });
}

export async function pushPermissionStatus(): Promise<Notifications.PermissionStatus> {
  return (await Notifications.getPermissionsAsync()).status;
}

/** Alarm pushes open the Alarms tab; everything else opens Notifications. */
export function notificationTarget(data: unknown): "/(tabs)/alarms" | "/(tabs)/notifications" {
  const url = data && typeof data === "object" ? (data as { url?: unknown }).url : undefined;
  return typeof url === "string" && url.startsWith("/company/alarms") ? "/(tabs)/alarms" : "/(tabs)/notifications";
}
