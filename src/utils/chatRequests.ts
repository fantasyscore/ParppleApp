/**
 * Message requests (crush notes) in the chats list.
 * A chat is still a request while its latest message is the crush note itself (nobody has replied yet): the backend
 * sends `lastMessage.isCrushNote: true`, and a pending note keeps type "crushNote".
 */
export const isRequestChat = (chat: any): boolean =>
  chat?.lastMessage?.isCrushNote === true ||
  chat?.lastMessage?.type === "crushNote" ||
  chat?.lastMessage?.messageType === "crushNote";

/** I sent this request (its crush note is mine) */
export const isSentRequest = (chat: any, myUserId?: string | null): boolean =>
  isRequestChat(chat) && !!myUserId && String(chat?.lastMessage?.senderId) === String(myUserId);

/** Someone sent me this request and I haven't answered yet */
export const isReceivedRequest = (chat: any, myUserId?: string | null): boolean =>
  isRequestChat(chat) && !isSentRequest(chat, myUserId);
