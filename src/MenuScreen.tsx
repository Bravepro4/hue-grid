import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLOR_MATCH, MIN_EXISTING, todayKey, type Mode } from './engine';
import { play } from './feedback';
import type { Stats } from './storage';
import { THEMES, type Theme } from './themes';

interface Props {
  theme: Theme;
  stats: Stats;
  onPlay: (m: Mode) => void;
  onThemes: () => void;
  onToggle: (key: 'sound' | 'haptics', v: boolean) => void;
}

export default function MenuScreen({ theme, stats, onPlay, onThemes, onToggle }: Props) {
  const insets = useSafeAreaInsets();
  const [help, setHelp] = useState(false);
  const daily = stats.daily[todayKey()];
  const unlockedCount = THEMES.filter((t) => t.unlock.test(stats)).length;
  const title = 'HUE GRID';

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={[styles.root, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.logoRow}>
        {[...title].map((ch, i) =>
          ch === ' ' ? (
            <View key={i} style={{ width: 10 }} />
          ) : (
            <View key={i} style={[styles.logoTile, { backgroundColor: theme.tiles[i % theme.tiles.length] }]}>
              <Text style={styles.logoTxt}>{ch}</Text>
            </View>
          ),
        )}
      </View>
      <Text style={[styles.tagline, { color: theme.subtext }]}>Place. Match. Clear. Combo.</Text>

      <ModeButton
        theme={theme}
        color={theme.tiles[3]}
        title="Endless"
        desc="Play until the board fills up"
        stat={`Best ${stats.best.endless.toLocaleString()}`}
        onPress={() => onPlay('endless')}
      />
      <ModeButton
        theme={theme}
        color={theme.tiles[0]}
        title="60s Challenge"
        desc="Score as much as you can in a minute"
        stat={`Best ${stats.best.timed.toLocaleString()}`}
        onPress={() => onPlay('timed')}
      />
      <ModeButton
        theme={theme}
        color={theme.tiles[2]}
        title="Daily Puzzle"
        desc="Same board & pieces for everyone today"
        stat={daily !== undefined ? `Today ${daily.toLocaleString()}` : 'NEW'}
        onPress={() => onPlay('daily')}
      />

      <View style={styles.row}>
        <SmallButton theme={theme} label={`🎨 Themes ${unlockedCount}/${THEMES.length}`} onPress={onThemes} />
        <SmallButton theme={theme} label="❓ How to play" onPress={() => setHelp(true)} />
      </View>

      <View style={[styles.settings, { backgroundColor: theme.card }]}>
        <Setting theme={theme} label="Sound" value={stats.sound} onChange={(v) => onToggle('sound', v)} />
        <Setting theme={theme} label="Vibration" value={stats.haptics} onChange={(v) => onToggle('haptics', v)} />
      </View>

      <Text style={[styles.footer, { color: theme.subtext }]}>
        Games played {stats.gamesPlayed} · Best combo ×{stats.bestCombo}
      </Text>
      <Text style={[styles.footer, { color: theme.subtext, opacity: 0.6 }]}>Global leaderboard coming soon</Text>

      <Modal visible={help} transparent animationType="fade" onRequestClose={() => setHelp(false)}>
        <View style={styles.overlay}>
          <View style={[styles.helpCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.helpTitle, { color: theme.text }]}>How to play</Text>
            {[
              '👆 Drag the colored shapes from the tray onto the grid.',
              `➖ Fill a whole row or column to clear it. All one color? Big MONO bonus!`,
              `🟩 Join ${COLOR_MATCH}+ tiles of one color (including ${MIN_EXISTING}+ already on the board) to clear them.`,
              '🔥 Keep clearing to build your COMBO — it multiplies every clear. Miss 3 placements in a row and it resets.',
              '📈 The higher you go, the more colors and the bigger the shapes.',
              '⛔ When none of your shapes fit, the game is over.',
            ].map((t) => (
              <Text key={t} style={[styles.helpLine, { color: theme.text }]}>
                {t}
              </Text>
            ))}
            <Pressable style={[styles.helpBtn, { backgroundColor: theme.accent }]} onPress={() => setHelp(false)}>
              <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 16 }}>Got it!</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ModeButton(p: { theme: Theme; color: string; title: string; desc: string; stat: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        play('tap');
        p.onPress();
      }}
      style={({ pressed }) => [
        styles.mode,
        { backgroundColor: p.theme.card, borderLeftColor: p.color, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.modeTitle, { color: p.theme.text }]}>{p.title}</Text>
        <Text style={[styles.modeDesc, { color: p.theme.subtext }]}>{p.desc}</Text>
      </View>
      <View style={[styles.badge, { backgroundColor: p.color }]}>
        <Text style={styles.badgeTxt}>{p.stat}</Text>
      </View>
    </Pressable>
  );
}

function SmallButton({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        play('tap');
        onPress();
      }}
      style={({ pressed }) => [styles.small, { backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

function Setting({ theme, label, value, onChange }: { theme: Theme; label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.setting}>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.accent, false: theme.cellEmpty }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', paddingHorizontal: 20, gap: 14, minHeight: '100%' },
  logoRow: { flexDirection: 'row', gap: 4, marginBottom: 2 },
  logoTile: {
    width: 36,
    height: 42,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(0,0,0,0.25)',
  },
  logoTxt: { color: '#fff', fontSize: 24, fontWeight: '900' },
  tagline: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  mode: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 18,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 8,
  },
  modeTitle: { fontSize: 22, fontWeight: '900' },
  modeDesc: { fontSize: 13, marginTop: 2 },
  badge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 10 },
  badgeTxt: { color: '#1a1a1a', fontWeight: '900', fontSize: 12 },
  row: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 440 },
  small: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  settings: { width: '100%', maxWidth: 440, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  setting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  footer: { fontSize: 12, fontWeight: '600' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  helpCard: { borderRadius: 22, padding: 22, maxWidth: 400, gap: 10 },
  helpTitle: { fontSize: 24, fontWeight: '900', marginBottom: 4 },
  helpLine: { fontSize: 15, lineHeight: 21 },
  helpBtn: { marginTop: 8, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
});
