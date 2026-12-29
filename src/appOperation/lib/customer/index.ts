
import { AppOperation } from "./../../index";
import { CUSTOMER_TYPE } from "../../types";
import { withSnapDevice } from "../../../services/snapDeviceService";

export default (appOperation: AppOperation) => ({
  /** Admin-managed rules (minimum photos, ...). No token needed */
  appConfigAPI: () =>
    appOperation.get(`dattingApp/app-config`, undefined, undefined, CUSTOMER_TYPE),
  addProfileAPI: (data: any) =>
    appOperation.post(`dattingApp/users/add-profile`, data, CUSTOMER_TYPE),
  datingProfileAPI: (data?: any) =>
    appOperation.post(`datting-profile/showProfiles`, data || {}, CUSTOMER_TYPE),
  swipeLikeDisLikeAPI: (data: any) =>
    appOperation.post(`datting-profile/swipe`, data, CUSTOMER_TYPE),
  turnOnAPI: (data: any) =>
    appOperation.post(`turn-ons/list`, data, CUSTOMER_TYPE),
  likesLikeYouAPI: () =>
    appOperation.post(`datting-profile/likesOnProfile`, {}, CUSTOMER_TYPE),
  youLikedAPI: () =>
    appOperation.post(`datting-profile/profilesLiked`, {}, CUSTOMER_TYPE),
  viewProfileByOtherAPI: () =>
    appOperation.post(`datting-profile/ViewedProfileByUser`, {}, CUSTOMER_TYPE),
  youViewAPI: () =>
    appOperation.post(`datting-profile/viewsOnProfile`, {}, CUSTOMER_TYPE),
  registerViewAPI: (viewedId: string) =>
    appOperation.post(`datting-profile/registerView`, { viewedId }, CUSTOMER_TYPE),
  otherDataProfileAPI: (data: any) =>
    appOperation.post(`dattingApp/users/user-profile`, data, CUSTOMER_TYPE),
  getProfileAPI: () =>
    appOperation.post(`dattingApp/users/me`, {}, CUSTOMER_TYPE),
  editProfileAPI: (data: any) =>
    appOperation.post(`dattingApp/users/edit-profile`, data, CUSTOMER_TYPE),
  attributesAPI: () =>
    appOperation.post(`attributes/getAttributes`, {}, CUSTOMER_TYPE),
  editFilterAPI: (data: any) =>
    appOperation.post(`dattingApp/users/edit-filters`, data, CUSTOMER_TYPE),
  discoverAPI: () =>
    appOperation.get(`datting-profile/discoveredProfiles`, undefined, undefined, CUSTOMER_TYPE),
  /** Chats list; body { skip, limit } for paging */
  newMatchesAPI: (data: { skip: number; limit: number }) =>
    appOperation.post(`matches/newMatches`, data, CUSTOMER_TYPE),
  publishProfileAPI: (data:any) =>
    appOperation.post(`dattingApp/users/toggle-publish`, data, CUSTOMER_TYPE),
  /** New Matches row / All Matches; body { skip, limit } for paging */
  recentMatchesAPI: (data: { skip: number; limit: number }) =>
    appOperation.post(`matches/recentMatches`, data, CUSTOMER_TYPE),
  userUnMatchApi: (data: any) =>
    appOperation.post(`app/Useraction/unmatch`, data, CUSTOMER_TYPE),
  blockedUsersAPI: () =>
    appOperation.get(`app/userAction/blocked-users`, undefined, undefined, CUSTOMER_TYPE),
  userBlockAPI: (data: any) =>
    appOperation.post(`app/Useraction/block`, data, CUSTOMER_TYPE),
  chatHistortAPI: (data: any, params: any) =>
    appOperation.post(`chat/conversation?page=${params?.page}&limit=${params?.limit}`, data, CUSTOMER_TYPE),
  /** Older messages: `data.skip` (messages already loaded) wins over `page` on servers that support it */
  loadChatMessagesAPI: (params: any, data: any) =>
    appOperation.post(`chat/conversation?page=${params?.page}&limit=${params?.limit}`, data, CUSTOMER_TYPE),
  // snapDevice: device data the backend forwards to Snap as the PURCHASE event
  subscriptionverifyAPI: async (data: any) =>
    appOperation.post(`subscription/verify`, await withSnapDevice(data), CUSTOMER_TYPE),
  verifyconsumableAPI: async (data: any) =>
    appOperation.post(`api/purchases/google/verify-consumable`, await withSnapDevice(data), CUSTOMER_TYPE),
  recoverPurchaseAPI: (data: any) =>
    appOperation.post(`api/purchases/google/recover`, data, CUSTOMER_TYPE),
  crushnotesSenderAPI: (data: any) =>
    appOperation.post(`api/v1/crush-note/send`, data, CUSTOMER_TYPE),
  boostActivateAPI: () =>
    appOperation.post(`api/v1/boost/activate`, {}, CUSTOMER_TYPE),
  advanceFilterAPI: (data: any) =>
    appOperation.post(`dattingApp/users/advance-filters`, data, CUSTOMER_TYPE),
  sendObject: (data: any) =>
    appOperation.post(`dattingApp/users/getObject`, data, CUSTOMER_TYPE),
  receivedCrushNotesAPI: () =>
    appOperation.get(`api/v1/crush-note/received`, undefined, undefined, CUSTOMER_TYPE),
  sentCrushNotesAPI: () =>
    appOperation.get(`api/v1/crush-note/sent`, undefined, undefined, CUSTOMER_TYPE),
  crushNoteAccecpt: (data: any) =>
    appOperation.post(`api/crush-notes/action`, data, CUSTOMER_TYPE),
  deleteAccount: () =>
    appOperation.post(`dattingApp/users/delete-account`, {}, CUSTOMER_TYPE),
  // Settings → Help & Feedback (in-app feedback / safety concerns, required by Play's Child Safety Standards policy)
  submitFeedbackAPI: (data: { category: string; message: string; email?: string }) =>
    appOperation.post(`api/feedback`, data, CUSTOMER_TYPE),
  // Settings → My Feedback: what this user sent and where each one stands (newest first, max 50 a page)
  myFeedbackAPI: (page: number, limit: number = 20) =>
    appOperation.get('api/feedback', { page, limit }, undefined, CUSTOMER_TYPE),
  reportUserAPI: (data: any) =>
    appOperation.post(`api/reports/reporteUser`, data, CUSTOMER_TYPE),
  iosPurchesAPI: (data:any) =>
    appOperation.post(`api/purchases/apple/verify-consumable`, data, CUSTOMER_TYPE),
  createFaceLivenessSessionAPI: () =>
    appOperation.post(`faceId/liveliness`, {}, CUSTOMER_TYPE),
  verifyFaceLivenessSessionAPI: (data: {sessionId: string}) =>
    appOperation.post(`faceId/verifySessionResult`, data, CUSTOMER_TYPE),
  blockByIdAPI: (data: any) =>
    appOperation.post(`app/userAction/blockById`, data, CUSTOMER_TYPE),
  // DELETE /chat/message/:id (no request body)
  deleteChatMessageAPI: (messageId: string) =>
    appOperation.send(`chat/message/${messageId}`, "DELETE", undefined, undefined, CUSTOMER_TYPE),
  uploadChatMediaAPI: (data: any) =>
    appOperation.post(`chat/media/upload`, data, CUSTOMER_TYPE),
  /** Photo checks (nudity, face, gender) before upload, on the photo without mask: multipart { image, gender } */
  verifyPhotoAPI: (data: FormData) =>
    appOperation.post(`asset/verify`, data, CUSTOMER_TYPE),
  /**
   * Stores a photo that passed asset/verify (mask / emoji may be on it): multipart { image }. Runs no checks, so it
   * must only be called after verify passed. (asset/upload, v1, is the old one-call check + upload for older builds.)
   */
  uplaodPhotoAPI: (data: any) =>
    appOperation.post(`asset/v2/upload`, data, CUSTOMER_TYPE),
  deletePhotoAPI: (data: { imageId: string }) =>
    appOperation.post(`asset/delete`, data, CUSTOMER_TYPE),
  // Account blocked by the admin: these keep working while the account is blocked
  accountBlockStatusAPI: () =>
    appOperation.get(`api/v1/account-block/status`, undefined, undefined, CUSTOMER_TYPE),
  accountRevokeRequestAPI: (data: { message?: string }) =>
    appOperation.post(`api/v1/account-block/revoke-request`, data, CUSTOMER_TYPE),
  /** The user's unblock requests for the current block (up to 50, newest first) */
  accountRevokeRequestsAPI: () =>
    appOperation.get('api/v1/account-block/revoke-requests', undefined, undefined, CUSTOMER_TYPE),
  logoutAPI: () =>
    appOperation.post(`dattingApp/users/logout`, {}, CUSTOMER_TYPE),
  // Photo warning: photos the admin flagged must be removed and replaced before the app can be used again
  activePhotoWarningAPI: () =>
    appOperation.get(`api/v1/photo-warning/active`, undefined, undefined, CUSTOMER_TYPE),
  removeWarningPhotoAPI: (warningId: string, photoId: string) =>
    appOperation.post(`api/v1/photo-warning/${warningId}/photos/${photoId}/remove`, {}, CUSTOMER_TYPE),
  replaceWarningPhotoAPI: (warningId: string, photoId: string, data: { imageId: string; url: string }) =>
    appOperation.post(`api/v1/photo-warning/${warningId}/photos/${photoId}/replace`, data, CUSTOMER_TYPE),
  // A flagged bio is fixed by writing a new one (saved to the profile right away)
  replaceWarningBioAPI: (warningId: string, bio: string) =>
    appOperation.post(`api/v1/photo-warning/${warningId}/bio/replace`, { bio }, CUSTOMER_TYPE),
  resolvePhotoWarningAPI: (warningId: string) =>
    appOperation.post(`api/v1/photo-warning/${warningId}/resolve`, {}, CUSTOMER_TYPE),
});
