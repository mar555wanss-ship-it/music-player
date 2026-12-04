import { Stack } from 'expo-router';
import { StatusBar, View } from 'react-native';
import { AppProvider } from '../lib/app';
import { Backdrop } from '../lib/backdrop';

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Backdrop />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
      </View>
    </AppProvider>
  );
}
