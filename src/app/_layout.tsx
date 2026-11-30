import { Stack } from "expo-router";
import { StatusBar } from "react-native";

export default function RootLayout() {
  return (
    <>
      <StatusBar barStyle="light-content" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: "#000" } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="explore"
          options={{
            title: "Explore",
            headerStyle: { backgroundColor: "#000" },
            headerTintColor: "#fff",
            headerShadowVisible: false,
            headerBackTitle: "Back",
          }}
        />
      </Stack>
    </>
  );
}
