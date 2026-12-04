import React from "react";
import ViewProfileAndroid from "../HomeScreens/ViewProfileAndroid";

/**
 * A match's profile, opened from the chat header. Same screen as the profile view from Home (new design), without
 * the like / dislike / crush-note buttons and the three-dot menu: the chat already has report / block.
 */
const SeeOtherUserProfile = ({ currentProfileData, setModalVisible, showFullProfile }: any) => (
    <ViewProfileAndroid
        fromChat
        currentProfileData={currentProfileData}
        setModalVisible={setModalVisible}
        showFullProfile={showFullProfile}
    />
);

export default SeeOtherUserProfile;
