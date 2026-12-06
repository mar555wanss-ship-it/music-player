import { Image, StyleSheet, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Bg, useApp } from './app';

// طبقات الصورة: الصورة + بلر + سطوع + (اختياري) لون التطبيق
export function BgLayers({ bg, accent, scrim = 0 }: { bg: Bg; accent: string; scrim?: number }) {
  const uri = new File(Paths.document, bg.file).uri;
  return (
    <>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={bg.blur * 0.4} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: Math.min(0.95, (1 - bg.bright / 100) * 0.9 + scrim) }]} />
      {bg.match && <View style={[StyleSheet.absoluteFill, { backgroundColor: accent, opacity: 0.3 }]} />}
    </>
  );
}

export function Backdrop() {
  const { bg, accent } = useApp();
  if (!bg) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <BgLayers bg={bg} accent={accent} />
    </View>
  );
}
