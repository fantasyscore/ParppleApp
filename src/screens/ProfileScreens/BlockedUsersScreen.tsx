import React, { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, ImageBackground, Modal, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useDispatch, useSelector } from "react-redux";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import BackHeader from "../../common/BackHeader";
import PortraitAvatar from "../../common/PortraitAvatar";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWENTY, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import metrics from "../../assets/Metrics";
import { blackIcon, chatUnreadBg, dummyfemaleProfile, dummyMaleProfile, homeChipPeach, locationIconWhiteNew } from "../../helper/ImageAssets";
import { unblockUserAPI } from "../../actions/authActions";
import { blockedUserIdOf } from "../../slices/loginServices/authSlice";
import { capitalizeFirstLetter } from "../../utils/profile";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
const DARK_TEXT = "#1B1B1E";
const SCREEN_COLOR = "#212123";

const MAX_NAME_LENGTH = 14;
/** Long names are cut so the age after them always stays visible */
const shortName = (name: string) => (name.length > MAX_NAME_LENGTH ? `${name.substring(0, MAX_NAME_LENGTH)}` : name);

const avatarOf = (item: any) => {
  const url = item?.profilePicture?.url ?? item?.profilePicture?.[0]?.url ?? item?.gallery?.[0]?.url;
  if (url) return { uri: url };
  return item?.gender === "male" ? dummyMaleProfile : dummyfemaleProfile;
};

/** Settings → Blocked Users: everyone you blocked, with an Unblock button that updates the list at once. */
const BlockedUsersScreen = () => {
  const dispatch = useDispatch();
  // The list lives in the store (auth.blockedUsers); undefined means it has not loaded yet
  const users: any[] | undefined = useSelector((state: any) => state.auth.blockedUsers);
  // The user the confirmation dialog is asking about (null = dialog closed)
  const [confirmUser, setConfirmUser] = useState<any>(null);

  // The list is loaded by the Settings screen before this page opens (see SettingScreen), so it is already here

  const unblock = useCallback((user: any) => dispatch(unblockUserAPI(user)), [dispatch]);

  const renderUser = ({ item }: { item: any }) => (
    <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.card}>
      <PortraitAvatar source={avatarOf(item)} style={styles.avatar} />
      <View style={styles.nameBox}>
        {/* "name, 25 yr", then the city */}
        <AppText type={SIXTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={styles.name}>
          {shortName(String(item?.username || item?.name || "User"))}
          {item?.age ? `, ${item.age} yr` : ""}
        </AppText>
        {item?.city ? (
          <View style={styles.cityRow}>
            <FastImage source={locationIconWhiteNew} resizeMode="contain" tintColor={MUTED} style={styles.cityIcon} />
            <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} numberOfLines={1} style={styles.cityText}>
              {capitalizeFirstLetter(item.city)}
            </AppText>
          </View>
        ) : null}
      </View>
      <TouchableOpacityView onPress={() => setConfirmUser(item)} style={styles.unblockTouch}>
        <ImageBackground source={homeChipPeach} resizeMode="stretch" style={styles.unblockButton}>
          <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.unblockText}>
            Unblock
          </AppText>
        </ImageBackground>
      </TouchableOpacityView>
    </ImageBackground>
  );

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      <BackHeader title="Blocked Users" />
      {users === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator color={ACCENT} />
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item, index) => blockedUserIdOf(item) || String(index)}
          renderItem={renderUser}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <View style={styles.emptyCircle}>
                <FastImage source={blackIcon} resizeMode="contain" tintColor={ACCENT} style={styles.emptyIcon} />
              </View>
              <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.emptyText}>
                You haven't blocked anyone.
              </AppText>
            </View>
          }
        />
      )}

      <Modal animationType="fade" transparent statusBarTranslucent visible={!!confirmUser} onRequestClose={() => setConfirmUser(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.modalTitle}>
              Unblock {confirmUser ? shortName(String(confirmUser?.username || confirmUser?.name || "this user")) : ""}?
            </AppText>
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.modalText}>
              They will be able to see your profile and find you on Parpple again.
            </AppText>
            <View style={styles.modalButtons}>
              <FrameButton pill label="Cancel" onPress={() => setConfirmUser(null)} style={styles.modalButton} />
              <FrameButton pill
                label="Yes, Unblock"
                active
                onPress={() => {
                  const user = confirmUser;
                  setConfirmUser(null);
                  if (user) unblock(user);
                }}
                style={styles.modalButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </AppSafeAreaView>
  );
};

export default BlockedUsersScreen;

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
    paddingBottom: metrics.hp10,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: metrics.hp10,
  },
  emptyCircle: {
    height: metrics.hp12,
    width: metrics.hp12,
    borderRadius: metrics.hp50,
    backgroundColor: "#35343A",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIcon: {
    height: metrics.hp5,
    width: metrics.hp5,
  },
  emptyText: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp3,
  },
  // One blocked user, on the same dark rounded box as an unread chat
  card: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: metrics.hp1_5,
    paddingHorizontal: metrics.hp1_5,
    marginBottom: metrics.hp1,
  },
  avatar: {
    height: metrics.hp6,
    width: metrics.hp6,
    borderRadius: metrics.hp3,
  },
  nameBox: {
    flex: 1,
    marginHorizontal: metrics.hp1_5,
  },
  name: {
    color: CREAM,
  },
  cityRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: metrics.hp0_3,
  },
  cityIcon: {
    height: metrics.hp1_8,
    width: metrics.hp1_8,
    marginRight: metrics.hp0_5,
  },
  cityText: {
    flexShrink: 1,
    color: MUTED,
  },
  unblockTouch: {
    flexShrink: 0,
  },
  unblockButton: {
    height: metrics.hp4,
    paddingHorizontal: metrics.hp2,
    alignItems: "center",
    justifyContent: "center",
  },
  unblockText: {
    color: DARK_TEXT,
  },
  // Confirmation: same look as the Logout popup in Settings
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(12, 12, 14, 0.8)",
    justifyContent: "center",
    paddingHorizontal: metrics.hp2,
  },
  modalCard: {
    backgroundColor: "#2A2A2D",
    borderRadius: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp3,
  },
  modalTitle: {
    color: CREAM,
    textAlign: "center",
  },
  modalText: {
    color: MUTED,
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
  },
  modalButtons: {
    flexDirection: "row",
    marginTop: metrics.hp3,
  },
  modalButton: {
    flex: 1,
    marginHorizontal: metrics.hp0_5,
  },
});
