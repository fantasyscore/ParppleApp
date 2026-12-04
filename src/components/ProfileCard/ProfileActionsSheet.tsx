import React, { forwardRef, useCallback, useImperativeHandle, useState } from "react";
import { Dimensions, Modal, Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import { useDispatch } from "react-redux";
import metrics from "../../assets/Metrics";
import { Screen } from "../../theme/dimens";
import { AppText, FIFTEEN, OUTFIT_SEMI_BOLD, WHITE } from "../../common/AppText";
import { blockModalDark } from "../../helper/ImageAssets";
import ThemedConfirmDialog from "../../common/ThemedConfirmDialog";
import { openReport } from "../../navigation/ReportFlow";
import { blockByIdAPIUser } from "../../actions/authActions";

const CREAM = "#F2EDE7";
const DARK_TEXT = "#1A1A1A";
/** Roughly the menu's height (two rows), to open it above the dots when there is no room below */
const MENU_HEIGHT = metrics.hp12;
/** Time for the menu's Modal to go away before the next screen / dialog opens (iOS freezes otherwise) */
const AFTER_MENU_CLOSES_MS = 300;

/** Where the three dots are on the screen (from measureInWindow) */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProfileActionsSheetProps {
  /** Called after the profile was blocked, so the screen can drop it from its list */
  onBlocked?: (profile: any) => void;
}

export interface ProfileActionsSheetHandle {
  open: (profile: any, anchor?: MenuAnchor) => void;
}

/**
 * Report / Block for a profile in a list: the same small cream menu as the full profile view, opened right under
 * the card's three dots, plus the block confirmation dialog.
 */
const ProfileActionsSheet = forwardRef<ProfileActionsSheetHandle, ProfileActionsSheetProps>(({ onBlocked }, ref) => {
  const dispatch = useDispatch();
  const [profile, setProfile] = useState<any>({});
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [confirmBlockVisible, setConfirmBlockVisible] = useState(false);

  useImperativeHandle(ref, () => ({
    open: (target: any, at?: MenuAnchor) => {
      setProfile(target);
      setAnchor(at ?? null);
      setMenuVisible(true);
    },
  }));

  // The chosen action runs once the menu has gone: opening the confirm dialog (another Modal) or navigating
  // while the menu's Modal is still dismissing leaves iOS stuck on a frozen screen.
  const runAfterMenu = useCallback((action: () => void) => {
    setMenuVisible(false);
    setTimeout(action, AFTER_MENU_CLOSES_MS);
  }, []);

  const onReport = useCallback(
    // returnToOrigin: after the report is submitted, come back to this screen instead of going to Chats
    () => runAfterMenu(() => openReport({ reportedUserId: profile?.userId, returnToOrigin: true })),
    [profile?.userId, runAfterMenu]
  );
  const onBlock = useCallback(() => runAfterMenu(() => setConfirmBlockVisible(true)), [runAfterMenu]);

  const confirmBlock = useCallback(async () => {
    setConfirmBlockVisible(false);
    // Stay on the current screen (no jump to Chats) and remove the profile from its list
    const blocked = await dispatch(blockByIdAPIUser({ blockedId: profile?.userId }, { navigateToChats: false }));
    if (blocked) onBlocked?.(profile);
  }, [dispatch, profile, onBlocked]);

  // Under the dots, right edge lined up with them; above them when the card is near the bottom of the screen
  const windowHeight = Dimensions.get("window").height;
  const menuPosition = anchor
    ? {
        top: anchor.y + anchor.height + MENU_HEIGHT > windowHeight - metrics.hp10 ? anchor.y - MENU_HEIGHT : anchor.y + anchor.height,
        right: Math.max(metrics.hp1, Screen.Width - (anchor.x + anchor.width)),
      }
    : { top: windowHeight / 3, right: metrics.hp2 };

  return (
    <>
      <Modal animationType="fade" transparent statusBarTranslucent visible={menuVisible} onRequestClose={() => setMenuVisible(false)}>
        {/* Tapping anywhere else closes it */}
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuVisible(false)}>
          <View style={[styles.menu, menuPosition]}>
            <TouchableOpacity activeOpacity={0.7} onPress={onReport} style={styles.menuItem}>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.menuText}>
                Report
              </AppText>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity activeOpacity={0.7} onPress={onBlock} style={styles.menuItem}>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.menuText}>
                Block
              </AppText>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <BlockConfirmDialog
        visible={confirmBlockVisible}
        name={profile?.name}
        onConfirm={confirmBlock}
        onCancel={() => setConfirmBlockVisible(false)}
      />
    </>
  );
});

ProfileActionsSheet.displayName = "ProfileActionsSheet";

/** "Block X?" confirmation. Also used by the full profile view's three-dot menu. */
export const BlockConfirmDialog = ({ visible, name, onConfirm, onCancel }: { visible: boolean; name?: string; onConfirm: () => void; onCancel: () => void }) => (
  <ThemedConfirmDialog
    visible={visible}
    image={blockModalDark}
    title={`Block ${name || "this user"}?`}
    message="You won’t be able to undo this. Are you sure you want to continue?"
    confirmLabel="Yes, Block"
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);

export default ProfileActionsSheet;

const styles = StyleSheet.create({
  menuBackdrop: {
    flex: 1,
  },
  // Same as the full profile view's menu
  menu: {
    position: "absolute",
    minWidth: metrics.hp18,
    backgroundColor: CREAM,
    borderRadius: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp0_5,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  menuItem: {
    paddingVertical: metrics.hp1_5,
  },
  menuText: {
    color: DARK_TEXT,
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#1A1A1A26",
  },
});
