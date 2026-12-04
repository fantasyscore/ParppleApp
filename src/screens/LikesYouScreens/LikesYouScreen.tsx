import React from "react";
import { likeByOther, likeYou } from "../../actions/authActions";
import { likesEmptyArt, likesEmptyArtMen, likesHeartIcon, likesPremiumArt, likeYouEmptyNew, tabLikesYou, tabLikesYouActive, tabYouLiked, tabYouLikedActive, whosWatchingYouWhitePurhces, youLikeEmptyNew } from "../../helper/ImageAssets";
import metrics from "../../assets/Metrics";
import EngagementScreen from "./shared/EngagementScreen";
import { EngagementConfig } from "./shared/engagementConfig";

const LIKES_YOU = "Likes You";
const YOU_LIKED = "You Liked";

const config: EngagementConfig = {
  tabs: [
    { key: LIKES_YOU, label: "Likes You", image: tabLikesYou, activeImage: tabLikesYouActive, imageWidth: 296 },
    { key: YOU_LIKED, label: "You Liked", image: tabYouLiked, activeImage: tabYouLikedActive, imageWidth: 310 },
  ],
  incomingListKey: "likeByOtherData",
  selectors: [(state) => state.auth.likeByOtherData, (state) => state.auth.likeYouData],
  refresh: () => [likeByOther(), likeYou()],
  // Profiles you already liked can't be liked / disliked again
  secondTabActions: { dislike: false, like: false },
  previewProps: (tabKey) => ({ likeYoue: tabKey }),
  paywall: {
    image: whosWatchingYouWhitePurhces,
    titleTop: "Who send",
    titleBottom: "You a heart?",
    subtitle: "Someone Couldn't Resist Taking a Look.",
  },
  empty: {
    images: [likeYouEmptyNew, youLikeEmptyNew],
    resizeMode: "cover",
    marginTop: -metrics.hp10,
    buttonLabel: "Discover Now",
    showButton: () => true,
  },
  lockedList: {
    bannerIcon: likesHeartIcon,
    bannerTitle: (count) => `You got ${count} ${count === 1 ? "like" : "likes"}`,
    bannerSubtitle: "Go premium to see who liked you",
    rowTitle: "Someone likes you",
    buttonLabel: "See who likes you",
    caption: "Their photos and details stay hidden until you upgrade",
  },
  premiumLock: {
    art: likesPremiumArt,
    icon: likesHeartIcon,
    title: "See who likes you",
    subtitle: "Unlock Premium to view and match with everyone who is interested.",
  },
  lockedEmpty: [
    { image: likesEmptyArt, imageForWomen: likesEmptyArtMen, title: "No likes yet", subtitle: "Your first like is on its way.\nAdd more photos to stand out." },
    { image: likesEmptyArt, imageForWomen: likesEmptyArtMen, title: "You haven’t liked anyone", subtitle: "Find someone who catches your eye and send a like." },
  ],
};

/** People who liked you, and people you liked. */
const LikesYouScreen = () => <EngagementScreen config={config} />;

export default LikesYouScreen;
