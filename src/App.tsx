import React from "react";
import { StatusBar } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { Provider } from "react-redux";
import codePush from "@revopush/react-native-code-push";
import Navigator from "./navigation/Navigator";
import store from "./store/store";
import { appOperation } from "./appOperation";
import { handleUnauthorized } from "./actions/sessionActions";
import { ForceUpdateService } from "./services/ForceUpdateService";
import { recoverPurchasesOnStartup } from "./services/purchaseRecoveryService";
import { useAppStartup } from "./hooks/useAppStartup";
import { useOnAppForeground } from "./hooks/useOnAppForeground";
import { usePushNotifications } from "./hooks/usePushNotifications";
import { installModerationController, refreshModerationStatus } from "./moderation/moderationController";
import { loadAppConfig } from "./appConfig/appConfig";

// Blocked account / photo warning: locks the app before the first API call can report it
installModerationController();
// Admin rules (minimum photos, ...): no token needed, so it can load before sign-in
loadAppConfig();
// Any 401 means the token stopped working: log out on the phone (once, however many requests failed)
appOperation.setUnauthorizedHandler(() => store.dispatch(handleUnauthorized() as any));

const onAppForeground = () => {
  ForceUpdateService.checkAndEnforceUpdate();
  recoverPurchasesOnStartup().catch(() => {});
  // The admin may have blocked / unblocked the account or flagged photos while the app was in the background
  refreshModerationStatus();
};

const App = () => {
  useAppStartup();
  useOnAppForeground(onAppForeground);
  usePushNotifications();

  return (
    // Gesture root for the whole app (swipe actions on the Chats list)
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <KeyboardProvider statusBarTranslucent={true} navigationBarTranslucent={true}>
        <Provider store={store}>
          <StatusBar hidden={false} translucent barStyle="light-content" />
          <Navigator />
        </Provider>
      </KeyboardProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default codePush(App);
// export default App;
