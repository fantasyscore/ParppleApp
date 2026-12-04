import React from "react";
import { StyleSheet, View } from "react-native";
import metrics from "../assets/Metrics";
import FastImage from "react-native-fast-image";
import { chatBackIcon, dummyfemaleProfile, dummyMaleProfile, tranperntThreeDot } from "../helper/ImageAssets";
import { AppText, OUTFIT_BOLD, OUTFIT_REGULAR, SIXTEEN, TWELVE, WHITE } from "./AppText";
import { TouchableOpacityView } from "./TouchableOpacityView";
import NavigationService from "../navigation/NavigationService";
import { useSelector } from "react-redux";

const ChatHeader = ({ onPress, setTabSelect, seeProfileOther }: any) => {
    const matchChatUserDetails = useSelector((state: any) => state.auth.matchChatUserDetails);
    const userData = useSelector((state: any) => state.auth.userData);
    console.log(matchChatUserDetails, "matchChatUserDetails");

    return (
        <View style={[styles.bottomLayer]}>
            <View style={styles.container}>
                {/* Back, photo and name take the room left of the three dots; a long name ends in "..." */}
                <TouchableOpacityView style={styles.left} onPress={() => NavigationService.goBack()}>
                    <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
                    <TouchableOpacityView style={styles.profileButton} onPress={seeProfileOther}>
                    <FastImage source={matchChatUserDetails?.profilePicture?.url ? { uri: matchChatUserDetails?.profilePicture?.url } : matchChatUserDetails?.gender == "male" ? dummyMaleProfile : dummyfemaleProfile} resizeMode="cover" style={styles.profileImage} />
                    <View style={styles.nameBlock}>
                        <AppText style={styles.name} numberOfLines={1} type={SIXTEEN} color={WHITE} weight={OUTFIT_BOLD}>
                            {matchChatUserDetails?.username ? matchChatUserDetails?.username : matchChatUserDetails?.name}
                        </AppText>
                        {/* Green dot + "Online now" under the name */}
                        {matchChatUserDetails?.online ? (
                            <View style={styles.onlineRow}>
                                <View style={styles.onlineDot} />
                                <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.onlineText}>
                                    Online now
                                </AppText>
                            </View>
                        ) : null}
                    </View>
                    </TouchableOpacityView>

                </TouchableOpacityView>
                <TouchableOpacityView onPress={onPress} style={styles.threeDotButton}>
                    {/* Same three dots as the Home cards */}
                    <FastImage source={tranperntThreeDot} resizeMode="contain" style={styles.threeDot} />
                </TouchableOpacityView>
            </View>

        </View>

    )
};
export default ChatHeader;
const styles = StyleSheet.create({
    bottomLayer: {
        height: metrics.hp13,
        width: "100%",
        paddingVertical: metrics.hp2,
        backgroundColor:"#151517",
        borderBottomWidth:metrics.hp0_1,
        borderBottomColor:"#FAFAFA0D"
    },
    container: {
        paddingHorizontal: metrics.hp2,
        marginTop: metrics.hp4_5,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    backIcon: {
        height: metrics.hp4,
        width: metrics.hp4
    },
    threeDot: {
        height: metrics.hp5,
        width: metrics.hp5
    },
    left: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    profileButton: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    nameBlock: {
        flex: 1,
        marginLeft: metrics.hp1_5,
    },
    name: {
        color: "#F2EDE7",
    },
    threeDotButton: {
        flexShrink: 0,
        marginLeft: metrics.hp1_5,
    },
    onlineRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: metrics.hp0_2,
    },
    onlineDot: {
        height: metrics.hp1,
        width: metrics.hp1,
        borderRadius: metrics.hp50,
        backgroundColor: "#39E75F",
        marginRight: metrics.hp0_7,
    },
    onlineText: {
        color: "#F2EDE7",
    },
    profileImage: {
        height: metrics.hp4,
        width: metrics.hp4,
        borderRadius: metrics.hp50,
        marginLeft: metrics.hp1
    },})