import React, { useCallback } from 'react';
import { Chat, Bubble, Time } from '@kesha-antonov/react-native-chat';
import { chatBackground, chatBackIcon, chatInfoIcon, parppleBotAvatar, timeShowNewBackground } from '../../helper/ImageAssets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSafeAreaView } from '../../common/AppSafeAreaView';
import { StyleSheet, View, ImageBackground } from 'react-native';
import { newColor } from '../../theme/colors';
import metrics from '../../assets/Metrics';
import { AppText, fontSize, INTER_SEMI_BOLD, OUTFIT_BOLD, OUTFIT_REGULAR, SIXTEEN, TEN, THIRTEEN, WHITE } from '../../common/AppText';
import { TouchableOpacityView } from '../../common/TouchableOpacityView';
import FastImage from 'react-native-fast-image';
import { interMedium } from '../../theme/typography';
import NavigationService from '../../navigation/NavigationService';

const USER_ID = 1;

const ChatMessage = [
  {
    _id: 1,
    text: 'Welcome to Parpple! This is where meaningful conversations begin—be genuine, stay respectful, and enjoy getting to know someone new.',
    createdAt: new Date(),
    user: {
      _id: 2,
      name: 'Parpple Team',
      avatar: parppleBotAvatar,
    },
  },
];

// Same look as a normal chat (TakingScreen): the other side's message is peach with dark text, the corner on its
// side small
const BUBBLE_WRAPPER_STYLE = {
  left: { backgroundColor: '#D59A87', borderRadius: metrics.hp2, borderBottomLeftRadius: metrics.hp0_5, marginBottom: metrics.hp1_2 },
  right: { backgroundColor: '#35343A', borderRadius: metrics.hp2, borderBottomRightRadius: metrics.hp0_5, marginBottom: metrics.hp1_2, marginRight: metrics.hp1 },
};
const BUBBLE_TEXT_STYLE = {
  left: { color: '#1B1B1E', fontSize: fontSize(15), fontFamily: interMedium },
  right: { color: '#F2EDE7', fontSize: fontSize(15), fontFamily: interMedium },
};
const TIME_TEXT_STYLE = { left: { color: '#5A5450', fontSize: fontSize(11) }, right: { color: '#B5ADA6', fontSize: fontSize(11) } };
const TIME_CONTAINER_STYLE = { left: { marginTop: 2 }, right: { marginTop: 2 } };
const CHAT_THEME = { colors: { background: 'transparent' } };
/** Gold of the note at the bottom (same as the "Waiting to accept" bar) */
const NOTE_GOLD = '#E2B865';

const BotChatScreen = () => {
  const insets = useSafeAreaInsets();
  const renderDay = useCallback((props: any) => {
    if (props.currentMessage?._id === 'typing-indicator') return null;
    const date = props.currentMessage?.createdAt ? new Date(props.currentMessage.createdAt) : null;
    if (!date) return null;

    const today = new Date();
    const isToday = date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();
    const displayText = isToday ? 'Today' : `${date.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getMonth()]} ${date.getFullYear()}`;

    return (
      <ImageBackground source={timeShowNewBackground} resizeMode='stretch' style={styles.dayLabel}>
        <AppText color={WHITE} weight={INTER_SEMI_BOLD} type={TEN}>{displayText}</AppText>
      </ImageBackground>
    );
  }, []);

  const renderBubble = useCallback((props: any) => (
    <Bubble {...props} wrapperStyle={BUBBLE_WRAPPER_STYLE} textStyle={BUBBLE_TEXT_STYLE} />
  ), []);

  const renderAvatar = useCallback(() => (
    <FastImage source={parppleBotAvatar} resizeMode='cover' style={styles.messageAvatar} />
  ), []);

  const renderTime = useCallback((props: any) => (
    <Time {...props} timeTextStyle={TIME_TEXT_STYLE} containerStyle={TIME_CONTAINER_STYLE} />
  ), []);

  const renderCustomInput = () => <></>;

  return (
    <AppSafeAreaView color={newColor.blackNew}>
      {/* Same header as a normal chat: back arrow, photo and name */}
      <View style={styles.header}>
        <TouchableOpacityView style={styles.headerRow} onPress={() => NavigationService.goBack()}>
          <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          <FastImage source={parppleBotAvatar} resizeMode="cover" style={styles.profileImage} />
          <AppText type={SIXTEEN} color={WHITE} weight={OUTFIT_BOLD} style={styles.name}>
            Parpple Team
          </AppText>
        </TouchableOpacityView>
      </View>
      <ImageBackground source={chatBackground} resizeMode="cover" style={styles.containerChat}>
        <Chat
          messages={ChatMessage}
          user={{ _id: USER_ID, name: 'Current User' }}
          renderAvatar={renderAvatar}
          renderBubble={renderBubble}
          renderDay={renderDay}
          renderTime={renderTime}
          renderInputToolbar={renderCustomInput}
          theme={CHAT_THEME}
          darkTheme={CHAT_THEME}
        />
      </ImageBackground>
      {/* No message box here: a note in its place explains why (same look as the "Waiting to accept" bar of a chat) */}
      <View style={[styles.noReplyBar, { paddingBottom: insets.bottom + metrics.hp1 }]}>
        <FastImage source={chatInfoIcon} resizeMode="contain" tintColor={NOTE_GOLD} style={styles.noReplyIcon} />
        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.noReplyBody}>
          <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.noReplyTitle}>
            You can’t reply to this conversation.
          </AppText>{" "}
          This is an automated message from the Parpple team and replies aren’t monitored here. To chat with someone,
          match with them and start a conversation from your Chats.
        </AppText>
      </View>
    </AppSafeAreaView>
  );
};

export default BotChatScreen;

const styles = StyleSheet.create({
  // Same as ChatHeader
  header: {
    height: metrics.hp13,
    width: "100%",
    paddingVertical: metrics.hp2,
    backgroundColor: "#151517",
    borderBottomWidth: metrics.hp0_1,
    borderBottomColor: "#FAFAFA0D",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
    marginTop: metrics.hp4_5,
  },
  backIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  profileImage: {
    height: metrics.hp4,
    width: metrics.hp4,
    borderRadius: metrics.hp50,
    marginLeft: metrics.hp2_5,
  },
  name: {
    color: "#F2EDE7",
    marginLeft: metrics.hp1_5,
  },
  messageAvatar: {
    width: metrics.hp4,
    height: metrics.hp4,
    borderRadius: metrics.hp2,
    marginBottom: metrics.hp1_5,
  },
  dayLabel: {
    height: metrics.hp4,
    width: metrics.hp14,
    alignSelf: 'center',
    marginVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  noReplyBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#36301F",
    paddingHorizontal: metrics.hp2_5,
    paddingTop: metrics.hp2,
  },
  noReplyIcon: {
    height: metrics.hp2_22,
    width: metrics.hp2_22,
    marginTop: 2,
    marginRight: metrics.hp1_5,
  },
  noReplyTitle: {
    color: NOTE_GOLD,
  },
  noReplyBody: {
    flex: 1,
    color: "#B5ADA6",
    lineHeight: 20,
  },
  containerChat: { flex: 1, backgroundColor: newColor.blackNew, overflow: 'hidden' },
});
