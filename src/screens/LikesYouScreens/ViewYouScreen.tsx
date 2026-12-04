import React from "react";
import { viewProfileByOther, youView } from "../../actions/authActions";
import { tabViewedYou, tabViewedYouActive, tabYouViewed, tabYouViewedActive, viewedYouEmptyNew, viewsEmptyArt, viewsEmptyArtMen, viewsPremiumArt, visitsMaskIcon, whoVisitYourProfileWithOutPurches, youViewEmptuNew } from "../../helper/ImageAssets";
import EngagementScreen from "./shared/EngagementScreen";
import { EngagementConfig } from "./shared/engagementConfig";

const VIEWED_YOU = "Viewed You";
const YOU_VIEWED = "You Viewed";

const config: EngagementConfig = {
  tabs: [
    { key: VIEWED_YOU, label: "Viewed You", image: tabViewedYou, activeImage: tabViewedYouActive, imageWidth: 338 },
    { key: YOU_VIEWED, label: "You Viewed", image: tabYouViewed, activeImage: tabYouViewedActive, imageWidth: 356 },
  ],
  incomingListKey: "viewByOtherData",
  selectors: [(state) => state.auth.viewByOtherData, (state) => state.auth.viewYouData],
  refresh: () => [viewProfileByOther(), youView()],
  // Someone you viewed can be liked or disliked from here
  secondTabActions: { dislike: true, like: true },
  previewProps: (tabKey) => ({ likeYoue: "Likes You", ViewYoue: tabKey }),
  paywall: {
    image: whoVisitYourProfileWithOutPurches,
    titleTop: "Who’s",
    titleBottom: "watching You?",
    subtitle: "Let Your Mystery Drew Someone In.",
  },
  empty: {
    images: [viewedYouEmptyNew, youViewEmptuNew],
    resizeMode: "stretch",
    buttonLabel: "Visit Now",
    // Nothing to nudge you towards on "You Viewed": you already visited them
    showButton: (tabKey) => tabKey !== YOU_VIEWED,
  },
  lockedList: {
    bannerIcon: visitsMaskIcon,
    bannerTitle: (count) => `You got ${count} profile ${count === 1 ? "visit" : "visits"}`,
    bannerSubtitle: "Go premium to see who viewed you",
    rowTitle: "Someone viewed you",
    buttonLabel: "See who viewed you",
    caption: "Their photos and details stay hidden until you upgrade",
  },
  premiumLock: {
    art: viewsPremiumArt,
    icon: visitsMaskIcon,
    title: "See who Viewed you",
    subtitle: "Unlock Premium to see who is curious about your profile.",
  },
  lockedEmpty: [
    { image: viewsEmptyArt, imageForWomen: viewsEmptyArtMen, title: "No Visitors yet", subtitle: "Keep your profile fresh and visitors will follow." },
    { image: viewsEmptyArt, imageForWomen: viewsEmptyArtMen, title: "You haven’t viewed anyone", subtitle: "Browse profiles and your recent views will show up here." },
  ],
};

/** People who viewed you, and people you viewed. */
const ViewYouScreen = () => <EngagementScreen config={config} />;

export default ViewYouScreen;
