import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useApp } from '../store/app';

const NOTE = require('../../assets/brand/note.png');
const SIZE = 240; // نفس حجم صورة شاشة البداية الأصلية، عشان الانتقال يبقى سلس

// أنيميشن فتح التطبيق: الصورة بتطلع بنبضة وميلة خفيفة، وبعدين بتكبر وتختفي وتكشف التطبيق
export function Intro() {
  const { loaded } = useApp();
  const [gone, setGone] = useState(false);
  const started = useRef(false);
  const scale = useRef(new Animated.Value(1)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  const run = async () => {
    if (started.current) return;
    started.current = true;
    try { await SplashScreen.hideAsync(); } catch {}
    let reduce = false;
    try { reduce = await AccessibilityInfo.isReduceMotionEnabled(); } catch {}
    if (reduce) {
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setGone(true));
      return;
    }
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scale, { toValue: 1.12, friction: 4, tension: 70, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(tilt, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(tilt, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      ]),
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(scale, { toValue: 2.6, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    ]).start(() => setGone(true));
  };

  useEffect(() => { if (loaded) run(); }, [loaded]);
  useEffect(() => {
    const t = setTimeout(run, 2500); // لو التحميل اتأخر، ما نستناش أكتر من كده
    return () => clearTimeout(t);
  }, []);

  if (gone) return null;
  const rotate = tilt.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-7deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', zIndex: 100, opacity: fade }]}>
      <Animated.Image source={NOTE} style={{ width: SIZE, height: SIZE, transform: [{ scale }, { rotate }] }} />
    </Animated.View>
  );
}
