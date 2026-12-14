import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { Surface } from "@/src/components/Surface";
import { useI18n } from "@/src/i18n";
import type { MessageKey } from "@/src/i18n";
import {
  canReceivePush,
  registerForPushNotifications,
  sendTestPush,
} from "@/src/push/pushNotifications";
import type { PushRegistrationResult } from "@/src/push/pushNotifications";
import { colors, radius, spacing } from "@/src/theme/tokens";
import type { AuthSession } from "@/src/types/auth";

const statusMessage: Record<Exclude<PushRegistrationResult, "skipped">, MessageKey> = {
  denied: "pushDenied",
  failed: "pushFailed",
  registered: "pushEnabled",
  unsupported: "pushUnavailable",
};

/** Profile card that shows whether this phone receives alarm pushes and lets installers test it. */
export function PushSettingsCard({ session }: { session: AuthSession }) {
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<PushRegistrationResult | "checking">("checking");
  const [busy, setBusy] = useState(false);
  const [testMessage, setTestMessage] = useState<MessageKey | null>(null);

  const connect = useCallback(async () => {
    setStatus("checking");
    setStatus(await registerForPushNotifications(session, locale));
  }, [locale, session]);

  useEffect(() => {
    void connect();
  }, [connect]);

  if (!canReceivePush(session)) return null;

  const sendTest = async () => {
    setBusy(true);
    setTestMessage(null);
    try {
      const result = await sendTestPush();
      setTestMessage(result.delivered > 0 ? "pushTestSent" : "pushTestFailed");
    } catch {
      setTestMessage("pushTestFailed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Surface title={t("pushTitle")}>
      {status === "checking" ? (
        <View style={styles.checking}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.text}>{t("pushChecking")}</Text>
        </View>
      ) : status === "skipped" ? null : (
        <Text style={[styles.text, status !== "registered" && styles.warning]}>{t(statusMessage[status])}</Text>
      )}
      <View style={styles.actions}>
        {status === "denied" ? (
          <Button label={t("pushOpenSettings")} onPress={() => void Linking.openSettings()} />
        ) : null}
        {status === "denied" || status === "failed" ? (
          <Button label={t("pushReconnect")} onPress={() => void connect()} />
        ) : null}
        {status === "registered" ? (
          <Button disabled={busy} label={t("pushSendTest")} onPress={() => void sendTest()} />
        ) : null}
      </View>
      {testMessage ? <Text style={styles.text}>{t(testMessage)}</Text> : null}
    </Surface>
  );
}

function Button({ disabled, label, onPress }: { disabled?: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  button: { alignItems: "center", backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  checking: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  text: { color: colors.foreground, fontSize: 13 },
  warning: { color: colors.danger },
});
