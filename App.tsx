import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, BackHandler, View } from 'react-native';
import Animated, { Easing, SlideInRight, SlideOutRight, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ensureNotificationPermission } from './src/background';
import { ClockiSync } from './src/components/ClockiSync';
import { Splash } from './src/components/Splash';
import { ChecklistScreen } from './src/screens/ChecklistScreen';
import { ClockiScreen } from './src/screens/ClockiScreen';
import { HomeScreen, Route } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ShiftsScreen } from './src/screens/ShiftsScreen';
import { ListId, StoreProvider, useStore } from './src/store';
import { colors } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useStore();
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [syncNonce, setSyncNonce] = useState(1);
  const back = () => {
    // nach einem Besuch in Clocki (z.B. Login) gleich neu abgleichen
    if (route.name === 'clocki') setSyncNonce((n) => n + 1);
    setRoute({ name: 'home' });
  };
  const [splash, setSplash] = useState(true);

  // beim Zurückkehren in die App höchstens alle 30 Minuten neu abgleichen
  useEffect(() => {
    let last = Date.now();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && Date.now() - last > 30 * 60_000) {
        last = Date.now();
        setSyncNonce((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, []);
  const appScale = useSharedValue(1.12);
  const appStyle = useAnimatedStyle(() => ({ transform: [{ scale: appScale.value }] }));

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  useEffect(() => {
    ensureNotificationPermission();
    const open = (r: Notifications.NotificationResponse | null) => {
      const list = r?.notification.request.content.data?.list as ListId | undefined;
      if (list === 'open' || list === 'close') setRoute({ name: 'list', id: list });
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route.name === 'home') return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [route]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.View style={[{ flex: 1 }, appStyle]}>
        <HomeScreen go={setRoute} />
      </Animated.View>
      {route.name !== 'home' && (
        <Animated.View
          key={route.name + ('id' in route ? route.id : '')}
          entering={SlideInRight.duration(240)}
          exiting={SlideOutRight.duration(220)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          {route.name === 'list' && <ChecklistScreen listId={route.id} onBack={back} />}
          {route.name === 'shifts' && <ShiftsScreen onBack={back} />}
          {route.name === 'settings' && <SettingsScreen onBack={back} />}
          {route.name === 'clocki' && <ClockiScreen onBack={back} />}
        </Animated.View>
      )}
      {!splash && <ClockiSync nonce={syncNonce} />}
      {splash && (
        <Splash
          onZoomStart={() => {
            appScale.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) });
          }}
          onDone={() => setSplash(false)}
        />
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
