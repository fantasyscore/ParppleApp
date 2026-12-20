import React, { memo, useRef } from "react";
import { Image, ImageBackground, LayoutChangeEvent, ScrollView, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../assets/Metrics";
import { colors } from "../../theme/colors";
import { AppText, EIGHTEEN, ELEVEN, FORTEEN, INTER_SEMI_BOLD, OUTFIT_MEDIUM, SCHEHERAZADE_BOLD, SIXTEEN, THIRTEEN, TWELVE, TWENTY, WHITE } from "../../common/AppText";
import { ScheherazadeNewBoldFont } from "../../theme/typography";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import PortraitAvatar from "../../common/PortraitAvatar";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../navigation/routes";
import { PHOTO_ASPECT_RATIO } from "../../helper/Constants";
import { Screen } from "../../theme/dimens";
import {
  actionDislike,
  actionLike,
  actionSend,
  blurCountIcon,
  dummyfemaleProfile,
  gallaryICon,
  locIcon,
  lockIconWhite,
  newChipOrange,
  homeChipDark,
  middleOfList,
  rightArrowIcon,
  straightenIcon,
  tranperntThreeDot,
  trunOnIcon,
  verifedBadge,
} from "../../helper/ImageAssets";
import { capitalizeFirstLetter } from "../../utils/profile";
import { dummyProfileFor, isMaleGender } from '../../helper/profileImage';
import { MenuAnchor } from "./ProfileActionsSheet";

// FlatList getItemLayout depends on these, so they are exported with the card
// Each card is as tall as its own content (Online line, turn-on chips... differ per profile) and every card ends
// with the same gap, so the space between profiles is always the same
const CARD_MARGIN_BOTTOM = metrics.hp0_5;

const MAX_VISIBLE_TURN_ONS = 3;
const MAX_NAME_LENGTH = 20;
/** Room for the name / online column: screen minus the list's side padding (hp2 each side), the photo and its gap */
const HEADER_INFO_WIDTH = Screen.Width - metrics.hp2 * 2 - metrics.hp8 - metrics.hp2;
/** Photo tile height (the bio box is the same size) */
const TILE_HEIGHT = metrics.hp29;
/** For laying something over a card's photos (Home's Unlock Profiles banner): the photo height and the card's gap */
export const CARD_PHOTO_HEIGHT = TILE_HEIGHT;
export const CARD_GAP_BELOW = CARD_MARGIN_BOTTOM;
// Scheherazade New has tall ascenders and descenders, so its lines need extra room
const BIO_LINE_HEIGHT = 26;
const BIO_PADDING_VERTICAL = metrics.hp2;
/** As many bio lines as fit inside the box on this screen; a longer bio ends with "..." at the end of the last line */
const BIO_MAX_LINES = Math.max(1, Math.floor((TILE_HEIGHT - BIO_PADDING_VERTICAL * 2) / BIO_LINE_HEIGHT));
const CREAM = "#F2EDE7";
const ONLINE_GREEN = "#39E75F";
const NAME_PEACH = "#E6B7A8";
const MAX_CITY_LENGTH = 25;

const truncate = (text: string, limit: number) => (text.length > limit ? `${text.substring(0, limit)}...` : text);
const goToSubscription = () => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);

/**
 * The "New" badge is shown only for users who joined in the last 7 days.
 * Likes / views lists send the join date as `accountCreatedAt`; discovery (Home) sends it as `createdAt`.
 */
const NEW_USER_DAYS = 7;
const NEW_USER_MS = NEW_USER_DAYS * 24 * 60 * 60 * 1000;
const isNewUser = (createdAt?: string | number) => {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (isNaN(created)) return false;
  return Date.now() - created < NEW_USER_MS;
};

/** Which field of the profile holds its photos: discovery uses `gallery`, likes/views use `profilePicture`. */
export type PhotoField = "gallery" | "profilePicture";

export interface ProfileListCardProps {
  item: any;
  photoField?: PhotoField;
  /**
   * Full list of turn-ons. When given, the profile's `turnOns` are ids that are resolved against
   * it (likes/views payloads); otherwise `turnOns` already holds the turn-on objects (discovery).
   */
  turnOnData?: any[];
  /** Hide the dislike / like buttons (e.g. profiles you already liked) */
  showDislike?: boolean;
  showLike?: boolean;
  /** Profiles are locked for this man (his profile is hidden): lock icon on photos, taps and dislike open the paywall */
  isLocked: boolean;
  /** Photos are blurred (a man without a subscription); without isLocked there is no lock icon. Defaults to isLocked. */
  isBlurred?: boolean;
  onLike: (item: any) => void;
  onDislike: (item: any) => void;
  onOpenPreview: (item: any) => void;
  onCrushNote: (item: any) => void;
  onOpenGallery: (gallery: any[], index: number) => void;
  /** Shows the three-dot (report / block) button when provided */
  onOpenActions?: (item: any, anchor?: MenuAnchor) => void;
  /**
   * Reports how tall the card is below its photos (buttons, turn-ons, divider; not the gap after the card), so
   * something can be laid over its lower part (Home's Unlock Profiles banner over the last profile). Measured only
   * when given.
   */
  onBelowPhotosHeight?: (height: number) => void;
}

const photosOf = (item: any, photoField: PhotoField): any[] => item?.[photoField] ?? [];

const CardHeader = ({ item, photoField, onOpenPreview, onOpenActions }: Pick<ProfileListCardProps, "item" | "onOpenPreview" | "onOpenActions"> & { photoField: PhotoField }) => {
  const photos = photosOf(item, photoField);
  const threeDotRef = useRef<View>(null);
  // A long name is just cut (no "..."): the ", 21 yr" right after it reads as its end. Its spaces are non-breaking:
  // otherwise a one-line Text cuts at the last whole word ("Typography Obsidian" showed only "Typography" and left
  // a gap before the age); this way it fills the room up to the age, letter by letter.
  const name = (item.username || item.name || "").substring(0, MAX_NAME_LENGTH).trimEnd().replace(/ /g, "\u00A0");
  const cityName = capitalizeFirstLetter(truncate(item.city ?? "", MAX_CITY_LENGTH));
  const showNewBadge = isNewUser(item?.accountCreatedAt ?? item?.createdAt);
  const avatarSource = photos.length
    ? { uri: photos[0]?.url, priority: FastImage.priority.normal, cache: FastImage.cacheControl.immutable }
    : dummyProfileFor(item?.gender);

  return (
    <TouchableOpacityView activeOpacity={1} onPress={() => onOpenPreview(item)} style={styles.cardHeaderRow}>
      {/* Photo with the green online dot on its corner */}
      <View>
        <PortraitAvatar source={avatarSource} style={styles.avatar} />
        {item.online ? <View style={styles.onlineUserDot} /> : null}
      </View>
      <View style={styles.headerInfo}>
        <View style={styles.nameContainer}>
          {/* Only the name shrinks (ends in "..."): the age, the badge and the three dots always keep their room */}
          <View style={styles.nameRow}>
            <AppText type={SIXTEEN} weight={SCHEHERAZADE_BOLD} color={WHITE} numberOfLines={1} ellipsizeMode="clip" style={[styles.nameText, styles.nameShrink]}>
              {name}
            </AppText>
            <AppText type={TWENTY} color={WHITE} numberOfLines={1} style={[styles.nameText, styles.noShrink]}>
              , {item.age} yr
            </AppText>
            {item?.faceVerified ? (
              <FastImage source={verifedBadge} resizeMode="contain" style={styles.verifiedBadge} />
            ) : null}
          </View>
          {onOpenActions ? (
            // Measured on tap so the Report / Block menu opens right under the dots
            <View ref={threeDotRef} collapsable={false} style={styles.threeDotButton}>
              <TouchableOpacityView
                onPress={() => {
                  const dots = threeDotRef.current;
                  if (!dots) return onOpenActions(item);
                  dots.measureInWindow((x, y, width, height) => onOpenActions(item, { x, y, width, height }));
                }}
              >
                <FastImage source={tranperntThreeDot} resizeMode="contain" style={styles.threeDot} />
              </TouchableOpacityView>
            </View>
          ) : null}
        </View>
        {/* New | city | height */}
        <View style={[styles.metaLine, { marginTop: showNewBadge ? -metrics.hp1_5 : -metrics.hp1 }]}>
          {showNewBadge ? (
            <FastImage source={newChipOrange} resizeMode="contain" style={styles.newBadge} />
          ) : null}
          {cityName ? (
            <>
              {showNewBadge ? <View style={styles.divider} /> : null}
              <View style={styles.metaRow}>
                <FastImage source={locIcon} resizeMode="contain" style={styles.metaIcon} />
                <AppText color={WHITE} weight={INTER_SEMI_BOLD}>
                  {" "}{cityName}
                </AppText>
              </View>
            </>
          ) : null}
          {showNewBadge || cityName ? <View style={styles.divider} /> : null}
          <View style={[styles.metaRow, styles.noShrink]}>
            <FastImage source={straightenIcon} resizeMode="contain" style={styles.metaIcon} />
            <AppText color={WHITE} weight={INTER_SEMI_BOLD}>
              {" "}{item.height} ft
            </AppText>
          </View>
        </View>
      </View>
    </TouchableOpacityView>
  );
};

const CardGallery = ({ item, photoField, isLocked, isBlurred, onOpenGallery }: Pick<ProfileListCardProps, "item" | "isLocked" | "isBlurred" | "onOpenGallery"> & { photoField: PhotoField }) => {
  const photos = photosOf(item, photoField);
  const blurred = isLocked || !!isBlurred;
  const hasBio = !!String(item?.bio ?? '').trim();
  // A woman with no photo and no bio would leave an empty box: the dummy female photo stands in for it
  if (!photos.length && !hasBio && !isMaleGender(item?.gender)) {
    return (
      <TouchableOpacityView
        activeOpacity={1}
        onPress={isLocked ? goToSubscription : undefined}
        style={[styles.galleryItem, styles.bioTileAlone]}
      >
        <FastImage source={dummyfemaleProfile} style={styles.galleryImage} />
      </TouchableOpacityView>
    );
  }
  if (!photos.length) {
    return (
      <TouchableOpacityView
        activeOpacity={1}
        onPress={isLocked ? goToSubscription : undefined}
        // Same gap above it as the photo row has, so the box sits where it would next to photos
        style={[styles.galleryItem, styles.bioTile, styles.bioTileAlone]}
      >
        <AppText style={styles.bioTileText} color={WHITE} type={TWELVE} weight={SCHEHERAZADE_BOLD}>
          {item.bio}
        </AppText>
      </TouchableOpacityView>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galleryContent}>
      {photos.map((img: any, idx: number) => (
        <TouchableOpacityView
          activeOpacity={1}
          // A blurred photo can't be opened full size (that would show it clearly): it leads to the subscription
          onPress={() => (blurred ? goToSubscription() : onOpenGallery(photos, idx))}
          key={img?.url ?? idx}
          style={styles.galleryItem}
        >
          {blurred ? (
            <Image source={{ uri: img.url }} blurRadius={10} style={styles.galleryImage} />
          ) : (
            <FastImage
              source={{ uri: img.url, priority: FastImage.priority.normal, cache: FastImage.cacheControl.immutable }}
              style={styles.galleryImage}
            />
          )}
          {isLocked ? (
            <>
              <View style={styles.galleryDim} />
              <View style={styles.lockOverlay}>
                <FastImage source={lockIconWhite} resizeMode="contain" style={styles.lockIcon} />
              </View>
            </>
          ) : null}
          <ImageBackground source={blurCountIcon} resizeMode="contain" style={styles.photoCounter}>
            <FastImage source={gallaryICon} resizeMode="contain" style={styles.photoCounterIcon} />
            <AppText type={ELEVEN} color={WHITE} weight={INTER_SEMI_BOLD}>
              {" "}{idx + 1} / {photos.length}
            </AppText>
          </ImageBackground>
        </TouchableOpacityView>
      ))}
      {/* No bio: no empty box after the photos */}
      {hasBio ? (
        <TouchableOpacityView
          activeOpacity={1}
          onPress={isLocked ? goToSubscription : undefined}
          style={[styles.galleryItem, styles.bioTile]}
        >
          <AppText style={styles.bioTileText}  color={WHITE} type={TWELVE} weight={SCHEHERAZADE_BOLD}>
            {item.bio}
          </AppText>
        </TouchableOpacityView>
      ) : null}
    </ScrollView>
  );
};

const TurnOnChip = ({ label }: { label: string }) => (
  <ImageBackground source={homeChipDark} resizeMode="stretch" style={styles.turnOnChip}>
    <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.creamText}>
      {label}
    </AppText>
  </ImageBackground>
);

const CardTurnOns = ({ item, turnOnData, onOpenPreview }: Pick<ProfileListCardProps, "item" | "turnOnData" | "onOpenPreview">) => {
  const profileTurnOns: any[] = item?.turnOns ?? [];
  const turnOns: any[] = turnOnData
    ? turnOnData.filter((turnOn: any) => profileTurnOns.some((own: any) => String(own?._id) === String(turnOn?._id)))
    : profileTurnOns;

  return (
    <>
      <TouchableOpacityView activeOpacity={1} onPress={() => onOpenPreview(item)} style={styles.rowCentered}>
        <FastImage source={trunOnIcon} resizeMode="contain" style={styles.turnOnIcon} />
        <AppText color={WHITE} type={EIGHTEEN} weight={OUTFIT_MEDIUM} style={styles.creamText}>
          {"  "}{profileTurnOns.length} turn-ons{"    "}
        </AppText>
        <FastImage source={rightArrowIcon} resizeMode="contain" style={styles.turnOnArrow} />
      </TouchableOpacityView>
      <TouchableOpacityView activeOpacity={1} onPress={() => onOpenPreview(item)} style={styles.turnOnChips}>
        {turnOns.slice(0, MAX_VISIBLE_TURN_ONS).map((turnOn: any, index: number) => (
          <TurnOnChip key={turnOn?._id ?? turnOn?.id ?? index} label={turnOn?.value} />
        ))}
        {turnOns.length > MAX_VISIBLE_TURN_ONS ? <TurnOnChip label={`+${turnOns.length - MAX_VISIBLE_TURN_ONS}`} /> : null}
      </TouchableOpacityView>
    </>
  );
};

type LayoutHandler = ((event: LayoutChangeEvent) => void) | undefined;
/**
 * Hands the card its layout handlers when `onBelowPhotosHeight` is given (none otherwise), and reports the height
 * below the photos once both the card and its photos are measured.
 */
const MeasuredCard = ({ onBelowPhotosHeight, children }: {
  onBelowPhotosHeight?: (height: number) => void;
  children: (onCardLayout: LayoutHandler, onGalleryLayout: LayoutHandler) => React.ReactElement;
}) => {
  const cardHeightRef = useRef(0);
  const galleryBottomRef = useRef(0);
  const report = () => {
    if (onBelowPhotosHeight && cardHeightRef.current > 0 && galleryBottomRef.current > 0) {
      onBelowPhotosHeight(Math.max(0, cardHeightRef.current - galleryBottomRef.current));
    }
  };
  if (!onBelowPhotosHeight) {
    return children(undefined, undefined);
  }
  return children(
    (event) => {
      cardHeightRef.current = event.nativeEvent.layout.height;
      report();
    },
    (event) => {
      const { y, height } = event.nativeEvent.layout;
      galleryBottomRef.current = y + height;
      report();
    }
  );
};

/**
 * One profile in the discovery feed. Memoized: it re-renders only when its own
 * profile or the (stable) handlers change, not on every list update or swipe elsewhere.
 */
const ProfileListCard = memo(
  ({
    item,
    photoField = "gallery",
    turnOnData,
    showDislike = true,
    showLike = true,
    isLocked,
    isBlurred,
    onLike,
    onDislike,
    onOpenPreview,
    onCrushNote,
    onOpenGallery,
    onOpenActions,
    onBelowPhotosHeight,
  }: ProfileListCardProps) => (
    <MeasuredCard onBelowPhotosHeight={onBelowPhotosHeight}>
      {(onCardLayout, onGalleryLayout) => (
    <View style={styles.card} onLayout={onCardLayout}>
      <CardHeader item={item} photoField={photoField} onOpenPreview={onOpenPreview} onOpenActions={onOpenActions} />

      <View style={styles.galleryWrap} onLayout={onGalleryLayout}>
        <CardGallery item={item} photoField={photoField} isLocked={isLocked} isBlurred={isBlurred} onOpenGallery={onOpenGallery} />
      </View>

      <View style={styles.actionsRow}>
        {showDislike ? (
          <TouchableOpacityView activeOpacity={1} onPress={() => (isLocked ? goToSubscription() : onDislike(item))}>
            <FastImage source={actionDislike} resizeMode="contain" style={styles.dislikeButton} />
          </TouchableOpacityView>
        ) : null}
        {showLike ? (
          <TouchableOpacityView activeOpacity={1} onPress={() => onLike(item)}>
            <FastImage source={actionLike} resizeMode="contain" style={styles.likeButton} />
          </TouchableOpacityView>
        ) : null}
        <TouchableOpacityView activeOpacity={1} onPress={() => onCrushNote(item)}>
          <FastImage source={actionSend} resizeMode="contain" style={styles.chatButton} />
        </TouchableOpacityView>
      </View>

      <CardTurnOns item={item} turnOnData={turnOnData} onOpenPreview={onOpenPreview} />
      <FastImage source={middleOfList} resizeMode="stretch" style={styles.footerDivider} />
    </View>
      )}
    </MeasuredCard>
  ),
  (prev, next) =>
    prev.item === next.item &&
    prev.photoField === next.photoField &&
    prev.turnOnData === next.turnOnData &&
    prev.showDislike === next.showDislike &&
    prev.showLike === next.showLike &&
    prev.isLocked === next.isLocked &&
    prev.isBlurred === next.isBlurred &&
    prev.onLike === next.onLike &&
    prev.onDislike === next.onDislike &&
    prev.onOpenPreview === next.onOpenPreview &&
    prev.onCrushNote === next.onCrushNote &&
    prev.onOpenGallery === next.onOpenGallery &&
    prev.onOpenActions === next.onOpenActions &&
    prev.onBelowPhotosHeight === next.onBelowPhotosHeight
);

export default ProfileListCard;

const styles = StyleSheet.create({
  card: {
    width: "100%",
    marginBottom: CARD_MARGIN_BOTTOM,
  },
  rowCentered: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardHeaderRow: {
    marginTop: metrics.hp2,
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    height: metrics.hp8,
    width: metrics.hp8,
    borderRadius: metrics.hp50,
  },
  onlineUserDot: {
    height: metrics.hp2,
    width: metrics.hp2,
    borderRadius: metrics.hp50,
    backgroundColor: ONLINE_GREEN,
    borderWidth: metrics.hp0_3,
    borderColor: "#2A2A2C",
    position: "absolute",
    right: 0,
    bottom: metrics.hp0_5,
  },
  creamText: {
    color: CREAM,
  },
  // Fixed width (the screen minus the list's side padding and the photo): the name's line can never grow past the
  // screen and push the three dots out
  headerInfo: {
    width: HEADER_INFO_WIDTH,
    marginLeft: metrics.hp2,
  },
  nameContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: -metrics.hp1_5,
  },
  nameRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  // Peach name in Scheherazade New, as before the redesign
  nameText: {
    color: NAME_PEACH,
    fontFamily: ScheherazadeNewBoldFont,
  },
  nameShrink: {
    flexShrink: 1,
  },
  noShrink: {
    flexShrink: 0,
  },
  // On the name's line, after it; never shrinks
  threeDotButton: {
    flexShrink: 0,
    marginLeft: metrics.hp1,
  },
  verifiedBadge: {
    height: metrics.hp2_7,
    width: metrics.hp2_7,
    marginLeft: metrics.hp1,
  },
  threeDot: {
    height: metrics.hp4,
    width: metrics.hp4,
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",

  },
  // Orange "New" pill
  newBadge: {
    height: metrics.hp3_7,
    width: metrics.hp4_5,
  },
  newBadgeText: {
    color: "#1A1A1A",
  },
  divider: {
    height: metrics.hp2,
    width: metrics.hp0_1,
    backgroundColor: colors.white,
    marginRight: metrics.hp1,
    marginLeft: metrics.hp1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    // marginTop: -metrics.hp0_5,
  },
  metaIcon: {
    height: metrics.hp2,
    width: metrics.hp2,
  },
  galleryWrap: {
    width: "100%",
    alignSelf: "center",
  },
  galleryContent: {
    overflow: "hidden",
    marginTop: metrics.hp2,
    gap: metrics.hp0_5,
  },
  galleryItem: {
    // 3:4 portrait tile, same ratio the photos are cropped to on upload
    width: TILE_HEIGHT * PHOTO_ASPECT_RATIO,
    height: TILE_HEIGHT,
    overflow: "hidden",
  },
  galleryImage: {
    width: "100%",
    height: "100%",
    borderWidth: metrics.hp0_1,
    borderColor: "#FFFFFF80",
  },
  galleryDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  lockIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  photoCounter: {
    height: metrics.hp3_5,
    width: metrics.hp6_5,
    position: "absolute",
    bottom: metrics.hp1,
    left: metrics.hp1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  photoCounterIcon: {
    height: metrics.hp1_8,
    width: metrics.hp1_8,
  },
  // Bio tile: no box, the text centred in Scheherazade New (as before the redesign)
  bioTile: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: metrics.hp3,
    paddingVertical: BIO_PADDING_VERTICAL,
  },
  bioTileAlone: {
    marginTop: metrics.hp2,
  },
  bioTileText: {
      textAlign: "center",
    lineHeight: metrics.hp2_5,
    fontFamily: ScheherazadeNewBoldFont
  },
  bioOnlyCard: {
    width: metrics.hp30,
    height: metrics.hp37,
    marginTop: metrics.hp3,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp2,
    alignItems: "center",
    justifyContent: "center",
  },
  bioOnlyText: {
    textAlign: "center",
    lineHeight: metrics.hp2,
  },
  // The button images include their soft shadow around the circle, so they are drawn larger than the circles
  // look and pulled up to sit across the bottom edge of the photos
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: -metrics.hp5,
  },
  dislikeButton: {
    height: metrics.hp10,
    width: metrics.hp10,
  },
  likeButton: {
    height: metrics.hp11,
    width: metrics.hp11,
    marginHorizontal: metrics.hp0_5,
  },
  chatButton: {
    height: metrics.hp10,
    width: metrics.hp10,
  },
  turnOnIcon: {
    height: metrics.hp3_2,
    width: metrics.hp3_2,
  },
  turnOnArrow: {
    height: metrics.hp1_9,
    width: metrics.hp1_9,
    marginTop: metrics.hp0_5,
  },
  turnOnChips: {
    flexDirection: "row",
    alignItems: "center",
    gap: metrics.hp0_8,
    marginTop: metrics.hp1,
  },
  turnOnChip: {
    height: metrics.hp4,
    paddingHorizontal: metrics.hp2,
    alignItems: "center",
    justifyContent: "center",
  },
  footerDivider: {
    height: metrics.hp1_9,
    width: "100%",
    marginTop: metrics.hp1_5,
  },
});
