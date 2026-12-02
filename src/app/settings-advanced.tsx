import { ScrollView, Text, View } from "react-native";
import { useApp } from "../lib/app";
import { Group, Label, PageHeader, p } from "../lib/page";
import { Toggle } from "../lib/ui";

export default function Advanced() {
  const app = useApp();
  const T = app.theme;
  const toggle = (
    label: string,
    desc: string,
    value: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <View style={[p.row, { borderTopWidth: 0 }]}>
      <View style={{ flex: 1 }}>
        <Text style={p.name}>{label}</Text>
        <Text style={p.sub}>{desc}</Text>
      </View>
      <Toggle value={value} onChange={onChange} label={label} color={T.fill} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <PageHeader title="Advanced settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Label>Feedback</Label>
        <Group>
          {toggle(
            "Vibration",
            "Vibrate when you tap buttons",
            app.haptics,
            app.setHaptics,
          )}
        </Group>
        <Label>Lists</Label>
        <Group>
          {toggle(
            "Show song duration",
            "Show the length of each song in lists",
            app.showDur,
            app.setShowDur,
          )}
        </Group>
      </ScrollView>
    </View>
  );
}
