import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  PixelRatio,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";
import { captureRef } from "react-native-view-shot";
import {
  AppText,
  EIGHTEEN,
  fontSize,
  INTER_BOLD,
  INTER_MEDIUM,
  OPECITY,
  SCHEHERAZADE_BOLD,
  TWELVE,
  TWENTY,
  WHITE,
} from "../../common/AppText";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import metrics from "../../assets/Metrics";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, newColor } from "../../theme/colors";
import { interBold, interMedium, interSemiBold } from "../../theme/typography";
import { analyzeFaceForMask, FACE_MASKS, FaceMaskAnalysis, FaceMaskOption } from "../../helper/faceMask";
import PhotoCropper, { PhotoCropperHandle } from "./PhotoCropper";
import Sticker, { STICKER_DELETE_SIZE, StickerItem, StickerTransform } from "./Sticker";

const EMOJIS = ["😷", "😎", "🎭", "🤐", "❤️", "👑"];

// Longest edge of the flattened export; keeps files uploadable while staying
// well above the app's display sizes
const MAX_EXPORT_DIMENSION = 2160;

export interface PhotoEditorResult {
  /** Local file URI of the flattened, edited image */
  uri: string;
}

interface PhotoEditorModalProps {
  visible: boolean;
  /** Original, full-quality local image URI */
  imageUri: string;
  busy: boolean;
  /** Status label shown while busy (e.g. "Uploading...") */
  busyLabel?: string;
  onCancel: () => void;
  onDone: (result: PhotoEditorResult) => void;
  /** Skip the stickers: hands back the cropped 3:4 photo without any edits on top */
  onSkip: (result: PhotoEditorResult) => void;
  /**
   * Crop step done, before the mask step: checks the cropped photo (asset/verify). Resolve false to stay on the crop
   * step (photo not accepted, or the user cancelled).
   */
  onCropped?: (result: PhotoEditorResult) => Promise<boolean>;
}

/** crop: choose the 3:4 framing of the original; edit: stickers on the cropped photo */
type EditorPhase = "crop" | "edit";

interface CroppedPhoto {
  uri: string;
  /** Face geometry of the cropped photo when detection succeeded, null for the manual fallback */
  analysis: FaceMaskAnalysis | null;
}

interface FitRect {
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
}

// Low enough for a mask auto-placed on a small, distant face (its starting scale can be ~0.1)
const MIN_STICKER_SCALE = 0.05;
const MAX_STICKER_SCALE = 8;
// Smallest half-size a sticker answers touches with, however small it is drawn, plus a little extra all round
const MIN_HIT_HALF = 44;
const HIT_PADDING = 12;

/** Size and stacking order of a sticker, for hit-testing touches on the UI thread */
interface StickerBox {
  width: number;
  height: number;
  z: number;
}

let stickerSeq = 0;
const nextStickerId = () => `sticker_${++stickerSeq}`;

/**
 * Full-screen, Stories-style editor in two steps. First the user frames the
 * photo inside a fixed 3:4 crop frame. Then the cropped photo is shown at its
 * contain-fit size, with masks and emojis as free-transform stickers on top.
 * Both steps flatten with react-native-view-shot and hand back a file URI —
 * nothing is uploaded from here, so the caller stays in charge of the network flow.
 */
const PhotoEditorModal = ({
  visible,
  imageUri: sourceUri,
  busy,
  busyLabel,
  onCancel,
  onDone,
  onSkip,
  onCropped,
}: PhotoEditorModalProps) => {
  // Android: the editor is drawn under the status bar and the navigation bar (on every version, see the Modal), and its
  // top row and bottom tray leave room for them. iOS keeps its own spacing.
  const insets = useSafeAreaInsets();
  const androidTop = Platform.OS === 'android' ? insets.top : 0;
  const androidBottom = Platform.OS === 'android' ? insets.bottom : 0;
  const trayStyle = [styles.tray, { paddingBottom: TRAY_PADDING_BOTTOM + androidBottom }];
  const [phase, setPhase] = useState<EditorPhase>("crop");
  // Blocks a second tap on Next / Done before the busy state reaches the screen (it only does on the next render)
  const actionLockRef = useRef(false);
  const [cropped, setCropped] = useState<CroppedPhoto | null>(null);
  const cropperRef = useRef<PhotoCropperHandle>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number } | null>(null);
  const [fit, setFit] = useState<FitRect | null>(null);
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  // "Discard changes?" popup, asked before leaving the mask step
  const [discardOpen, setDiscardOpen] = useState(false);
  const autoPlacedRef = useRef(false);
  const zRef = useRef(1);
  const shotRef = useRef<View>(null);
  // Live sticker transforms and sizes, shared with the UI thread: the photo area's gestures move the selected sticker
  // there without re-rendering React on every frame
  const transforms = useSharedValue<Record<string, StickerTransform>>({});
  const boxes = useSharedValue<Record<string, StickerBox>>({});
  const selectedSV = useSharedValue<string | null>(null);
  const areaCenter = useSharedValue({ x: 0, y: 0 });
  const panStart = useSharedValue({ x: 0, y: 0 });
  const pinchStart = useSharedValue(1);
  const rotateStart = useSharedValue(0);

  const maskAspect = useMemo(() => {
    const asset = Image.resolveAssetSource(FACE_MASKS[0].source);
    return asset?.width && asset?.height ? asset.height / asset.width : 1;
  }, []);

  // The sticker step works on the cropped photo
  const imageUri = cropped?.uri ?? "";
  const analysis = cropped?.analysis ?? null;

  // Reset per photo
  useEffect(() => {
    if (visible) {
      setPhase("crop");
      setCropped(null);
      autoPlacedRef.current = false;
      zRef.current = 1;
      setStickers([]);
      transforms.value = {};
      setSelectedId(null);
      setFit(null);
      setCapturing(false);
      setDiscardOpen(false);
    }
  }, [visible, sourceUri]);

  /** × and the Android back button: on the mask step ask first, so the edits aren't lost by accident */
  const requestClose = useCallback(() => {
    if (busy) return;
    if (phase === "edit") {
      setDiscardOpen(true);
      return;
    }
    onCancel();
  }, [busy, phase, onCancel]);

  const confirmDiscard = useCallback(() => {
    setDiscardOpen(false);
    onCancel();
  }, [onCancel]);

  // Contain-fit the cropped image inside the measured canvas
  useEffect(() => {
    if (!visible || phase !== "edit" || !canvasSize || !imageUri) return;
    let cancelled = false;
    Image.getSize(
      imageUri,
      (imageWidth, imageHeight) => {
        if (cancelled || !imageWidth || !imageHeight) return;
        const scale = Math.min(canvasSize.width / imageWidth, canvasSize.height / imageHeight);
        setFit({
          width: imageWidth * scale,
          height: imageHeight * scale,
          imageWidth,
          imageHeight,
        });
      },
      (err) => console.warn("[PhotoEditor] getSize failed:", err)
    );
    return () => {
      cancelled = true;
    };
  }, [visible, phase, canvasSize, imageUri]);

  const maskBaseSize = fit ? fit.width * 0.6 : 0;
  const emojiBaseSize = fit ? fit.width * 0.35 : 0;

  const addOrReplaceSticker = useCallback(
    (art: { kind: "mask"; option: FaceMaskOption } | { kind: "emoji"; emoji: string }) => {
      if (selectedId && stickers.some((s) => s.id === selectedId)) {
        // Replace the selected sticker's artwork, keeping its transform
        setStickers((prev) =>
          prev.map((s) =>
            s.id === selectedId
              ? {
                ...s,
                kind: art.kind,
                source: art.kind === "mask" ? art.option.source : undefined,
                aspect: art.kind === "mask" ? maskAspect : undefined,
                emoji: art.kind === "emoji" ? art.emoji : undefined,
              }
              : s
          )
        );
        return;
      }
      const id = nextStickerId();
      const initial = { x: 0, y: 0, scale: 1, rotation: 0 };
      transforms.value = { ...transforms.value, [id]: initial };
      setStickers((prev) => [
        ...prev,
        {
          id,
          kind: art.kind,
          source: art.kind === "mask" ? art.option.source : undefined,
          aspect: art.kind === "mask" ? maskAspect : undefined,
          emoji: art.kind === "emoji" ? art.emoji : undefined,
          initial,
          z: ++zRef.current,
        },
      ]);
      setSelectedId(id);
    },
    [selectedId, stickers, maskAspect, transforms]
  );

  const deleteSticker = useCallback((id: string) => {
    const { [id]: _removed, ...rest } = transforms.value;
    transforms.value = rest;
    setStickers((prev) => prev.filter((s) => s.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
  }, [transforms]);

  const bringToFrontAndSelect = useCallback((id: string) => {
    setSelectedId(id);
    setStickers((prev) => prev.map((s) => (s.id === id ? { ...s, z: ++zRef.current } : s)));
  }, []);

  /** A tap on the photo area: select the sticker under the finger, or clear the selection on empty space */
  const selectFromTap = useCallback(
    (id: string | null) => (id ? bringToFrontAndSelect(id) : setSelectedId(null)),
    [bringToFrontAndSelect]
  );

  useEffect(() => {
    selectedSV.value = selectedId;
  }, [selectedId, selectedSV]);

  // Sizes and stacking order for the UI-thread hit test
  useEffect(() => {
    const next: Record<string, StickerBox> = {};
    stickers.forEach((s) => {
      const base = s.kind === "mask" ? maskBaseSize : emojiBaseSize;
      next[s.id] = { width: base, height: s.kind === "mask" ? base * (s.aspect || 1) : base, z: s.z };
    });
    boxes.value = next;
  }, [stickers, maskBaseSize, emojiBaseSize, boxes]);

  // Auto-place the default mask over the detected eyes, mapped from the
  // detection image space into the contain-fit canvas space
  useEffect(() => {
    if (!visible || !fit || !analysis || autoPlacedRef.current || !maskBaseSize) return;
    autoPlacedRef.current = true;

    const s = fit.width / analysis.imageWidth;
    const toCanvas = (p: { x: number; y: number }) => ({ x: p.x * s, y: p.y * s });
    const [eyeA, eyeB] = [toCanvas(analysis.leftEye), toCanvas(analysis.rightEye)].sort(
      (a, b) => a.x - b.x
    );
    const eyeCenterX = (eyeA.x + eyeB.x) / 2;
    const eyeCenterY = (eyeA.y + eyeB.y) / 2;
    const angleRad = Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x);

    const option = FACE_MASKS[0];
    const visibleWidth = analysis.faceFrame.width * s * 1.05;
    const assetWidth = visibleWidth / option.contentWidthFraction;
    const assetHeight = assetWidth * maskAspect;
    const scale = assetWidth / maskBaseSize;

    // Anchor the mask's eye-hole line to the midpoint between the eyes
    const anchorOffsetY = (option.eyeLineYFraction - 0.5) * assetHeight;
    const centerX = eyeCenterX + anchorOffsetY * Math.sin(angleRad);
    const centerY = eyeCenterY - anchorOffsetY * Math.cos(angleRad);

    const id = nextStickerId();
    const initial = { x: centerX - fit.width / 2, y: centerY - fit.height / 2, scale, rotation: angleRad };
    transforms.value = { [id]: initial };
    setStickers([
      {
        id,
        kind: "mask",
        source: option.source,
        aspect: maskAspect,
        initial,
        z: ++zRef.current,
      },
    ]);
    setSelectedId(id);
  }, [visible, fit, analysis, maskBaseSize, maskAspect, transforms]);

  /*
   * Gestures for the whole photo area (Instagram-stories style): one finger drags, two fingers pinch / rotate the
   * selected sticker wherever they are, so even a small mask is easy to resize. Touching a sticker first selects it;
   * a tap selects, deletes (on the × control) or clears the selection.
   */
  const gesturesEnabled = phase === "edit" && !!fit && !busy && !capturing && !discardOpen;

  /** The top-most sticker under a point (photo-area coordinates), or null */
  const hitSticker = (px: number, py: number): string | null => {
    "worklet";
    let best: string | null = null;
    let bestZ = -1;
    const all = transforms.value;
    const sizes = boxes.value;
    for (const id in all) {
      const t = all[id];
      const box = sizes[id];
      if (!t || !box) continue;
      // Into the sticker's own (unrotated) frame
      const dx = px - (areaCenter.value.x + t.x);
      const dy = py - (areaCenter.value.y + t.y);
      const cos = Math.cos(-t.rotation);
      const sin = Math.sin(-t.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const halfW = Math.max((box.width * t.scale) / 2, MIN_HIT_HALF) + HIT_PADDING;
      const halfH = Math.max((box.height * t.scale) / 2, MIN_HIT_HALF) + HIT_PADDING;
      if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH && box.z > bestZ) {
        best = id;
        bestZ = box.z;
      }
    }
    return best;
  };

  /** Whether a point is on the selected sticker's × control (its top-right corner, kept at a fixed size) */
  const hitDelete = (px: number, py: number): boolean => {
    "worklet";
    const id = selectedSV.value;
    if (!id) return false;
    const t = transforms.value[id];
    const box = boxes.value[id];
    if (!t || !box) return false;
    const cornerX = (box.width * t.scale) / 2;
    const cornerY = -(box.height * t.scale) / 2;
    const cos = Math.cos(t.rotation);
    const sin = Math.sin(t.rotation);
    const cx = areaCenter.value.x + t.x + cornerX * cos - cornerY * sin;
    const cy = areaCenter.value.y + t.y + cornerX * sin + cornerY * cos;
    return Math.hypot(px - cx, py - cy) <= STICKER_DELETE_SIZE / 2 + HIT_PADDING;
  };

  /** Writes part of the selected sticker's transform */
  const updateSelected = (patch: Partial<StickerTransform>) => {
    "worklet";
    const id = selectedSV.value;
    if (!id) return;
    const current = transforms.value[id];
    if (!current) return;
    transforms.value = { ...transforms.value, [id]: { ...current, ...patch } };
  };

  /** Selects the sticker under the finger (if any) before a drag / pinch starts */
  const selectUnder = (px: number, py: number) => {
    "worklet";
    const hit = hitSticker(px, py);
    if (hit && hit !== selectedSV.value) {
      selectedSV.value = hit;
      runOnJS(bringToFrontAndSelect)(hit);
    }
  };

  const tapGesture = Gesture.Tap()
    .enabled(gesturesEnabled)
    .maxDuration(400)
    .onEnd((e, success) => {
      if (!success) return;
      if (hitDelete(e.x, e.y)) {
        const id = selectedSV.value;
        selectedSV.value = null;
        if (id) runOnJS(deleteSticker)(id);
        return;
      }
      const hit = hitSticker(e.x, e.y);
      selectedSV.value = hit;
      runOnJS(selectFromTap)(hit);
    });

  const panGesture = Gesture.Pan()
    .enabled(gesturesEnabled)
    .maxPointers(2)
    .averageTouches(true)
    .onBegin((e) => {
      selectUnder(e.x, e.y);
    })
    .onStart(() => {
      const id = selectedSV.value;
      const t = id ? transforms.value[id] : null;
      panStart.value = { x: t?.x ?? 0, y: t?.y ?? 0 };
    })
    .onUpdate((e) => {
      updateSelected({ x: panStart.value.x + e.translationX, y: panStart.value.y + e.translationY });
    });

  const pinchGesture = Gesture.Pinch()
    .enabled(gesturesEnabled)
    .onStart((e) => {
      if (!selectedSV.value) selectUnder(e.focalX, e.focalY);
      const id = selectedSV.value;
      pinchStart.value = id ? transforms.value[id]?.scale ?? 1 : 1;
    })
    .onUpdate((e) => {
      updateSelected({
        scale: Math.min(MAX_STICKER_SCALE, Math.max(MIN_STICKER_SCALE, pinchStart.value * e.scale)),
      });
    });

  const rotateGesture = Gesture.Rotation()
    .enabled(gesturesEnabled)
    .onStart(() => {
      const id = selectedSV.value;
      rotateStart.value = id ? transforms.value[id]?.rotation ?? 0 : 0;
    })
    .onUpdate((e) => {
      updateSelected({ rotation: rotateStart.value + e.rotation });
    });

  const canvasGesture = Gesture.Race(Gesture.Simultaneous(panGesture, pinchGesture, rotateGesture), tapGesture);

  /** Crop step done: flatten the 3:4 frame, detect the face on the result, move on to stickers. */
  const handleCropNext = async () => {
    if (busy || capturing || actionLockRef.current || !cropperRef.current) return;
    actionLockRef.current = true;
    try {
      setCapturing(true);
      const uri = await cropperRef.current.capture();
      // The photo checks run here, before the mask step; a rejected photo stays on the crop step
      if (onCropped) {
        setCapturing(false);
        const accepted = await onCropped({ uri });
        if (!accepted) return;
        setCapturing(true);
      }
      const detected = await analyzeFaceForMask(uri);
      setCropped({ uri, analysis: detected });
      setPhase("edit");
    } catch (err) {
      console.error("[PhotoEditor] Crop failed:", err);
    } finally {
      actionLockRef.current = false;
      setCapturing(false);
    }
  };

  const handleDone = async () => {
    if (busy || capturing || actionLockRef.current || !fit || !shotRef.current) return;
    actionLockRef.current = true;
    try {
      setCapturing(true);
      setSelectedId(null);
      // Let the frame without selection borders/controls commit before capture
      await new Promise((resolve) => setTimeout(resolve, 80));

      const exportScale = Math.min(
        1,
        MAX_EXPORT_DIMENSION / Math.max(fit.imageWidth, fit.imageHeight)
      );
      // iOS renders captures at the device scale (2-3x), so ask in points to get the intended pixel size.
      // Without this a 2160px export becomes ~6500px and the upload fails with 413 Payload Too Large.
      const outputScale = Platform.OS === "ios" ? PixelRatio.get() : 1;
      const uri = await captureRef(shotRef, {
        format: "jpg",
        quality: 0.92,
        width: (fit.imageWidth * exportScale) / outputScale,
        height: (fit.imageHeight * exportScale) / outputScale,
      });
      onDone({ uri: Platform.OS === "android" && !uri.startsWith("file://") ? `file://${uri}` : uri });
    } catch (err) {
      console.error("[PhotoEditor] Capture failed:", err);
    } finally {
      actionLockRef.current = false;
      setCapturing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={busy ? undefined : discardOpen ? () => setDiscardOpen(false) : requestClose}
    >
      <GestureHandlerRootView style={styles.root}>
        <View style={{
          flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: metrics.hp2,
          paddingTop: Platform.OS === "ios" ? metrics.hp6 : metrics.hp2 + androidTop,
          paddingBottom: metrics.hp1,
        }}>
          <TouchableOpacityView style={styles.closeButton} onPress={requestClose} disabled={busy}>
            <AppText color={WHITE} weight={INTER_BOLD} style={styles.closeText}>×</AppText>
          </TouchableOpacityView>
          {phase === "edit" && (
            <TouchableOpacityView
              style={styles.skipButton}
              onPress={() => cropped && onSkip({ uri: cropped.uri })}
              disabled={busy || capturing}
            >
              <AppText weight={SCHEHERAZADE_BOLD} color={WHITE} type={EIGHTEEN} style={styles.skipText}>
                Skip
              </AppText>
            </TouchableOpacityView>
          )}
        </View>
        <GestureDetector gesture={canvasGesture}>
        <View
          style={styles.canvasArea}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setCanvasSize({ width, height });
            // The photo is centred in this area, so sticker centres are offsets from its centre
            areaCenter.value = { x: width / 2, y: height / 2 };
          }}
        >
          {phase === "crop" && canvasSize && (
            <PhotoCropper
              ref={cropperRef}
              imageUri={sourceUri}
              areaWidth={canvasSize.width}
              areaHeight={canvasSize.height}
            />
          )}
          {phase === "edit" && fit && (
            <View
              ref={shotRef}
              collapsable={false}
              style={{ width: fit.width, height: fit.height, overflow: "hidden" }}
            >
              <Image
                source={{ uri: imageUri }}
                style={StyleSheet.absoluteFillObject}
                resizeMode="cover"
              />
              {stickers.map((item) => (
                <Sticker
                  key={item.id}
                  item={item}
                  baseSize={item.kind === "mask" ? maskBaseSize : emojiBaseSize}
                  canvasWidth={fit.width}
                  canvasHeight={fit.height}
                  selected={item.id === selectedId}
                  showControls={!capturing}
                  transforms={transforms}
                />
              ))}
            </View>
          )}
          {phase === "edit" && !fit && <ActivityIndicator color={colors.white} />}
        </View>
        </GestureDetector>

        {phase === "crop" ? (
          <View style={trayStyle}>
            <AppText type={TWELVE} weight={INTER_MEDIUM} color={OPECITY} style={styles.trayHint}>
              Drag and pinch to fit your photo in the 3:4 frame
            </AppText>
            <TouchableOpacityView style={styles.doneButton} onPress={handleCropNext} disabled={busy || capturing}>
              <AppText weight={SCHEHERAZADE_BOLD} color={WHITE} type={TWENTY}>
                Next
              </AppText>
            </TouchableOpacityView>
          </View>
        ) : (
        <View style={trayStyle}>
          <AppText type={TWELVE} weight={INTER_MEDIUM} color={OPECITY} style={styles.trayHint}>
            {selectedId
              ? "Tap a mask or emoji to replace it. Drag, pinch or rotate anywhere on the photo"
              : "Tap a mask or emoji to add it, then drag, pinch and rotate anywhere on the photo"}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.trayContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Masks are always offered: with a detected face the first one is placed on the eyes automatically;
                without one the user adds a mask by hand and drags / pinches it into place */}
            {FACE_MASKS.map((option) => (
                <TouchableOpacityView
                  key={option.id}
                  style={[styles.trayItem, styles.trayMaskItem]}
                  onPress={() => addOrReplaceSticker({ kind: "mask", option })}
                >
                  <Image source={option.source} style={styles.trayMask} resizeMode="contain" />
                </TouchableOpacityView>
              ))}
            {EMOJIS.map((emoji) => (
              <TouchableOpacityView
                key={emoji}
                style={styles.trayItem}
                onPress={() => addOrReplaceSticker({ kind: "emoji", emoji })}
              >
                <Text allowFontScaling={false} style={styles.trayEmoji}>{emoji}</Text>
              </TouchableOpacityView>
            ))}
          </ScrollView>
          <TouchableOpacityView style={styles.doneButton} onPress={handleDone} disabled={busy || capturing}>
            <AppText weight={SCHEHERAZADE_BOLD} color={WHITE} type={TWENTY}>
              Done
            </AppText>
          </TouchableOpacityView>

        </View>
        )}

        {discardOpen && (
          <View style={styles.discardBackdrop}>
            <View style={styles.discardCard}>
              <Text style={styles.discardTitle} allowFontScaling={false}>Discard changes?</Text>
              <Text style={styles.discardMessage} allowFontScaling={false}>
                If you go back now, your mask and edits on this photo will be lost.
              </Text>
              <View style={styles.discardRow}>
                <TouchableOpacityView style={[styles.discardButton, styles.discardNo]} onPress={() => setDiscardOpen(false)}>
                  <Text style={[styles.discardButtonText, { color: "#F2EDE7" }]} allowFontScaling={false}>No</Text>
                </TouchableOpacityView>
                <TouchableOpacityView style={[styles.discardButton, styles.discardYes]} onPress={confirmDiscard}>
                  <Text style={[styles.discardButtonText, { color: "#1A1A1A" }]} allowFontScaling={false}>Yes, discard</Text>
                </TouchableOpacityView>
              </View>
            </View>
          </View>
        )}

        {(busy || capturing) && (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.white} size="large" />
            <AppText color={WHITE} weight={INTER_BOLD} style={styles.busyText}>
              {busy ? busyLabel || "Uploading..." : "Preparing image..."}
            </AppText>
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
};

export default PhotoEditorModal;

/** Space under the Next / Done button (plus the navigation bar on Android, see trayStyle) */
const TRAY_PADDING_BOTTOM = (Platform.OS === 'ios' ? metrics.hp3 : metrics.hp2) + metrics.hp1_5;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: newColor.blackNew,
  },  closeButton: {
    width: metrics.hp3_5,
    height: metrics.hp3_5,
    borderRadius: metrics.hp3_5 / 2,
    backgroundColor: colors.lightWhite,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    fontSize: fontSize(18),
    lineHeight: fontSize(20),
    textAlign: "center",
    marginTop: -metrics.hp0_3
  },  doneButton: {
    borderWidth: metrics.hp0_1,
    borderColor: colors.white,
    paddingHorizontal: metrics.hp2,
    // Taller button (Next on the crop step, Done on the mask step)
    paddingVertical: metrics.hp1_2,
    marginHorizontal:metrics.hp2,
    alignItems:"center",justifyContent:"center",
    marginVertical:metrics.hp2
  },
  canvasArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tray: {
    // Extra space under the Next / Done button lifts it a little higher
    paddingBottom: TRAY_PADDING_BOTTOM,
    borderTopWidth: metrics.hp0_1,
    borderTopColor: colors.lightWhite,
  },
  trayHint: {
    textAlign: "center",
    marginTop: metrics.hp1,
  },
  trayContent: {
    columnGap: metrics.hp1,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1,
  },
  trayItem: {
    width: metrics.hp8,
    height: metrics.hp8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#151517",
    borderWidth: metrics.hp0_1,
    borderColor: colors.lightWhite,
  },
  // Masks sit on the cream card (most are dark and would be lost on the black one)
  trayMaskItem: {
    backgroundColor: "#F2EDE7",
  },
  trayMask: {
    width: "85%",
    height: "85%",
  },
  trayEmoji: {
    fontSize: fontSize(34),
  },
  skipButton: {
    alignSelf: "center",
    paddingVertical: metrics.hp0_5,
  },
  skipText: {
    opacity: 0.8,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  busyText: {
    marginTop: metrics.hp2,
  },
  // "Discard changes?" popup, in the look of the app's other Yes / No popups
  discardBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(12, 12, 14, 0.8)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  discardCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#2A2A2D",
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
  },
  discardTitle: { textAlign: "center", color: "#F2EDE7", fontFamily: interBold, fontSize: fontSize(18) },
  discardMessage: {
    marginTop: 8,
    textAlign: "center",
    color: "#A9A6A8",
    fontFamily: interMedium,
    fontSize: fontSize(13),
    lineHeight: fontSize(19),
  },
  discardRow: { flexDirection: "row", gap: 12, marginTop: 22 },
  discardButton: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  discardNo: { backgroundColor: "#212123", borderWidth: 1, borderColor: "#FFFFFF26" },
  discardYes: { backgroundColor: "#E6B7A8" },
  discardButtonText: { fontFamily: interSemiBold, fontSize: fontSize(14) },
});
