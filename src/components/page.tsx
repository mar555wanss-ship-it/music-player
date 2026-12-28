import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tap } from './controls';
import { useApp } from '../store/app';

// هيدر صفحات الإعدادات (سهم رجوع + عنوان)
export function PageHeader({ title }: { title: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[p.header, { paddingTop: insets.top + 4 }]}>
      <Tap style={p.back} onPress={() => router.back()} accessibilityLabel="Back"><Ionicons name="chevron-back" size={26} color="#fff" /></Tap>
      <Text style={p.title} accessibilityRole="header">{title}</Text>
    </View>
  );
}
export const Label = ({ children }: { children: string }) => <Text style={p.label}>{children}</Text>;
export const Group = ({ children }: { children: ReactNode }) => {
  const { theme } = useApp();
  return <View style={[p.group, { backgroundColor: theme.panel }]}>{children}</View>;
};

// رسالة Undo (للصفحات اللي مفيهاش شريط الأغاني)
export function ToastBar() {
  const { toast, flushToast } = useApp();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View style={[p.toast, { bottom: insets.bottom + 16 }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={p.toastT}>{toast.message}</Text>
      {toast.undo && <Tap style={p.undo} onPress={toast.undo}><Text style={p.undoT}>Undo</Text></Tap>}
      <Tap style={p.back} onPress={flushToast} accessibilityLabel="Dismiss message"><Ionicons name="close" size={20} color="#d8d8de" /></Tap>
    </View>
  );
}

export const p = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 16, paddingBottom: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4, marginLeft: 2 },
  label: { color: '#a3a3ab', fontSize: 13, fontWeight: '600', paddingHorizontal: 30, paddingTop: 16, paddingBottom: 8 },
  group: { backgroundColor: '#0e0e10', borderRadius: 22, marginHorizontal: 12, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#26262b' },
  name: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sub: { color: '#a3a3ab', fontSize: 13, marginTop: 2 },
  val: { color: '#a3a3ab', fontSize: 15 },
  pad: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ticks: { flexDirection: 'row', justifyContent: 'space-between' },
  tick: { color: '#a3a3ab', fontSize: 12 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#fff' },
  hex: { flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#3a3a40', justifyContent: 'center', paddingHorizontal: 14 },
  toast: { position: 'absolute', left: 12, right: 12, minHeight: 56, flexDirection: 'row', alignItems: 'center', backgroundColor: '#2a2a2e', borderRadius: 18, paddingLeft: 16, paddingRight: 2 },
  toastT: { flex: 1, color: '#fff', fontSize: 14, lineHeight: 19 },
  undo: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  undoT: { color: '#ff8a94', fontSize: 15, fontWeight: '700' },
  tile: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileT: { color: '#fff', fontSize: 19, fontWeight: '800' },
  ghost: { height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: '#3a3a40', alignItems: 'center', justifyContent: 'center' },
});
