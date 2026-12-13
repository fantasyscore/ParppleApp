import React, { useState } from "react";
import { ImageBackground, ScrollView, StatusBar, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { AppText, INTER_BOLD, OPECITY, OUTFIT_MEDIUM, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWELVE, TWENTY, TWENTY_FOUR, WHITE } from "../../common/AppText";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import CloseCross from "../../common/CloseCross";
import metrics from "../../assets/Metrics";
import { Screen } from "../../theme/dimens";
import { applogo, bottomLayerShort, skipButtonFrame, turnOnCard, uploadIcon, welcomeBackground } from "../../helper/ImageAssets";
import { toastAlert } from "../../actions/UploadImageActions";
import { deletePhotoAPI } from "../../actions/authActions";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_LOCATION_SCREEN } from "../../navigation/routes";
import { setAddProfile } from "../../slices/loginServices/authSlice";
import { useLatest } from "../../hooks/useLatest";
import PhotoEditorModal from "../../components/PhotoEditor/PhotoEditorModal";
import { usePhotoEditorUpload, UploadedPhoto } from "../../components/PhotoEditor/usePhotoEditorUpload";
import FrameButton from "../../components/Onboarding/FrameButton";
import { useMinPhotos } from "../../appConfig/appConfig";

const SLOT_COUNT = 4;

interface PhotoSlot {
  id: string;
  image: string;
  imageId: string;
  loading: boolean;
}

const emptySlot = (position: number): PhotoSlot => ({ id: String(position), image: "", imageId: "", loading: false });
const createEmptySlots = () => Array.from({ length: SLOT_COUNT }, (_, index) => emptySlot(index + 1));

/**
 * Sign-up step: add up to 4 photos. The minimum per gender is set by the admin (app config; 0 = the step can be
 * skipped). Each photo goes through the shared crop / sticker / upload pipeline.
 */
const AddPhotoScreen = () => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);
  const addProfileDataRef = useLatest(addProfileData);
  const [photos, setPhotos] = useState<PhotoSlot[]>(createEmptySlots);
  const photosRef = useLatest(photos);

  const updateSlot = (index: number, patch: Partial<PhotoSlot>) =>
    setPhotos((prev) => prev.map((photo, i) => (i === index ? { ...photo, ...patch } : photo)));

  const { pickAndEdit, editorVisible, editorProps } = usePhotoEditorUpload({
    canStart: () => {
      if (photosRef.current.some((photo) => photo.loading)) {
        toastAlert.showToastError("Please wait for the current uploading to finish.");
        return false;
      }
      return true;
    },
    // No profile exists yet during sign-up, so the gender being entered is the one to use
    getGender: () => addProfileDataRef.current?.gender,
    // Photos fill the slots from the start, whichever empty box was tapped: the new one goes into the first empty
    // slot (photo 1 is the main one, and the grid never has gaps)
    onUploaded: (_tappedIndex: number, uploaded: UploadedPhoto) =>
      setPhotos((prev) => {
        const firstEmpty = prev.findIndex((photo) => !photo.image);
        if (firstEmpty === -1) return prev;
        return prev.map((photo, i) =>
          i === firstEmpty ? { ...photo, image: uploaded.url, imageId: uploaded.imageId, loading: false } : photo
        );
      }),
  });

  // Removes the slot at `index` and shifts the remaining photos left
  const removeSlotAndShiftLeft = (index: number) => {
    setPhotos((prev) => {
      const remaining = prev.filter((_, i) => i !== index);
      return [...remaining, emptySlot(0)].map((photo, i) => ({ ...photo, id: String(i + 1) }));
    });
  };

  const deleteImage = async (photo: PhotoSlot, index: number) => {
    if (photo.loading) return;

    // Never reached the backend: just clear it locally
    if (!photo.imageId) {
      removeSlotAndShiftLeft(index);
      return;
    }

    updateSlot(index, { loading: true });
    try {
      const res = await dispatch(deletePhotoAPI({ imageId: photo.imageId }) as any);
      if (res?.statusCode === 200 || res?.success || res?.code === 200) {
        removeSlotAndShiftLeft(index);
      } else {
        updateSlot(index, { loading: false });
        toastAlert.showToastError(res?.message || "Failed to delete image");
      }
    } catch (err: any) {
      console.error("[AddPhotosScreen] Delete API error:", err);
      updateSlot(index, { loading: false });
      toastAlert.showToastError(err?.message || "An error occurred while deleting the image");
    }
  };

  // Never more than there are slots, or Next could never show
  const minPhotos = Math.min(useMinPhotos(addProfileData?.gender), SLOT_COUNT);
  const uploadedPhotos = photos.filter((photo) => photo.image !== "");
  const remaining = Math.max(0, minPhotos - uploadedPhotos.length);
  const isUploading = photos.some((photo) => photo.loading);

  const onSubmit = () => {
    if (remaining > 0) {
      toastAlert.showToastError(`Please add ${remaining} more photo${remaining > 1 ? "s" : ""} to continue`);
      return;
    }
    // With no minimum the user can tap Skip/Next while a photo is still uploading; wait so it isn't lost
    if (isUploading) {
      toastAlert.showToastError("Please wait for the current upload to finish.");
      return;
    }
    dispatch(
      setAddProfile({
        ...addProfileData,
        gallery: uploadedPhotos.map((photo, index) => ({ priority: index === 0, url: photo.image })),
        fieldVisibility: { ...addProfileData?.fieldVisibility },
      })
    );
    NavigationService.navigate(NAVIGATION_LOCATION_SCREEN);
  };

  const renderSlot = (item: PhotoSlot, index: number) => (
    <ImageBackground key={item.id} source={turnOnCard} resizeMode="stretch" style={styles.slot}>
      <TouchableOpacityView
        onPress={() => {
          if (!item.image) pickAndEdit(index);
        }}
        style={styles.slotInner}
        disabled={item.loading}
      >
        {item.image ? (
          <View style={styles.fill}>
            <FastImage source={{ uri: item.image }} style={styles.fill} resizeMode="cover" />
            {item.loading && (
              <View style={styles.deletingOverlay}>
                <AppText color={OPECITY} weight={INTER_BOLD} type={TWELVE}>
                  Deleting...
                </AppText>
              </View>
            )}
          </View>
        ) : (
          <>
            <FastImage source={uploadIcon} resizeMode="contain" tintColor={CREAM} style={styles.icon} />
            <AppText type={SIXTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.uploadText}>
              Upload
            </AppText>
          </>
        )}
      </TouchableOpacityView>

      {item.image && !item.loading && (
        <TouchableOpacityView onPress={() => deleteImage(item, index)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.deleteButton}>
          <CloseCross size={metrics.hp1_2} color={CREAM} thickness={1.8} />
        </TouchableOpacityView>
      )}
    </ImageBackground>
  );

  // Skip is offered only when photos are optional (no minimum); Next turns peach once the minimum is met
  const canSkip = minPhotos === 0;
  const nextReady = remaining === 0 && uploadedPhotos.length > 0;

  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={{ paddingTop: insets.top + metrics.hp4 }}>
        <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
        <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
          Where Secrets Spark Love
        </AppText>
        <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          Add your best photos
        </AppText>
        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
          {minPhotos > 0 ? `Add at least ${minPhotos} of your best photos` : `Add up to ${SLOT_COUNT} of your best photos`}
        </AppText>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
        {photos.map(renderSlot)}
      </ScrollView>

      <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <View style={styles.buttonsRow}>
          {canSkip ? (
            <TouchableOpacityView onPress={onSubmit} activeOpacity={0.8} style={styles.skipButton}>
              <ImageBackground source={skipButtonFrame} resizeMode="stretch" style={styles.skipFrame}>
                <AppText type={SIXTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.skipText}>
                  Skip
                </AppText>
              </ImageBackground>
            </TouchableOpacityView>
          ) : null}
          <FrameButton label="Next" onPress={onSubmit} active={nextReady} style={styles.nextButton} />
        </View>
      </ImageBackground>
      {editorVisible && <PhotoEditorModal {...editorProps} />}
    </ImageBackground>
  );
};

export default AddPhotoScreen;

const ACCENT = "#E6B7A8";
const CREAM = "#F2EDE7";
const SIDE_PADDING = metrics.hp2_5;
const GAP = metrics.hp1_5;
// Rounded down: two columns plus the gap filled the width exactly, and pixel rounding could push the second one onto the next line
const SLOT_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - GAP) / 2);
const SLOT_HEIGHT = SLOT_WIDTH * 1.17;
/** How far the inner #212123 panel sits inside the board, showing the board as a frame */
const FRAME = 6;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#212123",
  },
  logo: {
    height: metrics.hp7,
    width: metrics.hp23,
    alignSelf: "center",
  },
  tagline: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp2,
  },
  subtitle: {
    color: "#BDBABC",
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: GAP,
    paddingHorizontal: SIDE_PADDING,
    paddingTop: metrics.hp2_5,
    paddingBottom: metrics.hp6,
  },
  // The turn-on board is the frame; the photo / upload area is a #212123 panel inside it
  slot: {
    width: SLOT_WIDTH,
    height: SLOT_HEIGHT,
    padding: FRAME,
  },
  slotInner: {
    flex: 1,
    backgroundColor: "#212123",
    borderRadius: metrics.hp1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  fill: {
    width: "100%",
    height: "100%",
  },
  icon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  uploadText: {
    color: "#7C7A7D",
    marginTop: metrics.hp0_5,
  },
  deletingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: {
    position: "absolute",
    top: FRAME + metrics.hp0_8,
    right: FRAME + metrics.hp0_8,
    width: metrics.hp3,
    height: metrics.hp3,
    borderRadius: metrics.hp1_5,
    backgroundColor: "rgba(21,21,23,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    marginTop: -metrics.hp5,
    paddingTop: metrics.hp6,
    paddingHorizontal: metrics.hp2,
  },
  buttonsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  skipButton: {
    width: "28%",
    height: metrics.hp7,
    marginRight: metrics.hp1_5,
  },
  skipFrame: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  skipText: {
    color: CREAM,
  },
  // FrameButton has its own side margins; inside this row they are not needed
  nextButton: {
    flex: 1,
    marginHorizontal: 0,
  },
});
