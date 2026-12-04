import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import metrics from "../../../assets/Metrics";
import { AppText, BLACK, ELEVEN, FORTEEN, INTER_MEDIUM, INTER_SEMI_BOLD, OPECITY, OUTFIT_REGULAR, SCHEHERAZADE_BOLD, SIXTEEN, THIRTEEN, TWELVE, WHITE } from "../../../common/AppText";
import PortraitAvatar from "../../../common/PortraitAvatar";
import { TouchableOpacityView } from "../../../common/TouchableOpacityView";

/**
 * A message request (crush note) inside a chat:
 * - I sent it and they haven't answered: an intro above the message and a "waiting" bar instead of the message box.
 * - They sent it to me: their profile card above the message, and Accept / Decline / Block instead of the message box.
 */

const ACCENT = "#E6B7A8";
/** "Waiting for X to accept" bar: olive-brown background, gold heading, grey text */
const WAITING_BACKGROUND = "#36301F";
const WAITING_GOLD = "#E2B865";
const WAITING_TEXT = "#B5ADA6";

/** "she" / "he" / "they" (and the matching forms) from the profile's gender */
export const pronounsFor = (gender?: string) => {
  const value = String(gender ?? "").toLowerCase();
  if (value.startsWith("f") || value === "woman") return { subject: "she", possessive: "her", accepts: "accepts" };
  if (value.startsWith("m") || value === "man") return { subject: "he", possessive: "his", accepts: "accepts" };
  return { subject: "they", possessive: "their", accepts: "accept" };
};

const capitalize = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

const ClockIcon = ({ size = 16, color = ACCENT }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
    <Path d="M12 7v5l3 2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** Above the request I sent (the top of the chat) */
export const SentRequestIntro = memo(({ name, gender }: { name: string; gender?: string }) => {
  const pronouns = pronounsFor(gender);
  return (
    <View style={styles.sentIntro}>
      <AppText type={THIRTEEN} weight={INTER_MEDIUM} color={OPECITY} style={styles.centerText}>
        You sent {name} a message request.{"\n"}
        {capitalize(pronouns.subject)}'ll see it in {pronouns.possessive} requests.
      </AppText>
    </View>
  );
});

/** Above a request sent to me: who it is from, with a link to their profile */
export const ReceivedRequestCard = memo(({ name, age, city, avatarSource, onViewProfile }: {
  name: string;
  age?: number | string;
  city?: string;
  avatarSource: any;
  onViewProfile: () => void;
}) => (
  <View style={styles.card}>
    <TouchableOpacityView activeOpacity={0.8} onPress={onViewProfile}>
      <PortraitAvatar source={avatarSource} style={styles.cardAvatar} />
    </TouchableOpacityView>
    <AppText type={SIXTEEN} weight={INTER_SEMI_BOLD} color={WHITE} style={styles.cardName} numberOfLines={1}>
      {name}
      {age ? `, ${age}y` : ""}
    </AppText>
    {city ? (
      <AppText type={THIRTEEN} weight={INTER_MEDIUM} color={WHITE} style={styles.cardLine} numberOfLines={1}>
        {capitalize(city)}
      </AppText>
    ) : null}
    <AppText type={THIRTEEN} weight={INTER_MEDIUM} color={OPECITY} style={styles.cardLine}>
      Wants to start a conversation
    </AppText>
    <TouchableOpacityView onPress={onViewProfile} hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}>
      <AppText type={THIRTEEN} weight={INTER_SEMI_BOLD} color={WHITE} style={styles.viewProfile}>
        View profile
      </AppText>
    </TouchableOpacityView>
  </View>
));

/** Instead of the message box after I sent a request */
export const WaitingRequestBar = memo(({ name, gender, bottomInset }: { name: string; gender?: string; bottomInset: number }) => {
  const pronouns = pronounsFor(gender);
  return (
    <View style={[styles.waitingBar, { paddingBottom: metrics.hp1 + bottomInset }]}>
      <View style={styles.waitingIcon}>
        <ClockIcon size={17} color={WAITING_GOLD} />
      </View>
      <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.waitingText}>
        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.waitingTitle}>
          Waiting for {name} to accept.
        </AppText>{" "}
        You can send one message with a request - you'll be able to reply freely once {pronouns.subject} {pronouns.accepts}. We'll let you know.
      </AppText>
    </View>
  );
});

/** Instead of the message box when someone sent me a request */
export const RespondRequestBar = memo(({ name, bottomInset, onAccept, onDecline, onBlock }: {
  name: string;
  bottomInset: number;
  onAccept: () => void;
  onDecline: () => void;
  onBlock: () => void;
}) => (
  <View style={[styles.respondBar, { paddingBottom: metrics.hp1_5 + bottomInset }]}>
    <AppText type={ELEVEN} weight={INTER_MEDIUM} color={OPECITY}>
      If you accept, {name} can see you've read this and you can reply.
    </AppText>
    <View style={styles.respondButtons}>
      <TouchableOpacityView onPress={onDecline} style={[styles.respondButton, styles.declineButton]}>
        <AppText type={FORTEEN} weight={SCHEHERAZADE_BOLD} color={WHITE}>
          Decline
        </AppText>
      </TouchableOpacityView>
      <TouchableOpacityView onPress={onAccept} style={[styles.respondButton, styles.acceptButton]}>
        <AppText type={FORTEEN} weight={SCHEHERAZADE_BOLD} color={BLACK}>
          Accept
        </AppText>
      </TouchableOpacityView>
    </View>
    <TouchableOpacityView onPress={onBlock} hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }} style={styles.blockLink}>
      <AppText type={TWELVE} weight={INTER_SEMI_BOLD} color={OPECITY}>
        Block {name}
      </AppText>
    </TouchableOpacityView>
  </View>
));

const styles = StyleSheet.create({
  centerText: {
    textAlign: "center",
    lineHeight: 20,
  },
  sentIntro: {
    paddingHorizontal: metrics.hp4,
    paddingVertical: metrics.hp3,
    alignItems: "center",
  },
  card: {
    alignItems: "center",
    paddingHorizontal: metrics.hp3,
    paddingTop: metrics.hp3,
    paddingBottom: metrics.hp4,
  },
  cardAvatar: {
    height: metrics.hp8,
    width: metrics.hp8,
    borderRadius: metrics.hp4,
    backgroundColor: "#2A2A2D",
    overflow: "hidden",
  },
  cardName: {
    marginTop: metrics.hp1_5,
    textTransform: "capitalize",
  },
  cardLine: {
    marginTop: metrics.hp0_3,
    textAlign: "center",
  },
  viewProfile: {
    color: ACCENT,
    marginTop: metrics.hp0_8,
  },
  waitingBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: WAITING_BACKGROUND,
    paddingHorizontal: metrics.hp2_5,
    paddingTop: metrics.hp2,
  },
  waitingIcon: {
    marginTop: 2,
    marginRight: metrics.hp1_5,
  },
  waitingText: {
    flex: 1,
    color: WAITING_TEXT,
    lineHeight: 20,
  },
  waitingTitle: {
    color: WAITING_GOLD,
  },
  accentText: {
    color: ACCENT,
  },
  respondBar: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp1_5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.25)",
    backgroundColor: "rgba(21,21,23,0.92)",
  },
  respondButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: metrics.hp1_5,
  },
  respondButton: {
    width: "48%",
    height: metrics.hp5_5,
    borderRadius: metrics.hp1_5,
    alignItems: "center",
    justifyContent: "center",
  },
  declineButton: {
    backgroundColor: "#555359",
  },
  acceptButton: {
    backgroundColor: ACCENT,
  },
  blockLink: {
    alignSelf: "center",
    marginTop: metrics.hp1_5,
  },
});
