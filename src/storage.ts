import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Stats {
  best: { endless: number; timed: number };
  daily: Record<string, number>; // date -> best score
  gamesPlayed: number;
  bestCombo: number;
  dailiesCompleted: number;
  totalScore: number;
  theme: string;
  sound: boolean;
  haptics: boolean;
}

const KEY = 'huegrid:v1';

export const defaultStats = (): Stats => ({
  best: { endless: 0, timed: 0 },
  daily: {},
  gamesPlayed: 0,
  bestCombo: 0,
  dailiesCompleted: 0,
  totalScore: 0,
  theme: 'classic',
  sound: true,
  haptics: true,
});

export async function loadStats(): Promise<Stats> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return defaultStats();
    const parsed = JSON.parse(raw);
    const d = defaultStats();
    return { ...d, ...parsed, best: { ...d.best, ...(parsed.best ?? {}) } };
  } catch {
    return defaultStats();
  }
}

export async function saveStats(s: Stats): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Non-fatal: progress just won't persist this time.
  }
}
