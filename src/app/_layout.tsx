import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { AppProvider } from '../store/app';
import { Intro } from '../components/intro';

// شاشة البداية بتفضل ظاهرة لحد ما أنيميشن الصورة يبدأ
try {
  SplashScreen.preventAutoHideAsync().catch(() => {});
} catch {}

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar barStyle="light-content" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
      <Intro />
    </AppProvider>
  );
}
