import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useApp } from "../lib/app";
import { Group, Label, PageHeader, p } from "../lib/page";
import { hex2hsv, hsv2hex } from "../lib/theme";
import { ColorWheel, Slider, Tap } from "../lib/ui";

export default function Settings() {
  const app = useApp();
  const router = useRouter();
  const T = app.theme;
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState(() => hex2hsv(app.accent));
  const storage = useMemo(() => app.storageBytes(), [app.songs]);

  const setColor = (h: number, s: number, v: number) => {
    setHsv({ h, s, v });
    app.setAccent(hsv2hex(h, s, v));
  };
  const reset = () => {
    setHsv(hex2hsv("#ff2d3d"));
    app.setAccent("#ff2d3d");
  };
  const cfg: any = Constants.expoConfig ?? {};
  const info = (label: string, value: string) => (
    <View key={label} style={p.row}>
      <Text style={[p.name, { flex: 1 }]}>{label}</Text>
      <Text style={p.val}>{value}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <PageHeader title="Settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Label>Playback</Label>
        <Group>
          <View style={p.pad}>
            <View style={p.split}>
              <Text style={p.name}>Playback speed</Text>
              <Text style={p.val}>
                {app.speed.toFixed(2).replace(/0$/, "")}x
              </Text>
            </View>
            <Slider
              value={app.speed}
              min={0.5}
              max={2}
              color={T.accent}
              label="Playback speed"
              format={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => app.chooseSpeed(Math.round(v * 20) / 20)}
            />
            <View style={p.ticks}>
              {["0.5x", "1x", "1.5x", "2x"].map((t) => (
                <Text key={t} style={p.tick}>
                  {t}
                </Text>
              ))}
            </View>
          </View>
        </Group>

        <Label>Sound</Label>
        <Group>
          <View style={p.pad}>
            <View style={p.split}>
              <Text style={p.name}>Volume</Text>
              <Text style={p.val}>{Math.round(app.volume * 100)}%</Text>
            </View>
            <Slider
              value={app.volume}
              min={0}
              max={1}
              color={T.accent}
              label="Volume"
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => app.chooseVolume(Math.round(v * 100) / 100)}
            />
          </View>
        </Group>

        <Label>Appearance</Label>
        <Group>
          <Tap
            style={[p.row, { borderTopWidth: 0 }]}
            onPress={() => setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel="Choose app color"
          >
            <Text style={[p.name, { flex: 1 }]}>Choose app color</Text>
            <View style={[p.dot, { backgroundColor: app.accent }]} />
            <Ionicons
              name={open ? "chevron-down" : "chevron-forward"}
              size={20}
              color="#a3a3ab"
            />
          </Tap>
          {open && (
            <View style={{ paddingBottom: 14 }}>
              <ColorWheel
                hue={hsv.h}
                sat={hsv.s}
                onChange={(h, s) => setColor(h, s, hsv.v)}
              />
              <View style={p.pad}>
                <View style={p.split}>
                  <Text style={p.name}>Brightness</Text>
                  <Text style={p.val}>{Math.round(hsv.v * 100)}%</Text>
                </View>
                <Slider
                  value={hsv.v}
                  min={0.35}
                  max={1}
                  color={T.accent}
                  label="Brightness"
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => setColor(hsv.h, hsv.s, v)}
                />
              </View>
              <View style={[p.split, { paddingHorizontal: 18, gap: 10 }]}>
                <View style={p.hex}>
                  <Text style={p.name}>{app.accent.toUpperCase()}</Text>
                </View>
                <Tap style={p.ghost} onPress={reset}>
                  <Text style={[p.name, { fontSize: 14 }]}>Reset to red</Text>
                </Tap>
              </View>
              <Text style={[p.sub, { paddingHorizontal: 18, paddingTop: 10 }]}>
                Buttons adjust automatically so their text stays easy to read.
              </Text>
            </View>
          )}
        </Group>

        <Label>More</Label>
        <Group>
          <Tap
            style={[p.row, { borderTopWidth: 0 }]}
            onPress={() => router.push("/settings-advanced" as any)}
            accessibilityRole="button"
          >
            <Text style={[p.name, { flex: 1 }]}>Advanced settings</Text>
            <Ionicons name="chevron-forward" size={20} color="#a3a3ab" />
          </Tap>
        </Group>

        <Label>About</Label>
        <Group>
          {[
            info("App name", cfg.name ?? "Music"),
            info("Version", cfg.version ?? "1.0.0"),
            info(
              "Songs in library",
              `${app.songs.length} ${app.songs.length === 1 ? "song" : "songs"}`,
            ),
            info(
              "Storage used",
              storage > 1048576
                ? `${(storage / 1048576).toFixed(0)} MB`
                : `${(storage / 1024).toFixed(0)} KB`,
            ),
          ].map((x, i) =>
            i === 0 ? (
              <View key={i} style={{ borderTopWidth: 0 }}>
                {x}
              </View>
            ) : (
              x
            ),
          )}
        </Group>
      </ScrollView>
    </View>
  );
}
