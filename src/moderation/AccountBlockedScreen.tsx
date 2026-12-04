import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appOperation } from "../appOperation";
import { toastAlert } from "../actions/UploadImageActions";
import { interMedium, interRegular, interSemiBold, PlayfairDisplayBold } from "../theme/typography";
import { fontSize } from "../common/AppText";
import { unlock } from "./moderationController";
import { getModerationLock, setModerationLock } from "./moderationState";
import { BlockStatus } from "./moderationTypes";
import { useModerationLock } from "./useModerationLock";
import { CheckIcon, ClockIcon, LockIcon } from "./ModerationIcons";
import LogoutConfirmModal from "./LogoutConfirmModal";

const MAX_MESSAGE = 1000;
const COUNTDOWN_TICK_MS = 30 * 1000;

// The app's dark theme (cream text, peach accent)
const C = {
  bg: "#212123",
  text: "#F2EDE7",
  sub: "#A9A6A8",
  border: "#FFFFFF14",
  card: "#2A2A2D",
  red: "#E5534B",
  redSoft: "#3A2226",
  amber: "#E2B865",
  amberSoft: "#36301F",
  green: "#5FD08A",
  greenSoft: "#1F3326",
  accent: "#E6B7A8",
  darkText: "#1A1A1A",
  disabled: "#2A2A2D",
};

const formatDate = (iso?: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** "5h 20m" / "12m" until `iso`; "" once it has passed */
const timeUntil = (iso: string | null | undefined, now: number) => {
  if (!iso) return "";
  const ms = new Date(iso).getTime() - now;
  if (!isFinite(ms) || ms <= 0) return "";
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
};

/**
 * Shown instead of the app while the admin has blocked the account. Explains why, lets the user ask for a review
 * (with a promise not to repeat it; one request every 24 hours) and log out. Nothing else in the app is reachable.
 */
const AccountBlockedScreen = () => {
  const insets = useSafeAreaInsets();
  const lock = useModerationLock();
  const status: BlockStatus | null = lock?.kind === "blocked" ? lock.status : null;

  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [now, setNow] = useState(Date.now());


  const applyStatus = useCallback((next: BlockStatus) => {
    if (!next?.isBlocked) {
      // The admin unblocked the account
      unlock();
      return;
    }
    if (getModerationLock()?.kind === "blocked") setModerationLock({ kind: "blocked", status: next });
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res: any = await appOperation.customer.accountBlockStatusAPI();
      if (res?.data) applyStatus(res.data);
    } catch (error: any) {
      console.log("[AccountBlocked] status failed:", error?.message);
    }
  }, [applyStatus]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const cooldown = timeUntil(status?.nextRevokeRequestAt, now);
  const canRequest = !!status?.canRequestRevoke || (!!status?.nextRevokeRequestAt && !cooldown);

  // Countdown to the next allowed request; re-reads the status once it unlocks
  useEffect(() => {
    if (!status?.nextRevokeRequestAt || status?.canRequestRevoke) return;
    const timer = setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, [status?.nextRevokeRequestAt, status?.canRequestRevoke]);

  useEffect(() => {
    if (status?.nextRevokeRequestAt && !status?.canRequestRevoke && !cooldown) loadStatus();
  }, [cooldown, status?.nextRevokeRequestAt, status?.canRequestRevoke, loadStatus]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStatus();
    setNow(Date.now());
    setRefreshing(false);
  };

  const sendRequest = async () => {
    if (sending || !canRequest || !agreed) return;
    setSending(true);
    try {
      const trimmed = message.trim();
      const res: any = await appOperation.customer.accountRevokeRequestAPI(trimmed ? { message: trimmed } : {});
      const blockStatus = res?.data?.blockStatus;
      if (blockStatus) {
        applyStatus({ ...blockStatus, latestRevokeRequest: res?.data?.request ?? status?.latestRevokeRequest });
      }
      setMessage("");
      setAgreed(false);
      toastAlert.showToastError(res?.message || "Your request has been sent to the admin");
    } catch (error: any) {
      if (error?.code === 429 && error?.errorData?.nextRevokeRequestAt && status) {
        applyStatus({ ...status, canRequestRevoke: false, nextRevokeRequestAt: error.errorData.nextRevokeRequestAt });
      }
      toastAlert.showToastError(error?.message || "Couldn't send your request. Please try again.");
      // 400 "not blocked any more": the status call finds out and unlocks
      if (error?.code === 400) loadStatus();
    } finally {
      setNow(Date.now());
      setSending(false);
    }
  };

  const latest = status?.latestRevokeRequest;
  const requestCard = useMemo(() => {
    if (!latest || latest.status === "superseded") return null;
    if (latest.status === "pending") {
      return (
        <View style={[styles.statusCard, { backgroundColor: C.amberSoft }]}>
          <View style={styles.statusHeader}>
            <ClockIcon color={C.amber} />
            <Text style={[styles.statusTitle, { color: C.amber }]}>Review in progress</Text>
          </View>
          <Text style={styles.statusText}>
            We got your request on {formatDate(latest.createdAt)}. We'll send you a notification once we've reviewed it.
          </Text>
          {!!latest.message && <Text style={styles.quote}>"{latest.message}"</Text>}
        </View>
      );
    }
    if (latest.status === "rejected") {
      return (
        <View style={[styles.statusCard, { backgroundColor: C.redSoft }]}>
          <View style={styles.statusHeader}>
            <LockIcon size={16} color={C.red} />
            <Text style={[styles.statusTitle, { color: C.red }]}>Request not approved</Text>
          </View>
          <Text style={styles.statusText}>
            {latest.adminNote ? `Note from our team: ${latest.adminNote}` : "Our team reviewed your request and kept the block in place."}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.statusCard, { backgroundColor: C.greenSoft }]}>
        <View style={styles.statusHeader}>
          <CheckIcon size={16} color={C.green} />
          <Text style={[styles.statusTitle, { color: C.green }]}>Request approved</Text>
        </View>
        <Text style={styles.statusText}>Pull down to refresh and continue.</Text>
      </View>
    );
  }, [latest]);

  const hasPending = latest?.status === "pending";
  const buttonDisabled = !canRequest || !agreed || sending;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <KeyboardAwareScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.text} />}
      >
        <View style={styles.iconCircle}>
          <LockIcon size={34} />
        </View>
        <Text style={styles.title}>Your account is blocked</Text>
        <Text style={styles.subtitle}>
          Our team blocked your account because it didn't follow our community guidelines. Your profile is hidden from
          everyone right now.
        </Text>

        <View style={styles.reasonCard}>
          <Text style={styles.label}>REASON</Text>
          <Text style={styles.reason}>{status?.reason?.trim() || "Your account went against our community guidelines."}</Text>
          {!!status?.blockedAt && <Text style={styles.meta}>Blocked on {formatDate(status.blockedAt)}</Text>}
        </View>

        {requestCard}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{latest ? "Send another request" : "Ask us to review"}</Text>
          <Text style={styles.sectionText}>
            Tell us what happened and how you'll follow the guidelines from now on. You can send one request every 24
            hours.
          </Text>

          <View style={[styles.inputBox, !canRequest && styles.inputBoxDisabled]}>
            <TextInput
              style={styles.input}
              value={message}
              onChangeText={setMessage}
              editable={canRequest && !sending}
              multiline
              maxLength={MAX_MESSAGE}
              placeholder="e.g. I understand what went wrong and I'll follow the rules from now on."
              placeholderTextColor="#6E7380"
              textAlignVertical="top"
              allowFontScaling={false}
            />
            <Text style={styles.counter}>
              {message.length}/{MAX_MESSAGE}
            </Text>
          </View>

          <Pressable
            style={styles.agreeRow}
            onPress={() => canRequest && setAgreed((v) => !v)}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed, disabled: !canRequest }}
          >
            <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
              {agreed && <CheckIcon size={13} color={C.darkText} strokeWidth={3} />}
            </View>
            <Text style={styles.agreeText}>
              I've read the community guidelines and I promise this won't happen again.
            </Text>
          </Pressable>

          {!canRequest && !!cooldown && (
            <View style={styles.cooldown}>
              <ClockIcon size={14} color={C.sub} />
              <Text style={styles.cooldownText}>
                {hasPending ? "Request sent. " : ""}You can send another request in {cooldown}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.button, buttonDisabled && styles.buttonDisabled]}
            onPress={sendRequest}
            disabled={buttonDisabled}
            activeOpacity={0.85}
          >
            {sending ? (
              <ActivityIndicator color={C.darkText} />
            ) : (
              <Text style={[styles.buttonText, buttonDisabled && styles.buttonTextDisabled]}>Send request</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logout} onPress={() => setLogoutVisible(true)} hitSlop={10}>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </KeyboardAwareScrollView>
      <LogoutConfirmModal visible={logoutVisible} onClose={() => setLogoutVisible(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 20, paddingTop: 28 },
  iconCircle: {
    alignSelf: "center",
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.redSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    marginTop: 18,
    textAlign: "center",
    color: C.text,
    fontFamily: PlayfairDisplayBold,
    fontSize: fontSize(24),
  },
  subtitle: {
    marginTop: 8,
    textAlign: "center",
    color: C.sub,
    fontFamily: interRegular,
    fontSize: fontSize(13.5),
    lineHeight: fontSize(20),
    paddingHorizontal: 6,
  },
  reasonCard: {
    marginTop: 24,
    padding: 16,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  label: { color: C.sub, fontFamily: interSemiBold, fontSize: fontSize(10.5), letterSpacing: 0.8 },
  reason: { marginTop: 6, color: C.text, fontFamily: interSemiBold, fontSize: fontSize(15), lineHeight: fontSize(21) },
  meta: { marginTop: 8, color: C.sub, fontFamily: interRegular, fontSize: fontSize(12) },
  statusCard: { marginTop: 12, padding: 14, borderRadius: 16 },
  statusHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusTitle: { fontFamily: interSemiBold, fontSize: fontSize(13.5) },
  statusText: { marginTop: 6, color: C.text, fontFamily: interRegular, fontSize: fontSize(12.5), lineHeight: fontSize(18) },
  quote: { marginTop: 8, color: C.sub, fontFamily: interRegular, fontStyle: "italic", fontSize: fontSize(12.5) },
  section: { marginTop: 28 },
  sectionTitle: { color: C.text, fontFamily: interSemiBold, fontSize: fontSize(17) },
  sectionText: { marginTop: 6, color: C.sub, fontFamily: interRegular, fontSize: fontSize(12.5), lineHeight: fontSize(18) },
  inputBox: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    backgroundColor: "#1F272A",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  inputBoxDisabled: { backgroundColor: C.card },
  input: {
    minHeight: 96,
    maxHeight: 180,
    color: C.text,
    fontFamily: interRegular,
    fontSize: fontSize(13.5),
    padding: 0,
  },
  counter: { alignSelf: "flex-end", color: "#6E7380", fontFamily: interRegular, fontSize: fontSize(11) },
  agreeRow: { marginTop: 14, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#6E7380",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: C.accent, borderColor: C.accent },
  agreeText: { flex: 1, color: C.sub, fontFamily: interMedium, fontSize: fontSize(12.5), lineHeight: fontSize(18) },
  cooldown: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: C.card,
  },
  cooldownText: { color: C.sub, fontFamily: interMedium, fontSize: fontSize(12) },
  button: {
    marginTop: 16,
    height: 54,
    borderRadius: 27,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: { backgroundColor: C.disabled, borderWidth: 1, borderColor: C.border },
  buttonText: { color: C.darkText, fontFamily: interSemiBold, fontSize: fontSize(15) },
  buttonTextDisabled: { color: "#6E7380" },
  logout: { marginTop: 22, alignSelf: "center", paddingVertical: 8, paddingHorizontal: 16 },
  logoutText: { color: C.red, fontFamily: interSemiBold, fontSize: fontSize(14) },
});

export default AccountBlockedScreen;
