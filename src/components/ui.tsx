import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, font, gradient, radius, space } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Knopf/Karte, der beim Drücken leicht einfedert. */
export function PressableScale({
  style,
  children,
  haptic = true,
  onPress,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; children?: React.ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={() => (s.value = withSpring(0.96, { damping: 15, stiffness: 400 }))}
      onPressOut={() => (s.value = withSpring(1, { damping: 12, stiffness: 300 }))}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  style?: StyleProp<ViewStyle>;
}) {
  const fg = variant === 'danger' ? colors.danger : colors.text;
  const inner = { paddingVertical: space(4), paddingHorizontal: space(4), borderRadius: radius.m, alignItems: 'center' as const };
  const label = <Text style={[font.small, { color: fg, fontWeight: '900', letterSpacing: 1.2, textTransform: 'uppercase' }]}>{title}</Text>;
  return (
    <PressableScale onPress={onPress} style={style}>
      {variant === 'primary' ? (
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={inner}>
          {label}
        </LinearGradient>
      ) : (
        <View style={[inner, { backgroundColor: variant === 'ghost' ? colors.surfaceHi : 'transparent' }, variant === 'danger' && { borderWidth: 1.5, borderColor: colors.danger }]}>
          {label}
        </View>
      )}
    </PressableScale>
  );
}

/** Runder Haken, der sich beim Abhaken füllt und den Haken „zeichnet“. */
export function CheckCircle({ checked, color, size = 30 }: { checked: boolean; color: string; size?: number }) {
  const p = useSharedValue(checked ? 1 : 0);
  const pop = useSharedValue(1);
  useEffect(() => {
    p.value = withTiming(checked ? 1 : 0, { duration: checked ? 380 : 220, easing: Easing.out(Easing.cubic) });
    if (checked) pop.value = withSequence(withTiming(1.25, { duration: 120 }), withSpring(1, { damping: 8, stiffness: 260 }));
  }, [checked]);

  const fill = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(p.value, [0, 1], [0.2, 1]) }],
    opacity: p.value,
  }));
  const wrap = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const LEN = 24;
  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: LEN * (1 - interpolate(p.value, [0.35, 1], [0, 1], 'clamp')),
  }));

  return (
    <Animated.View style={[{ width: size, height: size }, wrap]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 2.5, borderColor: checked ? color : colors.border }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color }, fill]} />
      <Svg width={size} height={size} viewBox="0 0 30 30" style={StyleSheet.absoluteFill}>
        <AnimatedPath
          d="M8.5 15.5 L13 20 L22 10.5"
          stroke={colors.accentText}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={LEN}
          animatedProps={pathProps}
        />
      </Svg>
    </Animated.View>
  );
}

/** Fortschrittsring mit weich animiertem Füllstand. */
export function ProgressRing({
  progress,
  size = 64,
  stroke = 7,
  color,
  children,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  color: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withSpring(progress, { damping: 18, stiffness: 90 });
  }, [progress]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, v.value))) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          animatedProps={props}
        />
      </Svg>
      {children}
    </View>
  );
}

/** Konfetti-Explosion, wenn eine Liste komplett ist. */
const CONFETTI_COLORS = [colors.violet, colors.pink, '#FFFFFF', colors.success, '#B48CFF'];
export function Confetti({ trigger }: { trigger: number }) {
  if (!trigger) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 36 }).map((_, i) => (
        <ConfettiPiece key={`${trigger}-${i}`} i={i} />
      ))}
    </View>
  );
}

function ConfettiPiece({ i }: { i: number }) {
  const t = useSharedValue(0);
  const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.4;
  const dist = 140 + Math.random() * 160;
  const spin = (Math.random() - 0.5) * 900;
  const w = 6 + Math.random() * 6;
  const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
  useEffect(() => {
    t.value = withDelay(Math.random() * 80, withTiming(1, { duration: 1400 + Math.random() * 500, easing: Easing.out(Easing.quad) }));
  }, []);
  const st = useAnimatedStyle(() => {
    const x = Math.cos(angle) * dist * t.value;
    const y = Math.sin(angle) * dist * t.value + 260 * t.value * t.value - 80 * t.value;
    return {
      opacity: interpolate(t.value, [0, 0.75, 1], [1, 1, 0]),
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${spin * t.value}deg` }, { scale: interpolate(t.value, [0, 0.1, 1], [0.3, 1, 0.8]) }],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: '50%', top: '38%', width: w, height: w * 1.8, borderRadius: 2, backgroundColor: color },
        st,
      ]}
    />
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <Text style={[font.label, { color: colors.textDim, marginBottom: space(2), marginTop: space(6) }]}>{children}</Text>;
}
