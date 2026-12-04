import React from "react";
import { ImageBackground, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, PLAYFAIR_BOLD, TWELVE, WHITE } from "../../../../common/AppText";
import { profileCloseIcon, turnOnCard, uploadIcon } from "../../../../helper/ImageAssets";
import { Screen } from "../../../../theme/dimens";
import { ProfilePhoto } from "../hooks/useProfilePhotos";

const SIDE_PADDING = metrics.hp2;
const GAP = metrics.hp1_5;
// Rounded down: two columns plus the gap filled the width exactly, and pixel rounding could push the second one onto the next line
const TILE_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - GAP) / 2);
const TILE_HEIGHT = TILE_WIDTH * 1.2;
/** Width of the hand-drawn frame around each photo */
const FRAME = 6;

interface ProfilePhotosTabProps {
  photos: ProfilePhoto[];
  canAddMore: boolean;
  onUpload: () => void;
  onDelete: (photo: ProfilePhoto) => void;
  /** Tapping a photo: open it full screen at this index (of the photos) */
  onOpen: (index: number) => void;
}

/**
 * The "Photos" tab: an upload tile first (while more can be added), then the profile's photos two by two, each in
 * the hand-drawn frame with an X to delete it. Laid out with plain views: the whole profile page is the one that scrolls.
 */
const ProfilePhotosTab = ({ photos, canAddMore, onUpload, onDelete, onOpen }: ProfilePhotosTabProps) => (
  <View style={styles.grid}>
    {/* Upload always comes first (while fewer than the maximum photos are added) */}
    {canAddMore ? (
      <ImageBackground source={turnOnCard} resizeMode="stretch" style={styles.tile}>
        <TouchableOpacity activeOpacity={0.8} onPress={onUpload} style={[styles.inner, styles.upload]}>
          <FastImage source={uploadIcon} resizeMode="contain" tintColor="#F2EDE7" style={styles.uploadIcon} />
          <AppText type={FIFTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.uploadText}>
            Upload
          </AppText>
        </TouchableOpacity>
      </ImageBackground>
    ) : null}
    {photos.map((photo, index) => (
      <ImageBackground key={photo.id} source={turnOnCard} resizeMode="stretch" style={styles.tile}>
        <TouchableOpacity activeOpacity={0.9} disabled={!photo.image || photo.loading} onPress={() => onOpen(index)} style={styles.inner}>
          {photo.image ? <FastImage source={{ uri: photo.image }} resizeMode="cover" style={styles.fill} /> : null}
          {photo.loading ? (
            <View style={styles.deleting}>
              <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE}>
                Deleting...
              </AppText>
            </View>
          ) : null}
        </TouchableOpacity>
        {photo.image && !photo.loading ? (
          <TouchableOpacity onPress={() => onDelete(photo)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.deleteButton}>
            <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.deleteIcon} />
          </TouchableOpacity>
        ) : null}
      </ImageBackground>
    ))}
  </View>
);

export default ProfilePhotosTab;

const styles = StyleSheet.create({
  // Two columns: tiles at both edges, the space left over is the gap between them
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: GAP,
    paddingHorizontal: SIDE_PADDING,
    paddingTop: metrics.hp2,
  },
  tile: {
    width: TILE_WIDTH,
    height: TILE_HEIGHT,
    padding: FRAME,
  },
  inner: {
    flex: 1,
    borderRadius: metrics.hp1,
    overflow: "hidden",
    backgroundColor: "#212123",
  },
  fill: {
    width: "100%",
    height: "100%",
  },
  deleting: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: {
    position: "absolute",
    top: FRAME + metrics.hp0_8,
    right: FRAME + metrics.hp0_8,
  },
  deleteIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  upload: {
    alignItems: "center",
    justifyContent: "center",
  },
  uploadIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  uploadText: {
    color: "#7C7A7D",
    marginTop: metrics.hp1,
  },
});
