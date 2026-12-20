import { connect } from 'socket.io-client';
import { AppState, AppStateStatus } from 'react-native';
import { appOperation } from '../appOperation';
import { isAppLocked, reportModeration } from '../moderation/moderationState';

/**
 * The backend sends a chat message as an in-app notification while the user has a socket open, and as a push
 * notification otherwise. So a socket must only be connected while the app is on screen: in the background or after
 * the app is closed the user has to get push notifications.
 */
const isAppInForeground = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

// The server's answers when it refuses a connection's login token (it sends `error`, then disconnects)
const TOKEN_REQUIRED_MESSAGE = 'authentication token is required';
const TOKEN_INVALID_MESSAGE = 'invalid or expired token';

/** The text of a socket `error` / `connect_error`: a string, `{ message }` or `{ data: { message } }` */
const socketErrorText = (err: any): string => {
  if (typeof err === 'string') return err;
  return String(err?.message ?? err?.data?.message ?? err?.data ?? '');
};

// Track all created sockets so we can safely disconnect them on logout.
const activeSockets = new Set<any>();

class LifecycleAwareSocket {
  private url: string;
  private rawSocket: any = null;
  private listeners: Map<string, Set<(...args: any[]) => void>> = new Map();
  // Listeners for every event (socket.io's onAny), re-attached on each reconnect like the named ones
  private anyListeners: Set<(event: string, ...args: any[]) => void> = new Set();
  private isDisconnectedByUser: boolean = false;
  /**
   * The server refused the login token. Connecting again with the same token fails the same way, so this connection
   * stays closed (no reconnect loop, also not on returning to the app). An invalid token logs the user out, and the
   * next login opens new connections with the new token.
   */
  private isRejectedByServer: boolean = false;
  private appStateSubscription: any = null;

  constructor(url: string) {
    this.url = url;
    this.connectInternal();

    // Listen to AppState globally inside the socket wrapper
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
  }

  private connectInternal() {
    if (this.isDisconnectedByUser || this.isRejectedByServer) return;
    // Blocked account / open photo warning: the app is locked and must stay offline (the server refuses a blocked
    // user anyway). Unlocking closes this socket so its owner opens a fresh one.
    if (isAppLocked()) {
      console.log('[LifecycleAwareSocket] App is locked by moderation, not connecting:', this.url);
      return;
    }
    // Logged out (or the token was dropped after a 401): no connection without a token
    if (!appOperation.customerToken) {
      console.log('[LifecycleAwareSocket] No auth token, not connecting:', this.url);
      return;
    }
    // Created (or asked to reconnect) while the app is in the background, e.g. by a screen's keep-alive timer that
    // still runs there: stay offline. handleAppStateChange connects when the app comes back to the foreground.
    if (!isAppInForeground()) {
      console.log('[LifecycleAwareSocket] App not in foreground, connecting when it returns:', this.url);
      return;
    }

    try {
      console.log('[LifecycleAwareSocket] Establishing fresh connection to:', this.url);
      const socket = connect(this.url, {
        transports: ['websocket'],
        forceNew: true,
        autoConnect: true,
        upgrade: false,
        rejectUnauthorized: false,
        reconnectionAttempts: 5,
        // The login token, read afresh on every (re)connect. The chat server needs it to open view-once photos.
        auth: (callback: (data: object) => void) => callback({ token: appOperation.customerToken }),
      });

      if (!socket) {
        throw new Error('Failed to instantiate raw socket');
      }

      this.rawSocket = socket;

      // Automatically re-attach all stored listeners
      this.listeners.forEach((callbacks, event) => {
        callbacks.forEach((callback) => {
          try {
            this.rawSocket.on(event, callback);
          } catch (e) {
            console.error(`[LifecycleAwareSocket] Error re-attaching listener for ${event}:`, e);
          }
        });
      });

      this.anyListeners.forEach((callback) => {
        try {
          this.rawSocket.onAny(callback);
        } catch (e) {
          console.error('[LifecycleAwareSocket] Error re-attaching onAny listener:', e);
        }
      });

      // The admin blocked the account (or a blocked user connected): the server disconnects right after this.
      // Same for a new photo warning. Reported to the moderation controller, which locks the app.
      this.rawSocket.on('account_blocked', (status: any) => {
        reportModeration({ kind: 'blocked', status: { ...(status || {}), isBlocked: true } });
      });
      // Suspended for some days (same data as the 403 ACCOUNT_SUSPENDED); the server disconnects right after this
      this.rawSocket.on('account_suspended', (status: any) => {
        reportModeration({ kind: 'suspended', status: { ...(status || {}), isSuspended: true } });
      });
      this.rawSocket.on('photo_warning', (warning: any) => {
        if (warning?._id) reportModeration({ kind: 'photoWarning', warning });
      });

      // Handle raw socket errors defensively. A refused token comes as `error` (or as `connect_error`, when the server
      // refuses it while connecting).
      this.rawSocket.on('connect_error', (err: any) => {
        console.warn('[LifecycleAwareSocket] Raw socket connect_error:', err);
        this.handleAuthError(err);
      });

      this.rawSocket.on('error', (err: any) => {
        console.warn('[LifecycleAwareSocket] Raw socket error:', err);
        this.handleAuthError(err);
      });

    } catch (error) {
      console.error('[LifecycleAwareSocket] Error inside connectInternal:', error);
    }
  }

  /** A refused login token: close this connection for good; an invalid / expired one also logs the user out */
  private handleAuthError(err: any) {
    const text = socketErrorText(err).toLowerCase();
    const invalid = text.includes(TOKEN_INVALID_MESSAGE);
    if (!invalid && !text.includes(TOKEN_REQUIRED_MESSAGE)) return;
    if (this.isRejectedByServer) return;
    this.isRejectedByServer = true;
    console.warn('[LifecycleAwareSocket] Token refused by the server, not reconnecting:', text);
    this.disconnectRaw();
    // Logged in on another device, or the token expired: the same as a 401 from the API. Several connections can
    // report it at once; the logout runs only once.
    if (invalid && appOperation.customerToken) appOperation.reportUnauthorized();
  }

  private handleAppStateChange = (nextAppState: AppStateStatus) => {
    console.log('[LifecycleAwareSocket] AppState transitioned to:', nextAppState);

    if (nextAppState === 'background' || nextAppState === 'inactive') {
      console.log('[LifecycleAwareSocket] Cleaning raw socket connection for background safety...');
      this.disconnectRaw();
    } else if (nextAppState === 'active') {
      if (!this.isDisconnectedByUser && !this.isRejectedByServer && !isAppLocked() && appOperation.customerToken) {
        // Safe timeout delay to ensure OS has fully resumed the TCP socket stack
        setTimeout(() => {
          if (!this.isDisconnectedByUser && !this.rawSocket && isAppInForeground()) {
            console.log('[LifecycleAwareSocket] Resurrecting fresh socket connection on active state');
            this.connectInternal();
          }
        }, 300);
      }
    }
  };

  private disconnectRaw() {
    if (this.rawSocket) {
      try {
        this.rawSocket.removeAllListeners?.();
        this.rawSocket.disconnect?.();
      } catch (e) {
        console.warn('[LifecycleAwareSocket] Error disconnecting raw socket:', e);
      }
      this.rawSocket = null;
    }
  }

  // Socket.io standard methods wrapper
  public on(event: string, callback: (...args: any[]) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    if (this.rawSocket) {
      try {
        this.rawSocket.on(event, callback);
      } catch (e) {
        console.error(`[LifecycleAwareSocket] Error adding listener for ${event}:`, e);
      }
    }
  }

  public onAny(callback: (event: string, ...args: any[]) => void) {
    this.anyListeners.add(callback);
    try {
      this.rawSocket?.onAny(callback);
    } catch (e) {
      console.error('[LifecycleAwareSocket] Error adding onAny listener:', e);
    }
  }

  public offAny(callback: (event: string, ...args: any[]) => void) {
    this.anyListeners.delete(callback);
    try {
      this.rawSocket?.offAny(callback);
    } catch (e) {
      // ignore
    }
  }

  public off(event: string, callback?: (...args: any[]) => void) {
    if (!callback) {
      this.listeners.delete(event);
      if (this.rawSocket) {
        try {
          this.rawSocket.off(event);
        } catch (e) {
          // ignore
        }
      }
      return;
    }

    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(callback);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }

    if (this.rawSocket) {
      try {
        this.rawSocket.off(event, callback);
      } catch (e) {
        // ignore
      }
    }
  }

  public removeAllListeners(event?: string) {
    if (event) {
      this.listeners.delete(event);
      if (this.rawSocket) {
        try {
          this.rawSocket.removeAllListeners?.(event);
        } catch (e) {
          // ignore
        }
      }
    } else {
      this.listeners.clear();
      if (this.rawSocket) {
        try {
          this.rawSocket.removeAllListeners?.();
        } catch (e) {
          // ignore
        }
      }
    }
  }

  public emit(event: string, ...args: any[]) {
    if (this.rawSocket) {
      try {
        this.rawSocket.emit(event, ...args);
      } catch (e) {
        console.error(`[LifecycleAwareSocket] Error emitting event ${event}:`, e);
      }
    } else {
      console.warn(`[LifecycleAwareSocket] Cannot emit event "${event}" on a disconnected/backgrounded socket.`);
    }
  }

  public disconnect() {
    this.isDisconnectedByUser = true;
    
    // Clean up AppState listeners
    if (this.appStateSubscription) {
      try {
        this.appStateSubscription.remove();
      } catch (e) {
        // ignore
      }
      this.appStateSubscription = null;
    }

    this.disconnectRaw();
    this.listeners.clear();
  }

  // Getters to mimic socket.io properties perfectly
  /** True once the connection was closed for good; its owner must create a new one. */
  public get isClosed(): boolean {
    return this.isDisconnectedByUser;
  }

  public get connected(): boolean {
    return this.rawSocket ? this.rawSocket.connected : false;
  }

  public get id(): string | null {
    return this.rawSocket ? this.rawSocket.id : null;
  }
}

interface SharedSocket {
  socket: LifecycleAwareSocket;
  subscribers: number;
  closeForReal: () => void;
}

// One shared connection per URL. A screen asking for a different URL (e.g. Home adds coordinates)
// must not tear down the connection another part of the app (like the notification banner) relies on.
const sharedSockets = new Map<string, SharedSocket>();

export const createSocket = (url: any) => {
  if (!url || typeof url !== 'string') {
    console.error('[Socket] Invalid URL provided to createSocket:', url);
    throw new Error('Invalid socket URL');
  }

  const existing = sharedSockets.get(url);
  if (existing && !existing.socket.isClosed) {
    existing.subscribers++;
    return existing.socket;
  }

  try {
    const socket = new LifecycleAwareSocket(url);
    activeSockets.add(socket);
    const closeForReal = socket.disconnect.bind(socket);
    const shared: SharedSocket = { socket, subscribers: 1, closeForReal };
    sharedSockets.set(url, shared);

    // Each owner "disconnects" by releasing its reference; the connection closes with the last one.
    socket.disconnect = () => {
      shared.subscribers--;
      if (shared.subscribers <= 0) {
        closeForReal();
        activeSockets.delete(socket);
        if (sharedSockets.get(url) === shared) sharedSockets.delete(url);
      }
    };

    return socket;
  } catch (error) {
    console.error('[Socket] Error creating socket:', error);
    throw error;
  }
};

/** Force-closes every connection (logout / app backgrounded). Owners recreate theirs when needed. */
export const disconnectAllSockets = () => {
  try {
    sharedSockets.forEach((shared) => {
      try {
        shared.closeForReal();
      } catch (e) {
        // ignore
      }
    });
  } finally {
    sharedSockets.clear();
    activeSockets.clear();
  }
};
