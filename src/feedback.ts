import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const SOURCES = {
  tap: require('../assets/sounds/tap.wav'),
  place: require('../assets/sounds/place.wav'),
  clear: require('../assets/sounds/clear.wav'),
  combo: require('../assets/sounds/combo.wav'),
  gameover: require('../assets/sounds/gameover.wav'),
  unlock: require('../assets/sounds/unlock.wav'),
  invalid: require('../assets/sounds/invalid.wav'),
};
export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let soundOn = true;
let hapticsOn = true;
let initialized = false;

export function configureFeedback(opts: { sound: boolean; haptics: boolean }) {
  soundOn = opts.sound;
  hapticsOn = opts.haptics;
  if (!initialized) {
    initialized = true;
    setAudioModeAsync({ playsInSilentMode: false }).catch(() => {});
  }
}

export function play(name: SoundName) {
  if (!soundOn) return;
  try {
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      players[name] = p;
    }
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Audio is best-effort.
  }
}

type Buzz = 'light' | 'medium' | 'heavy' | 'success' | 'error';

export function buzz(kind: Buzz) {
  if (!hapticsOn || Platform.OS === 'web') return;
  const p =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'error'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
        : Haptics.impactAsync(
            kind === 'light'
              ? Haptics.ImpactFeedbackStyle.Light
              : kind === 'medium'
                ? Haptics.ImpactFeedbackStyle.Medium
                : Haptics.ImpactFeedbackStyle.Heavy,
          );
  p.catch(() => {});
}
