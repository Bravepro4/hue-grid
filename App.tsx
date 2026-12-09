import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { todayKey, type Mode } from './src/engine';
import { configureFeedback, play } from './src/feedback';
import GameScreen, { type GameResult } from './src/GameScreen';
import MenuScreen from './src/MenuScreen';
import { defaultStats, loadStats, saveStats, type Stats } from './src/storage';
import ThemesScreen from './src/ThemesScreen';
import { THEMES, themeById } from './src/themes';

// Web build: stop native text selection / HTML drag-and-drop from hijacking piece drags.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => e.preventDefault());
}

type Screen = { name: 'menu' } | { name: 'themes' } | { name: 'game'; mode: Mode };

export default function App() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const statsRef = useRef<Stats>(defaultStats());

  useEffect(() => {
    loadStats().then((s) => {
      statsRef.current = s;
      configureFeedback(s);
      setStats(s);
    });
  }, []);

  const update = useCallback((next: Stats) => {
    statsRef.current = next;
    setStats(next);
    configureFeedback(next);
    saveStats(next);
  }, []);

  const onFinish = useCallback(
    async (r: GameResult) => {
      const prev = statsRef.current;
      const next: Stats = {
        ...prev,
        best: { ...prev.best },
        daily: { ...prev.daily },
        gamesPlayed: prev.gamesPlayed + 1,
        bestCombo: Math.max(prev.bestCombo, r.bestCombo),
        totalScore: prev.totalScore + r.score,
      };
      let newBest = false;
      if (r.mode === 'daily') {
        const old = prev.daily[r.dateKey];
        if (old === undefined || r.score > old) {
          next.daily[r.dateKey] = r.score;
          newBest = old !== undefined;
        }
        if (r.completedDaily && old === undefined) next.dailiesCompleted = prev.dailiesCompleted + 1;
      } else if (r.score > prev.best[r.mode]) {
        newBest = prev.best[r.mode] > 0;
        next.best[r.mode] = r.score;
      }
      const unlocked = THEMES.filter((t) => !t.unlock.test(prev) && t.unlock.test(next)).map((t) => t.name);
      update(next);
      return { newBest, unlocked };
    },
    [update],
  );

  if (!stats) return <View style={{ flex: 1, backgroundColor: '#14122B' }} />;
  const theme = themeById(stats.theme);
  const isLight = theme.id === 'pastel';

  return (
    <SafeAreaProvider>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      {screen.name === 'menu' && (
        <MenuScreen
          theme={theme}
          stats={stats}
          onPlay={(mode) => setScreen({ name: 'game', mode })}
          onThemes={() => setScreen({ name: 'themes' })}
          onToggle={(key, v) => {
            update({ ...stats, [key]: v });
            if (key === 'sound' && v) setTimeout(() => play('tap'), 50);
          }}
        />
      )}
      {screen.name === 'themes' && (
        <ThemesScreen
          theme={theme}
          stats={stats}
          onSelect={(id) => update({ ...stats, theme: id })}
          onBack={() => setScreen({ name: 'menu' })}
        />
      )}
      {screen.name === 'game' && (
        <GameScreen
          key={screen.mode}
          mode={screen.mode}
          theme={theme}
          best={
            screen.mode === 'daily'
              ? (stats.daily[todayKey()] ?? 0)
              : stats.best[screen.mode]
          }
          onFinish={onFinish}
          onExit={() => setScreen({ name: 'menu' })}
        />
      )}
    </SafeAreaProvider>
  );
}
