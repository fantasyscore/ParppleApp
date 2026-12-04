import React, { useCallback, useState } from "react";
import { Modal } from "react-native";
import { useSelector } from "react-redux";
import NavigationService from "../../navigation/NavigationService";
import ViewProfileAndroid from "../HomeScreens/ViewProfileAndroid";
import FullScreenImage from "../HomeScreens/FullScreenImage";

/**
 * My own profile as others see it (Edit Profile > Preview): the same profile screen as from Home (new design), in its
 * preview mode (no like / dislike buttons, no menu, photos clear). Tapping a photo opens it full screen.
 */
const ProfilePreviewNew = () => {
    const userData = useSelector((state: any) => state?.auth?.userData);
    const [viewer, setViewer] = useState<{ photos: any[]; index: number } | null>(null);

    const showFullProfile = useCallback((photos: any[], index: number = 0) => setViewer({ photos, index }), []);
    const close = useCallback(() => NavigationService.goBack(), []);

    return (
        <>
            <ViewProfileAndroid ownPreview currentProfileData={userData} setModalVisible={close} showFullProfile={showFullProfile} />
            <Modal animationType="fade" transparent statusBarTranslucent visible={!!viewer} onRequestClose={() => setViewer(null)}>
                {viewer ? (
                    <FullScreenImage
                        gallaryData={viewer.photos}
                        setFullImage={(open: boolean) => { if (!open) setViewer(null); }}
                        initialIndex={viewer.index}
                    />
                ) : null}
            </Modal>
        </>
    );
};

export default ProfilePreviewNew;
