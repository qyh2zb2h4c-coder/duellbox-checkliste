import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useStore } from '../store';
import { colors, radius, space } from '../theme';

/** Comic-Figur unten rechts. Bilder kommen aus den Einstellungen (nur lokal gespeichert). */
export function Mascot() {
  const { state } = useStore();
  const { mascotIdle, mascotTalk, mascotText } = state.settings;
  const insets = useSafeAreaInsets();
  const [talking, setTalking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bob = useSharedValue(0);
  const jolt = useSharedValue(1);
  const tilt = useSharedValue(0);

  useEffect(() => {
    bob.value = withRepeat(withSequence(withTiming(-4, { duration: 1400, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })), -1);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { scale: jolt.value }, { rotate: `${tilt.value}deg` }],
  }));

  if (!mascotIdle) return null;

  const talk = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    jolt.value = withSequence(withTiming(1.12, { duration: 110 }), withSpring(1, { damping: 6, stiffness: 260 }));
    tilt.value = withSequence(withTiming(-6, { duration: 90 }), withTiming(5, { duration: 110 }), withSpring(0, { damping: 5 }));
    setTalking(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setTalking(false), 3500);
  };

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'flex-end' }]}>
      {talking && (
        <Animated.View
          entering={ZoomIn.springify().damping(11).stiffness(220)}
          exiting={FadeOut.duration(200)}
          style={[styles.bubble, { bottom: insets.bottom + 150 }]}
        >
          <Text style={styles.bubbleText}>{mascotText}</Text>
          <View style={styles.tail} />
        </Animated.View>
      )}
      <Pressable onPress={talk} hitSlop={8} style={{ marginRight: space(2), marginBottom: insets.bottom }}>
        <Animated.View style={[{ width: 140, height: 140 }, body]}>
          {/* violetter Schein hinter der Figur, damit das schwarze Hemd auf Schwarz sichtbar bleibt */}
          <Svg width={140} height={140} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="mg" cx="50%" cy="55%" r="50%">
                <Stop offset="0" stopColor={colors.violet} stopOpacity={0.55} />
                <Stop offset="0.6" stopColor={colors.pink} stopOpacity={0.18} />
                <Stop offset="1" stopColor={colors.pink} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={70} cy={78} r={70} fill="url(#mg)" />
          </Svg>
          <Image source={{ uri: talking && mascotTalk ? mascotTalk : mascotIdle }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    right: space(10),
    maxWidth: 240,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.l,
    paddingVertical: space(3),
    paddingHorizontal: space(4),
    borderWidth: 3,
    borderColor: colors.violet,
    shadowColor: colors.pink,
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  bubbleText: { color: '#000', fontSize: 16, fontWeight: '900', lineHeight: 21 },
  tail: {
    position: 'absolute',
    right: 28,
    bottom: -13,
    width: 22,
    height: 22,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 3,
    borderBottomWidth: 3,
    borderColor: colors.violet,
    transform: [{ rotate: '45deg' }],
  },
});
