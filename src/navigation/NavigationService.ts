import { CommonActions, StackActions } from '@react-navigation/native';
import { DrawerActions } from '@react-navigation/native';

let navigator: any;
let isNavReady = false;

// While the account is blocked or has photos to fix, only the lock screens may be shown. The guard is asked about
// every navigation (routeName null = going back) and returns false to drop it.
let navigationGuard: ((routeName: string | null) => boolean) | null = null;
function setNavigationGuard(guard: ((routeName: string | null) => boolean) | null) {
  navigationGuard = guard;
}
function isAllowed(routeName: string | null | undefined) {
  if (!navigationGuard) return true;
  const allowed = navigationGuard(routeName ?? null);
  if (!allowed) console.log('[NavigationService] Navigation blocked while the app is locked:', routeName);
  return allowed;
}

// Queue navigation actions fired before NavigationContainer is ready (cold start race).
// This prevents "Cannot read property 'dispatch' of undefined" crashes on first open.
const pendingActions: any[] = [];
const MAX_PENDING_ACTIONS = 0;

function enqueueAction(action: any) {
  pendingActions.push(action);
  // Keep the queue bounded (oldest dropped)
  if (pendingActions.length > MAX_PENDING_ACTIONS) {
    pendingActions.splice(0, pendingActions.length - MAX_PENDING_ACTIONS);
  }
}

function flushPending() {
  if (!isNavReady || !navigator?.dispatch) {
    console.log('[NavigationService] Cannot flush pending actions - navigation not ready');
    return;
  }
  while (pendingActions.length) {
    const action = pendingActions.shift();
    try {
      navigator.dispatch(action);
    } catch (error) {
      // If something still fails, drop the action (do not crash the app)
      console.warn('[NavigationService] Failed to dispatch queued action:', error);
    }
  }
}

function setTopLevelNavigator(navigatorRef: any) {
  console.log('[NavigationService] Setting navigator ref', { hasRef: !!navigatorRef });
  navigator = navigatorRef;
  // If navigator was null/undefined and now we have a ref, try to flush
  if (navigatorRef) {
    flushPending();
  }
}

function setIsReady(ready: boolean) {
  console.log('[NavigationService] Setting navigation ready state:', ready);
  isNavReady = ready;
  if (ready) {
    flushPending();
  }
}

function safeDispatch(action: any) {
  // Enhanced safety checks for app resume scenarios
  if (!navigator) {
    console.warn('[NavigationService] Navigator ref is null, enqueueing action');
    enqueueAction(action);
    return;
  }

  if (!isNavReady) {
    console.warn('[NavigationService] Navigation not ready yet, enqueueing action');
    enqueueAction(action);
    return;
  }

  if (typeof navigator.dispatch !== 'function') {
    console.warn('[NavigationService] Navigator dispatch is not a function, enqueueing action');
    enqueueAction(action);
    return;
  }

  try {
    navigator.dispatch(action);
    return;
  } catch (error) {
    console.error('[NavigationService] Dispatch failed, enqueueing action:', error);
    // fall through to enqueue
    enqueueAction(action);
  }
}

function navigate(routeName: string, params?: object) {
  if (!isAllowed(routeName)) return;
  safeDispatch(
    CommonActions.navigate({
      name: routeName,
      params: params,
    }),
  );
}
function pop(n = 1) {
  if (!isAllowed(null)) return;
  safeDispatch(StackActions.pop(n));
}
/** Goes back to an existing screen in the stack, dropping everything above it (keeps that screen's state). */
function popTo(routeName: string) {
  if (!isAllowed(routeName)) return;
  safeDispatch(StackActions.popTo(routeName));
}
function push(routeName: string) {
  if (!isAllowed(routeName)) return;
  safeDispatch(StackActions.push(routeName));
}
function reset(route: string) {
  if (!isAllowed(route)) return;
  safeDispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: route }],
    }),
  );
}

function resetStack(routes: Array<{ name: string; params?: object }>, index = routes.length - 1) {
  if (!routes.every((route) => isAllowed(route.name))) return;
  safeDispatch(
    CommonActions.reset({
      index,
      routes,
    }),
  );
}

function goBack() {
  if (!isAllowed(null)) return;
  safeDispatch(CommonActions.goBack());
  // navigator._navigation.goBack();
}
function openDrawer() {
  safeDispatch(DrawerActions.openDrawer());
}
function closeDrawer() {
  safeDispatch(DrawerActions.closeDrawer());
}

function replace(routeName: string, params?: object) {
  if (!isAllowed(routeName)) return;
  safeDispatch(StackActions.replace(routeName, params));
}
// add other navigation functions that you need and export them

function isNavigationReady(): boolean {
  const ready = isNavReady && navigator?.dispatch !== undefined;
  if (!ready) {
    console.log('[NavigationService] Navigation not ready:', {
      isNavReady,
      hasNavigator: !!navigator,
      hasDispatch: !!navigator?.dispatch,
    });
  }
  return ready;
}

function getCurrentRouteName(): string | undefined {
  try {
    return navigator?.getCurrentRoute?.()?.name;
  } catch {
    return undefined;
  }
}

export default {
  goBack,
  navigate,
  setTopLevelNavigator,
  setIsReady,
  openDrawer,
  closeDrawer,
  pop,
  popTo,
  reset,
  resetStack,
  push,
  replace,
  isNavigationReady,
  getCurrentRouteName,
  setNavigationGuard,
};
