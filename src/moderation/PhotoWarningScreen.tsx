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
import { useDispatch, useSelector } from 'react-redux';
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
import { PhotoWarning, WarningBio, WarningPhoto } from './moderationTypes';
import { useModerationLock } from "./useModerationLock";
import { CheckIcon, PlusIcon, TrashIcon, UploadIcon, WarningIcon } from "./ModerationIcons";
import LogoutConfirmModal from "./LogoutConfirmModal";
import FrameButton from "../components/Onboarding/FrameButton";
import EditBioModal from '../screens/ProfileScreens/profile/components/EditBioModal';
import { checkBio } from '../utils/bioContactFilter';

const DEFAULT_RULES = ["Clear face", "No child images", "No nudity"];
const DEFAULT_BIO_RULES = ['No contact details or links', 'No sexual content', 'No ads or promotion'];

// The contact_* reasons name the app the admin found in the bio (the panel picks them from the contact filter)
const BIO_REASON_LABELS: Record<string, string> = {
  contact_telegram: 'Telegram ID or link',
  contact_instagram: 'Instagram ID or link',
  contact_whatsapp: 'WhatsApp number or link',
  contact_phone: 'Phone number',
  sexual_content: 'Sexual or explicit content',
  contact_info: 'Phone number, social handle or link',
  promotion: 'Advertising, selling or promotion',
  hate_harassment: 'Hate speech or harassment',
  other: 'Breaks our bio guidelines',
};

/** What the contact filter finds in a text → its reason (strongest first) */
const FOUND_REASONS: [string, string][] = [
  ['telegram', 'contact_telegram'],
  ['instagram', 'contact_instagram'],
  ['whatsapp', 'contact_whatsapp'],
  ['number', 'contact_phone'],
];

/**
 * The generic contact reason doesn't say what was found (the server may only know that one), so the flagged text is
 * run through the app's contact filter: "Telegram ID or link", "Instagram ID or link, Phone number", ...
 */
const contactLabelFor = (text?: string) => {
  if (!text) {
    return '';
  }
  const found = checkBio(text).found;
  return FOUND_REASONS.filter(([kind]) => found.includes(kind))
    .map(([, reason]) => BIO_REASON_LABELS[reason])
    .join(', ');
};

const bioReasonText = (bio: WarningBio) =>
  (bio.reason === 'contact_info' && contactLabelFor(bio.text)) ||
  (bio.reason && BIO_REASON_LABELS[bio.reason]) ||
  bio.reasonLabel?.trim() ||
  BIO_REASON_LABELS.other;

/** The server refuses a new bio that only differs from the flagged one in case or spacing */
const sameBio = (a: string, b: string) => {
  const norm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
  return norm(a) === norm(b);
};
const SAME_BIO = "Write a new bio. It can't be the same as the one that was flagged.";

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
 * new one, and a flagged bio rewritten (with the same contact check as the bio editor on the profile), before the
 * user can continue. Nothing else in the app is reachable until then.
 */
const PhotoWarningScreen = () => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const lock = useModerationLock();
  const warning: PhotoWarning | null = lock?.kind === "photoWarning" ? lock.warning : null;

  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [bioModalVisible, setBioModalVisible] = useState(false);
  const profileBio: string = useSelector((state: any) => state?.auth?.userData?.bio) || '';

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

  /** Returns an error text for the bio dialog, or nothing when the new bio was saved */
  const saveBio = async (text: string): Promise<string | void> => {
    const current = getModerationLock();
    if (current?.kind !== 'photoWarning') {
      return;
    }
    try {
      const res: any = await appOperation.customer.replaceWarningBioAPI(current.warning._id, text);
      setBioModalVisible(false);
      applyWarning(warningFrom(res));
      // The new bio is on the profile now
      dispatch(getProfile(true));
    } catch (error: any) {
      // 409: already replaced, or the warning isn't open any more
      if (error?.code === 409) {
        setBioModalVisible(false);
        loadWarning();
        return;
      }
      return error?.message || "Couldn't save your bio. Please try again.";
    }
  };

  const photos = warning?.photos ?? [];
  const toRemove = photos.filter((p) => p.status === "flagged").length;
  const toUpload = photos.filter((p) => p.status === "removed").length;
  const photosLeft = toRemove + toUpload;
  const flaggedBio = warning?.bio ?? null;
  const bioLeft = flaggedBio && flaggedBio.status !== 'replaced' ? 1 : 0;
  const remaining = photosLeft + bioLeft;
  const allFixed = !!warning && (photos.length > 0 || !!flaggedBio) && remaining === 0;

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
  const bioRules = warning?.bioRules?.length ? warning.bioRules : DEFAULT_BIO_RULES;
  const andBio = bioLeft ? ' and write a new bio' : '';

  const title = allFixed
    ? "All fixed"
    : toRemove > 0
      ? `Remove ${toRemove} photo${toRemove === 1 ? "" : "s"}`
      : toUpload > 0
        ? `Upload ${toUpload} photo${toUpload === 1 ? '' : 's'}`
        : 'Update your bio';
  const fixedWhat = photos.length && flaggedBio ? 'photos and bio are' : photos.length ? 'photos are' : 'bio is';
  const subtitle = allFixed
    ? `Thanks for keeping Parpple safe.\nYour new ${fixedWhat} now on your profile.`
    : toRemove > 0
      ? bioLeft
        ? 'These photos break our photo rules. Remove them, upload new ones and write a new bio to continue.'
        : 'These photos break our photo rules. Remove them and upload new ones to continue.'
      : toUpload > 0
        ? `Upload new photos in place of the ones you removed${andBio} to continue.`
        : 'Your bio breaks our bio rules. Write a new one to continue.';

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
          {photos.length > 0 && (
            <>
              <SectionHeader title="Photos to fix" count={photosLeft} />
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
              <Rules title="Your next photo should have" rules={rules} />
            </>
          )}

          {flaggedBio && (
            <View style={photos.length > 0 && styles.sectionGap}>
              <SectionHeader title="Bio to fix" count={bioLeft} />
              <BioRow bio={flaggedBio} newBio={profileBio} onWrite={() => setBioModalVisible(true)} />
              <Rules title="Your new bio must follow" rules={bioRules} />
            </View>
          )}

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
      {/* The profile's bio editor: it refuses phone numbers, Telegram / WhatsApp / Instagram IDs and links */}
      <EditBioModal
        visible={bioModalVisible}
        title="Write a new bio"
        initialBio={flaggedBio?.text || profileBio}
        onClose={() => setBioModalVisible(false)}
        onSave={saveBio}
        validate={(text) => (flaggedBio?.text && sameBio(text, flaggedBio.text) ? SAME_BIO : null)}
      />
      <LogoutConfirmModal visible={logoutVisible} onClose={() => setLogoutVisible(false)} />
    </View>
  );
};

const SectionHeader = ({ title, count }: { title: string; count: number }) => (
  <View style={styles.sheetHeader}>
    <Text style={styles.sheetTitle}>{title}</Text>
    <View style={[styles.countBadge, count === 0 && styles.countBadgeGreen]}>
      <Text style={[styles.countText, count === 0 && { color: C.greenText }]}>{count}</Text>
    </View>
  </View>
);

const Rules = ({ title, rules }: { title: string; rules: string[] }) => (
  <>
    <Text style={styles.rulesTitle}>{title}</Text>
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
  </>
);

/** The flagged bio (with a button to write a new one), or the new bio once it was saved */
const BioRow = ({ bio, newBio, onWrite }: { bio: WarningBio; newBio: string; onWrite: () => void }) => {
  if (bio.status === 'replaced') {
    const text = bio.replacement?.text || bio.replacement?.bio || newBio;
    return (
      <View style={[styles.bioCard, { backgroundColor: C.greenBg, borderColor: C.greenBorder }]}>
        <View style={styles.bioHead}>
          <View style={styles.bioHeadText}>
            <Text style={styles.rowTitle} numberOfLines={1}>New bio added</Text>
            <Text style={[styles.rowSub, { color: C.greenText, fontFamily: interMedium }]}>Looks good</Text>
          </View>
          <View style={styles.doneCircle}>
            <CheckIcon size={18} color={C.darkText} strokeWidth={3} />
          </View>
        </View>
        {!!text && <Text style={styles.bioText} numberOfLines={4}>{text}</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.bioCard, { backgroundColor: C.flaggedBg, borderColor: C.flaggedBorder }]}>
      <View style={styles.bioHead}>
        <View style={styles.bioHeadText}>
          <Text style={styles.rowTitle} numberOfLines={2}>{bioReasonText(bio)}</Text>
          <Text style={styles.rowSub}>
            {bio.flaggedAt ? `Hidden ${formatShortDate(bio.flaggedAt)}` : 'Hidden from your profile'}
          </Text>
        </View>
      </View>
      {!!bio.text && (
        <Text style={[styles.bioText, styles.bioTextFlagged]} numberOfLines={4}>
          {bio.text}
        </Text>
      )}
      {/* On its own row, centred: next to a long reason text the button had no room and its label was cut */}
      <ActionButton label="Write a new bio" icon={null} busy={false} disabled={false} onPress={onWrite} variant="upload" wide />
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
  wide,
}: {
  label: string;
  icon: React.ReactNode;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  /** remove: peach pill, dark text. upload: orange-to-red gradient, white text */
  variant: "remove" | "upload";
  /** A wider button on a row of its own, centred */
  wide?: boolean;
}) => (
  <TouchableOpacity style={[styles.actionTouch, wide && styles.actionTouchWide, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={busy || disabled} activeOpacity={0.85}>
    <LinearGradient
      colors={variant === "upload" ? ["#F0703F", "#E0405A"] : [C.accent, C.accent]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={[styles.action, wide && styles.actionWide]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={variant === "upload" ? "#FFFFFF" : C.darkText} />
      ) : (
        <>
          {icon}
          <Text style={[styles.actionText, variant === 'remove' && { color: C.darkText }]} numberOfLines={1}>
            {label}
          </Text>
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
  // Centred under the old bio
  actionTouchWide: { alignSelf: 'center', marginTop: 14 },
  actionWide: { minWidth: 200, paddingHorizontal: 28 },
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
  sectionGap: { marginTop: 22 },
  bioCard: { padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
  bioHead: { flexDirection: 'row', alignItems: 'center' },
  bioHeadText: { flex: 1, marginRight: 12 },
  bioText: {
    marginTop: 10,
    color: C.text,
    fontFamily: interRegular,
    fontSize: fontSize(13),
    lineHeight: fontSize(18),
  },
  // The old bio: dimmed and struck through, so it reads as "this goes"
  bioTextFlagged: { color: C.sub, textDecorationLine: 'line-through' },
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
