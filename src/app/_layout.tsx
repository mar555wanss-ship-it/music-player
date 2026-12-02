import { Stack } from "expo-router";
import { StatusBar } from "react-native";
import { AppProvider } from "../lib/app";

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar barStyle="light-content" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#000" },
        }}
      />
    </AppProvider>
  );
}
