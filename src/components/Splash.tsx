import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, gradient } from '../theme';

const signet = require('../../assets/brand/Signet-White.png'); // 530 x 568
const wortmarke = require('../../assets/brand/Wortmarke-White.png'); // 658 x 59

/**
 * Start-Animation: Signet springt auf, Wortmarke wischt ein,
 * dann fliegt die Kamera durch die Öffnung oben im Würfel in die App.
 */
export function Splash({ onZoomStart, onDone }: { onZoomStart: () => void; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const cubeW = width * 0.44;
  const cubeH = (cubeW * 568) / 530;
  const wordW = width * 0.62;
  const wordH = (wordW * 59) / 658;

  const glow = useSharedValue(0);
  const cube = useSharedValue(0); // 0..1 Auftritt
  const zoom = useSharedValue(1);
  const shine = useSharedValue(0);
  const word = useSharedValue(0);
  const wordOut = useSharedValue(1);
  const reveal = useSharedValue(0);
  const overlay = useSharedValue(1);

  useEffect(() => {
    const ease = Easing.bezier(0.2, 0.9, 0.25, 1);
    glow.value = withSequence(withTiming(1, { duration: 600, easing: Easing.out(Easing.quad) }), withDelay(800, withTiming(0, { duration: 200 })));
    cube.value = withSpring(1, { damping: 11, stiffness: 160, mass: 0.8 });
    shine.value = withDelay(430, withSequence(withTiming(1, { duration: 260 }), withTiming(0, { duration: 260 })));
    word.value = withDelay(300, withTiming(1, { duration: 420, easing: ease }));
    wordOut.value = withDelay(1150, withTiming(0, { duration: 160 }));
    zoom.value = withDelay(
      1150,
      withSequence(
        withTiming(1.15, { duration: 100, easing: Easing.out(Easing.quad) }),
        withTiming(38, { duration: 460, easing: Easing.bezier(0.7, 0, 0.84, 0) }, (fin) => {
          if (fin) runOnJS(onZoomStart)();
        }),
      ),
    );
    reveal.value = withDelay(1420, withTiming(1, { duration: 200, easing: Easing.in(Easing.quad) }));
    overlay.value = withDelay(1680, withTiming(0, { duration: 320 }, (fin) => {
      if (fin) runOnJS(onDone)();
    }));
  }, []);

  const glowSt = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.6 + 0.4 * glow.value }] }));
  const cubeSt = useAnimatedStyle(() => ({
    opacity: Math.min(1, cube.value * 1.6),
    transform: [{ scale: (0.55 + 0.45 * cube.value) * zoom.value }, { rotate: `${(1 - cube.value) * -8}deg` }],
  }));
  const shineSt = useAnimatedStyle(() => ({ opacity: shine.value * 0.85 }));
  const wordSt = useAnimatedStyle(() => ({ width: wordW * word.value, opacity: wordOut.value, transform: [{ translateY: (1 - word.value) * 8 }] }));
  const revealSt = useAnimatedStyle(() => ({ opacity: reveal.value }));
  const overlaySt = useAnimatedStyle(() => ({ opacity: overlay.value }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', zIndex: 100 }, overlaySt]}>
      <Animated.View style={[StyleSheet.absoluteFill, glowSt]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="v" cx="50%" cy="42%" r="45%">
              <Stop offset="0" stopColor={colors.violet} stopOpacity={0.6} />
              <Stop offset="1" stopColor={colors.violet} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="p" cx="50%" cy="58%" r="50%">
              <Stop offset="0" stopColor={colors.pink} stopOpacity={0.4} />
              <Stop offset="1" stopColor={colors.pink} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#v)" />
          <Rect width={width} height={height} fill="url(#p)" />
        </Svg>
      </Animated.View>

      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Animated.View style={[{ width: cubeW, height: cubeH, transformOrigin: '48.1% 24.1%' }, cubeSt]}>
          <Image source={signet} style={{ width: cubeW, height: cubeH }} />
          <Animated.Image source={signet} style={[StyleSheet.absoluteFill, { width: cubeW, height: cubeH, tintColor: '#C9A8FF' }, shineSt]} />
        </Animated.View>
        <View style={{ width: wordW, height: wordH, marginTop: 28 }}>
          <Animated.View style={[{ height: wordH, overflow: 'hidden' }, wordSt]}>
            <Image source={wortmarke} style={{ width: wordW, height: wordH }} />
          </Animated.View>
        </View>
      </View>

      <Animated.View style={[StyleSheet.absoluteFill, revealSt]}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
}
