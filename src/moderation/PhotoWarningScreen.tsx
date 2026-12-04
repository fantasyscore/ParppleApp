import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LinearGradient from "react-native-linear-gradient";
import { useDispatch } from "react-redux";
import { appOperation } from "../appOperation";
import { getProfile } from "../actions/authActions";
import { toastAlert } from "../actions/UploadImageActions";
import PhotoEditorModal from "../components/PhotoEditor/PhotoEditorModal";
import { usePhotoEditorUpload, UploadedPhoto } from "../components/PhotoEditor/usePhotoEditorUpload";
import { photoWarningGreenBg, photoWarningRedBg } from "../helper/ImageAssets";
import { interMedium, interRegular, interSemiBold, PlayfairDisplayBold } from "../theme/typography";
import { fontSize } from "../common/AppText";
import { lockForPhotoWarning, unlock } from "./moderationController";
import { getModerationLock } from "./moderationState";
import { PhotoWarning, WarningPhoto } from "./moderationTypes";
import { useModerationLock } from "./useModerationLock";
import { CheckIcon, PlusIcon, TrashIcon, UploadIcon, WarningIcon } from "./ModerationIcons";
import LogoutConfirmModal from "./LogoutConfirmModal";
import FrameButton from "../components/Onboarding/FrameButton";

const DEFAULT_RULES = ["Clear face", "No child images", "No nudity"];

const REASON_LABELS: Record<string, string> = {
  nudity: "Nudity or sexual content",
  banner_text_ad: "Banner, text or ad",
  child_safety: "Child safety",
  violence: "Violence or gore",
  not_you: "Not your photo",
  no_face: "Face not visible",
  other: "Breaks our photo rules",
};

// The app's dark theme (cream text, peach accent) under the red / green wavy header
const C = {
  bg: "#19191A",
  text: "#F2EDE7",
  sub: "#A9A6A8",
  red: "#E5304F",
  orange: "#E2754F",
  flaggedBg: "#221C1B",
  flaggedBorder: "#7A3F30",
  removedBg: "#1E1E20",
  removedBorder: "#6E7380",
  greenBg: "#172019",
  greenBorder: "#2E6B45",
  green: "#5FD08A",
  greenText: "#5FD08A",
  accent: "#E6B7A8",
  darkText: "#1A1A1A",
  disabledBg: "#2A2A2D",
  disabledText: "#6E7380",
};

const formatShortDate = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Backend label texts we show differently (lower-case, spaces collapsed → app text) */
const LABEL_FIXES: Record<string, string> = {
  "photo id not of you": "Not your photo",
  "photo is not of you": "Not your photo",
  "not of you": "Not your photo",
};

const fixLabel = (label?: string) => {
  const trimmed = label?.trim();
  if (!trimmed) return "";
  return LABEL_FIXES[trimmed.toLowerCase().replace(/\s+/g, " ")] || trimmed;
};

/** App text for known reason codes wins; otherwise the backend label (cleaned up); otherwise a generic text */
const reasonText = (photo: WarningPhoto) =>
  (photo.reason && REASON_LABELS[photo.reason]) || fixLabel(photo.reasonLabel) || REASON_LABELS.other;

/** The updated warning from a photo-warning API response */
const warningFrom = (res: any): PhotoWarning | null => {
  const warning = res?.data?.warning ?? res?.data;
  return warning?._id ? warning : null;
};

/**
 * Shown instead of the app while a photo warning is open: each flagged photo has to be removed and replaced with a
 * new one before the user can continue. Nothing else in the app is reachable until then.
 */
const PhotoWarningScreen = () => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const lock = useModerationLock();
  const warning: PhotoWarning | null = lock?.kind === "photoWarning" ? lock.warning : null;

  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);

  const applyWarning = useCallback((next: PhotoWarning | null) => {
    if (!next) return;
    if (next.status === "resolved") {
      unlock();
      return;
    }
    lockForPhotoWarning(next);
  }, []);

  const loadWarning = useCallback(async () => {
    try {
      const res: any = await appOperation.customer.activePhotoWarningAPI();
      if (res?.data?.hasActiveWarning === false) {
        unlock();
        return;
      }
      applyWarning(res?.data?.warning ?? null);
    } catch (error: any) {
      console.log("[PhotoWarning] load failed:", error?.message);
    }
  }, [applyWarning]);

  useEffect(() => {
    loadWarning();
    // The upload sends the user's gender (the server picks its moderation model from it)
    dispatch(getProfile(true));
  }, [loadWarning, dispatch]);

  const { pickAndEdit, editorVisible, editorProps } = usePhotoEditorUpload({
    canStart: () => !busyPhotoId,
    onUploaded: async (photoId: string, uploaded: UploadedPhoto) => {
      const current = getModerationLock();
      if (current?.kind !== "photoWarning") return;
      setBusyPhotoId(photoId);
      try {
        const res: any = await appOperation.customer.replaceWarningPhotoAPI(current.warning._id, photoId, {
          // asset/upload returns the asset id as data.asset_id
          imageId: uploaded.assetId || uploaded.imageId,
          url: uploaded.url,
        });
        applyWarning(warningFrom(res));
      } catch (error: any) {
        toastAlert.showToastError(error?.message || "Couldn't add this photo. Please try again.");
        loadWarning();
      } finally {
        setBusyPhotoId(null);
      }
    },
  });

  const removePhoto = async (photo: WarningPhoto) => {
    if (!warning || busyPhotoId) return;
    setBusyPhotoId(photo._id);
    try {
      const res: any = await appOperation.customer.removeWarningPhotoAPI(warning._id, photo._id);
      applyWarning(warningFrom(res));
    } catch (error: any) {
      toastAlert.showToastError(error?.message || "Couldn't remove this photo. Please try again.");
      loadWarning();
    } finally {
      setBusyPhotoId(null);
    }
  };

  const photos = warning?.photos ?? [];
  const toRemove = photos.filter((p) => p.status === "flagged").length;
  const toUpload = photos.filter((p) => p.status === "removed").length;
  const remaining = toRemove + toUpload;
  const allFixed = !!warning && photos.length > 0 && remaining === 0;

  const finish = async () => {
    if (!warning || !allFixed || resolving) return;
    setResolving(true);
    try {
      const res: any = await appOperation.customer.resolvePhotoWarningAPI(warning._id);
      const next = warningFrom(res);
      if (!next || next.status === "resolved") unlock();
      else applyWarning(next);
    } catch (error: any) {
      toastAlert.showToastError(error?.message || "Something went wrong. Please try again.");
      loadWarning();
    } finally {
      setResolving(false);
    }
  };

  const warningNumber = Math.max(1, warning?.warningNumber ?? 1);
  const maxWarnings = Math.max(warningNumber, warning?.maxWarnings ?? 3);
  const rules = warning?.rules?.length ? warning.rules : DEFAULT_RULES;

  const title = allFixed
    ? "All fixed"
    : toRemove > 0
      ? `Remove ${toRemove} photo${toRemove === 1 ? "" : "s"}`
      : `Upload ${toUpload} photo${toUpload === 1 ? "" : "s"}`;
  const subtitle = allFixed
    ? "Thanks for keeping Parpple safe.\nYour new photos are now on your profile."
    : toRemove > 0
      ? "These photos break our photo rules. Remove them and upload new ones to continue."
      : "Upload new photos in place of the ones you removed to continue.";

  if (!warning) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
        <ImageBackground
          source={allFixed ? photoWarningGreenBg : photoWarningRedBg}
          resizeMode="cover"
          style={[styles.header, { paddingTop: insets.top + 24 }]}
        >
          <View style={styles.iconCircle}>
            {allFixed ? <CheckIcon size={32} color={C.greenText} /> : <WarningIcon size={30} color={C.red} />}
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          <View style={styles.pill}>
            <Text style={styles.pillText}>
              Warning {warningNumber} of {maxWarnings}
            </Text>
            <View style={styles.dots}>
              {Array.from({ length: maxWarnings }).map((_, i) => (
                <View key={i} style={[styles.dot, i < warningNumber && styles.dotActive]} />
              ))}
            </View>
          </View>
        </ImageBackground>

        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Photos to fix</Text>
            <View style={[styles.countBadge, allFixed && styles.countBadgeGreen]}>
              <Text style={[styles.countText, allFixed && { color: C.greenText }]}>{remaining}</Text>
            </View>
          </View>

          {photos.map((photo) => (
            <PhotoRow
              key={photo._id}
              photo={photo}
              busy={busyPhotoId === photo._id}
              disabled={!!busyPhotoId && busyPhotoId !== photo._id}
              onRemove={() => removePhoto(photo)}
              onUpload={() => pickAndEdit(photo._id)}
            />
          ))}

          <Text style={styles.rulesTitle}>Your next photo should have</Text>
          <View style={styles.rules}>
            {rules.map((rule) => (
              <View key={rule} style={styles.chip}>
                <View style={styles.chipCheck}>
                  <CheckIcon size={9} color={C.darkText} strokeWidth={3.5} />
                </View>
                <Text style={styles.chipText}>{rule}</Text>
              </View>
            ))}
          </View>

          {/* The app's hand-drawn button: dark until every photo is fixed, then peach */}
          <FrameButton label="Done" onPress={finish} active={allFixed} disabled={!allFixed} loading={resolving} style={styles.doneButton} />

          {allFixed ? (
            <Text style={styles.footer}>This warning stays on record for 90 days.</Text>
          ) : (
            <Text style={styles.footer}>
              After {maxWarnings} warnings your account will be permanently banned from Parpple
            </Text>
          )}

          <TouchableOpacity style={styles.logout} onPress={() => setLogoutVisible(true)} hitSlop={10}>
            <Text style={styles.logoutText}>Log out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      {editorVisible && <PhotoEditorModal {...editorProps} />}
      <LogoutConfirmModal visible={logoutVisible} onClose={() => setLogoutVisible(false)} />
    </View>
  );
};

const PhotoRow = ({
  photo,
  busy,
  disabled,
  onRemove,
  onUpload,
}: {
  photo: WarningPhoto;
  busy: boolean;
  disabled: boolean;
  onRemove: () => void;
  onUpload: () => void;
}) => {
  if (photo.status === "replaced") {
    const uri = photo.replacement?.url || photo.url;
    return (
      <View style={[styles.row, { backgroundColor: C.greenBg, borderColor: C.greenBorder }]}>
        {uri ? <Image source={{ uri }} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbEmpty]} />}
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>New photo added</Text>
          <Text style={[styles.rowSub, { color: C.greenText, fontFamily: interMedium }]}>Looks good</Text>
        </View>
        <View style={styles.doneCircle}>
          <CheckIcon size={18} color={C.darkText} strokeWidth={3} />
        </View>
      </View>
    );
  }

  if (photo.status === "removed") {
    return (
      <View style={[styles.row, styles.rowDashed]}>
        <View style={[styles.thumb, styles.plusTile]}>
          <PlusIcon color={C.sub} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>Photo removed</Text>
          <Text style={styles.rowSub}>Now upload a new one</Text>
        </View>
        <ActionButton label="Upload" icon={<UploadIcon />} busy={busy} disabled={disabled} onPress={onUpload} variant="upload" />
      </View>
    );
  }

  return (
    <View style={[styles.row, { backgroundColor: C.flaggedBg, borderColor: C.flaggedBorder }]}>
      {photo.url ? <Image source={{ uri: photo.url }} style={styles.thumb} blurRadius={6} /> : <View style={[styles.thumb, styles.thumbEmpty]} />}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>{reasonText(photo)}</Text>
        {!!photo.flaggedAt && <Text style={styles.rowSub}>Removed {formatShortDate(photo.flaggedAt)}</Text>}
      </View>
      <ActionButton label="Remove" icon={<TrashIcon color={C.darkText} />} busy={busy} disabled={disabled} onPress={onRemove} variant="remove" />
    </View>
  );
};

const ActionButton = ({
  label,
  icon,
  busy,
  disabled,
  onPress,
  variant,
}: {
  label: string;
  icon: React.ReactNode;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  /** remove: peach pill, dark text. upload: orange-to-red gradient, white text */
  variant: "remove" | "upload";
}) => (
  <TouchableOpacity style={[styles.actionTouch, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={busy || disabled} activeOpacity={0.85}>
    <LinearGradient
      colors={variant === "upload" ? ["#F0703F", "#E0405A"] : [C.accent, C.accent]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.action}
    >
      {busy ? (
        <ActivityIndicator size="small" color={variant === "upload" ? "#FFFFFF" : C.darkText} />
      ) : (
        <>
          {icon}
          <Text style={[styles.actionText, variant === "remove" && { color: C.darkText }]}>{label}</Text>
        </>
      )}
    </LinearGradient>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: "center", justifyContent: "center" },
  header: { alignItems: "center", paddingHorizontal: 24, paddingBottom: 56 },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F2EDE7",
    alignItems: "center",
    justifyContent: "center",
  },
  // lining-nums: Playfair draws old-style figures by default (a short "1" that reads like an "I")
  title: {
    marginTop: 14,
    color: "#FFFFFF",
    fontFamily: PlayfairDisplayBold,
    fontSize: fontSize(28),
    textAlign: "center",
    fontVariant: ["lining-nums"],
  },
  subtitle: {
    marginTop: 8,
    color: "#FFFFFF",
    fontFamily: interRegular,
    fontSize: fontSize(13),
    lineHeight: fontSize(18),
    textAlign: "center",
  },
  pill: {
    marginTop: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  pillText: { color: "#FFFFFF", fontFamily: interSemiBold, fontSize: fontSize(12.5) },
  dots: { flexDirection: "row", gap: 5 },
  dot: { width: 16, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.35)" },
  dotActive: { width: 18, backgroundColor: "#FFFFFF" },
  sheet: {
    marginTop: -28,
    backgroundColor: C.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 22,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sheetTitle: { color: C.text, fontFamily: PlayfairDisplayBold, fontSize: fontSize(18), fontVariant: ["lining-nums"] },
  countBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 8,
    backgroundColor: "#3A2A26",
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeGreen: { backgroundColor: "#1F3326" },
  countText: { color: C.text, fontFamily: interSemiBold, fontSize: fontSize(12) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  rowDashed: { backgroundColor: C.removedBg, borderColor: C.removedBorder, borderStyle: "dashed", borderWidth: 1.5 },
  thumb: { width: 48, height: 56, borderRadius: 10, backgroundColor: "#2A2A2D" },
  thumbEmpty: { backgroundColor: "#2A2A2D" },
  plusTile: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.removedBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, marginHorizontal: 12 },
  rowTitle: { color: C.text, fontFamily: interSemiBold, fontSize: fontSize(14) },
  rowSub: { marginTop: 4, color: C.sub, fontFamily: interRegular, fontSize: fontSize(12) },
  // Never squeezed by a long reason text next to it
  actionTouch: {
    flexShrink: 0,
  },
  action: {
    minWidth: 104,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  actionText: { color: "#FFFFFF", fontFamily: interSemiBold, fontSize: fontSize(13), includeFontPadding: false },
  doneCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 6,
  },
  rulesTitle: { marginTop: 16, color: C.sub, fontFamily: interSemiBold, fontSize: fontSize(12.5) },
  rules: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#FFFFFF26",
    backgroundColor: "#212123",
  },
  chipCheck: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { color: C.text, fontFamily: interMedium, fontSize: fontSize(11.5) },
  doneButton: {
    marginTop: 22,
    marginHorizontal: 0,
  },
  footer: {
    marginTop: 14,
    textAlign: "center",
    color: C.orange,
    fontFamily: interRegular,
    fontSize: fontSize(12),
    lineHeight: fontSize(17),
    paddingHorizontal: 20,
  },
  logout: { marginTop: 14, alignSelf: "center", paddingVertical: 8, paddingHorizontal: 16 },
  logoutText: { color: C.sub, fontFamily: interMedium, fontSize: fontSize(13) },
});

export default PhotoWarningScreen;
