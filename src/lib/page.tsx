import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tap } from "./ui";

// هيدر صفحات الإعدادات (سهم رجوع + عنوان)
export function PageHeader({ title }: { title: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[p.header, { paddingTop: insets.top + 4 }]}>
      <Tap
        style={p.back}
        onPress={() => router.back()}
        accessibilityLabel="Back"
      >
        <Ionicons name="chevron-back" size={26} color="#fff" />
      </Tap>
      <Text style={p.title} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}
export const Label = ({ children }: { children: string }) => (
  <Text style={p.label}>{children}</Text>
);
export const Group = ({ children }: { children: ReactNode }) => (
  <View style={p.group}>{children}</View>
);

export const p = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 6,
    paddingRight: 16,
    paddingBottom: 4,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: "#fff",
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginLeft: 2,
  },
  label: {
    color: "#a3a3ab",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 30,
    paddingTop: 16,
    paddingBottom: 8,
  },
  group: {
    backgroundColor: "#0e0e10",
    borderRadius: 22,
    marginHorizontal: 12,
    overflow: "hidden",
  },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#26262b",
  },
  name: { color: "#fff", fontSize: 16, fontWeight: "600" },
  sub: { color: "#a3a3ab", fontSize: 13, marginTop: 2 },
  val: { color: "#a3a3ab", fontSize: 15 },
  pad: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  split: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ticks: { flexDirection: "row", justifyContent: "space-between" },
  tick: { color: "#a3a3ab", fontSize: 12 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#fff",
  },
  hex: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3a3a40",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  ghost: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#3a3a40",
    alignItems: "center",
    justifyContent: "center",
  },
});
