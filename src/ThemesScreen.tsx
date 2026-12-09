import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz, play } from './feedback';
import type { Stats } from './storage';
import { THEMES, type Theme } from './themes';

interface Props {
  theme: Theme;
  stats: Stats;
  onSelect: (id: string) => void;
  onBack: () => void;
}

export default function ThemesScreen({ theme, stats, onSelect, onBack }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 8 }}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} style={[styles.back, { backgroundColor: theme.card }]}>
          <Text style={{ color: theme.text, fontSize: 30, fontWeight: '700', marginTop: -4 }}>‹</Text>
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Color Themes</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}>
        {THEMES.map((t) => {
          const unlocked = t.unlock.test(stats);
          const active = t.id === stats.theme;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                if (!unlocked) {
                  play('invalid');
                  buzz('error');
                  return;
                }
                play('tap');
                buzz('light');
                onSelect(t.id);
              }}
              style={[
                styles.card,
                { backgroundColor: t.bg, borderColor: active ? theme.accent : 'transparent', opacity: unlocked ? 1 : 0.55 },
              ]}
            >
              <View style={[styles.preview, { backgroundColor: t.board }]}>
                {t.tiles.map((c) => (
                  <View key={c} style={[styles.swatch, { backgroundColor: c }]} />
                ))}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: t.text }]}>{t.name}</Text>
                <Text style={{ color: t.subtext, fontSize: 13, fontWeight: '600' }}>
                  {active ? '✓ Selected' : unlocked ? 'Tap to use' : `🔒 ${t.unlock.label}`}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 8 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '900' },
  list: { padding: 16, gap: 12, alignItems: 'center' },
  card: { width: '100%', maxWidth: 440, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, borderWidth: 3 },
  preview: { width: 96, flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 6, borderRadius: 10 },
  swatch: { width: 24, height: 24, borderRadius: 6 },
  name: { fontSize: 20, fontWeight: '900' },
});
