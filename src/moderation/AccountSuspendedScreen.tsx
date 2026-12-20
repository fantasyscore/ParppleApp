import React, { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toastAlert } from '../actions/UploadImageActions';
import { interMedium, interRegular, interSemiBold, PlayfairDisplayBold } from '../theme/typography';
import { fontSize } from '../common/AppText';
import { refreshModerationStatus } from './moderationController';
import { getModerationLock } from './moderationState';
import { isPermanentSuspension, SuspensionStatus } from './moderationTypes';
import { useModerationLock } from './useModerationLock';
import { CheckIcon, ClockIcon } from './ModerationIcons';
import LogoutConfirmModal from './LogoutConfirmModal';

const COUNTDOWN_TICK_MS = 30 * 1000;
const MINUTES_PER_DAY = 24 * 60;

// The app's dark theme (cream text, peach accent), same as the Account blocked screen
const C = {
  bg: '#212123',
  text: '#F2EDE7',
  sub: '#A9A6A8',
  border: '#FFFFFF14',
  card: '#2A2A2D',
  red: '#E5534B',
  amber: '#E2B865',
  amberSoft: '#36301F',
  green: '#5FD08A',
  greenSoft: '#1F3326',
  accent: '#E6B7A8',
  darkText: '#1A1A1A',
};

const toDate = (iso?: string | null) => {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return isNaN(date.getTime()) ? null : date;
};

const formatDate = (iso?: string | null) =>
  toDate(iso)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';

/** "25 Dec 2026, 4:30 PM" */
const formatDateTime = (iso?: string | null) => {
  const date = toDate(iso);
  if (!date) {
    return '';
  }
  return `${formatDate(iso)}, ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

/** Days / hours / minutes left until `iso` (rounded up to the minute); null once it has passed or without a date */
const timeLeft = (iso: string | null | undefined, now: number) => {
  const date = toDate(iso);
  if (!date) {
    return null;
  }
  const ms = date.getTime() - now;
  if (ms <= 0) {
    return null;
  }
  const totalMinutes = Math.ceil(ms / 60000);
  return {
    days: Math.floor(totalMinutes / MINUTES_PER_DAY),
    hours: Math.floor((totalMinutes % MINUTES_PER_DAY) / 60),
    minutes: totalMinutes % 60,
  };
};

const TimeBox = ({ value, unit }: { value: number; unit: string }) => (
  <View style={styles.timeBox}>
    <Text style={styles.timeValue}>{value}</Text>
    <Text style={styles.timeUnit}>{value === 1 ? unit : `${unit}s`}</Text>
  </View>
);

/**
 * Shown instead of the app while the admin has suspended the account for some days. The user stays signed in (also
 * after signing in again): this is the only screen until the suspension ends, then the app opens by itself
 * (moderationController checks again right after suspendedUntil). There is no appeal; the user can only log out.
 */
const AccountSuspendedScreen = () => {
  const insets = useSafeAreaInsets();
  const lock = useModerationLock();
  const status: SuspensionStatus | null = lock?.kind === 'suspended' ? lock.status : null;

  const [now, setNow] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);

  // The lock may have come from a socket event or a 403 without every detail: read the full status once
  useEffect(() => {
    refreshModerationStatus();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // Permanent: no end date, so no countdown or "until" (only the admin can lift it)
  const permanent = isPermanentSuspension(status, now);
  const left = permanent ? null : timeLeft(status?.suspendedUntil, now);
  const until = permanent ? '' : formatDateTime(status?.suspendedUntil);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshModerationStatus();
    setNow(Date.now());
    setRefreshing(false);
  };

  const checkAgain = async () => {
    if (checking) {
      return;
    }
    setChecking(true);
    await refreshModerationStatus();
    setNow(Date.now());
    setChecking(false);
    // Still here: the suspension hasn't ended (once it has, the app has already moved on)
    if (getModerationLock()?.kind === 'suspended') {
      toastAlert.showToastError(until ? `Your account is suspended until ${until}` : 'Your account is still suspended');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.text} />}
      >
        <View style={styles.iconCircle}>
          <ClockIcon size={34} color={C.amber} />
        </View>
        <Text style={styles.title}>{permanent ? 'Your account is permanently suspended' : 'Your account is suspended'}</Text>
        <Text style={styles.subtitle}>
          {permanent
            ? "Our team has suspended your account permanently because it didn't follow our community guidelines. Your profile is hidden from everyone."
            : "Our team has paused your account for a while because it didn't follow our community guidelines. Your profile is hidden from everyone until the suspension ends."}
        </Text>

        {permanent ? (
          <View style={styles.timeCard}>
            <Text style={styles.label}>SUSPENSION</Text>
            <Text style={styles.endingText}>Permanent</Text>
            <Text style={styles.untilText}>It stays in place until our team lifts it.</Text>
          </View>
        ) : (
          <View style={styles.timeCard}>
            <Text style={styles.label}>{left ? 'SUSPENSION ENDS IN' : 'SUSPENSION'}</Text>
            {left ? (
              <View style={styles.timeRow}>
                {left.days > 0 && <TimeBox value={left.days} unit="day" />}
                <TimeBox value={left.hours} unit="hour" />
                {left.days === 0 && <TimeBox value={left.minutes} unit="min" />}
              </View>
            ) : (
              <Text style={styles.endingText}>
                {status?.suspendedUntil ? 'Ending now. Tap "Check again" in a moment.' : 'For a few days'}
              </Text>
            )}
            {!!until && <Text style={styles.untilText}>Until {until}</Text>}
          </View>
        )}

        <View style={styles.reasonCard}>
          <Text style={styles.label}>REASON</Text>
          <Text style={styles.reason}>
            {status?.suspensionReason?.trim() || 'Your account went against our community guidelines.'}
          </Text>
          {!!status?.suspendedAt && <Text style={styles.meta}>Suspended on {formatDate(status.suspendedAt)}</Text>}
        </View>

        {!permanent && (
          <View style={styles.infoCard}>
            <View style={styles.infoHeader}>
              <CheckIcon size={16} color={C.green} />
              <Text style={styles.infoTitle}>Your matches and chats are safe</Text>
            </View>
            <Text style={styles.infoText}>
              Nothing is deleted. When the time is up, the app opens again by itself and you can carry on where you
              left off. Please follow our community guidelines after that, or your account can be blocked.
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.button} onPress={checkAgain} disabled={checking} activeOpacity={0.85}>
          {checking ? <ActivityIndicator color={C.darkText} /> : <Text style={styles.buttonText}>Check again</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.logout} onPress={() => setLogoutVisible(true)} hitSlop={10}>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </ScrollView>
      <LogoutConfirmModal visible={logoutVisible} onClose={() => setLogoutVisible(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 20, paddingTop: 28 },
  iconCircle: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 18,
    textAlign: 'center',
    color: C.text,
    fontFamily: PlayfairDisplayBold,
    fontSize: fontSize(24),
  },
  subtitle: {
    marginTop: 8,
    textAlign: 'center',
    color: C.sub,
    fontFamily: interRegular,
    fontSize: fontSize(13.5),
    lineHeight: fontSize(20),
    paddingHorizontal: 6,
  },
  timeCard: {
    marginTop: 24,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: C.amberSoft,
    alignItems: 'center',
  },
  timeRow: { marginTop: 12, flexDirection: 'row', gap: 10 },
  timeBox: {
    minWidth: 78,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#00000033',
    alignItems: 'center',
  },
  timeValue: { color: C.amber, fontFamily: interSemiBold, fontSize: fontSize(26) },
  timeUnit: { marginTop: 2, color: C.text, fontFamily: interMedium, fontSize: fontSize(11.5) },
  endingText: {
    marginTop: 10,
    textAlign: 'center',
    color: C.amber,
    fontFamily: interSemiBold,
    fontSize: fontSize(14),
  },
  untilText: { marginTop: 12, color: C.text, fontFamily: interMedium, fontSize: fontSize(12.5) },
  label: { color: C.sub, fontFamily: interSemiBold, fontSize: fontSize(10.5), letterSpacing: 0.8 },
  reasonCard: {
    marginTop: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  reason: { marginTop: 6, color: C.text, fontFamily: interSemiBold, fontSize: fontSize(15), lineHeight: fontSize(21) },
  meta: { marginTop: 8, color: C.sub, fontFamily: interRegular, fontSize: fontSize(12) },
  infoCard: { marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: C.greenSoft },
  infoHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoTitle: { color: C.green, fontFamily: interSemiBold, fontSize: fontSize(13.5) },
  infoText: { marginTop: 6, color: C.text, fontFamily: interRegular, fontSize: fontSize(12.5), lineHeight: fontSize(18) },
  button: {
    marginTop: 24,
    height: 54,
    borderRadius: 27,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: C.darkText, fontFamily: interSemiBold, fontSize: fontSize(15) },
  logout: { marginTop: 22, alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 },
  logoutText: { color: C.red, fontFamily: interSemiBold, fontSize: fontSize(14) },
});

export default AccountSuspendedScreen;
