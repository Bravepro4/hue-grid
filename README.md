# Hue Grid

A colorful puzzle game for iOS and Android, built with React Native and Expo (SDK 58).

Drag colored shapes onto an 8×8 grid. A full row or column clears. A group of 7 or more connected tiles of one color also clears, as long as at least 3 of those tiles were already on the board. Keep clearing to build a combo multiplier. The game ends when none of your shapes fit.

## Features
- **Endless mode**: difficulty rises with your score (more colors, bigger shapes).
- **60-second challenge**: difficulty rises every 15 seconds.
- **Daily puzzle**: a seeded starting board and 30 pieces, the same for every player each day.
- **High scores** for each mode, plus your best daily score, saved on the device.
- **Combo multipliers**: up to ×10. A full row or column in one color earns a "MONO LINE" bonus.
- **6 unlockable color themes**: Classic, Pastel, Neon, Sunset, Ocean, Gold Rush.
- **Sound and vibration**, each with its own toggle.
- **Share score**: send your result to friends with the system share sheet.
- Placement preview: a ghost shows where the piece will land, and the tiles it would clear are highlighted.

## Run it on your phone (no Mac needed)
1. Install **Expo Go** from the App Store or Google Play. It must support SDK 58.
2. On your computer:
   ```bash
   npm install
   npx expo start
   ```
3. Scan the QR code. On iOS use the Camera app; on Android scan from inside Expo Go.

`npx expo start --web` runs the game in a browser.

## Build for the App Store / Google Play
Use EAS Build. You need an Expo account, an Apple Developer account for iOS and a Google Play Console account for Android.
```bash
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform all
npx eas-cli@latest submit --platform ios   # or android
```
Before you submit, change the bundle IDs (`com.huegrid.app`) in `app.json` to IDs you own.

## Code layout
| File | What it does |
|---|---|
| `src/engine.ts` | Game rules (pure TypeScript): shapes, seeded RNG, difficulty, clearing, scoring |
| `src/GameScreen.tsx` | Board, drag and drop, HUD, banners, game-over screen |
| `src/MenuScreen.tsx` | Mode select, settings, how-to-play |
| `src/ThemesScreen.tsx` | Theme picker and unlock requirements |
| `src/themes.ts` | Theme palettes and unlock conditions |
| `src/storage.ts` | Saved stats and settings (AsyncStorage) |
| `src/feedback.ts` | Sound effects (expo-audio) and vibration (expo-haptics) |
| `assets/sounds/` | Synthesized sound effects |

Tuning knobs: `COLOR_MATCH` / `MIN_EXISTING` and `difficultyFor()` in `src/engine.ts`, `TIMED_SECONDS` / `DAILY_PIECES` in `src/GameScreen.tsx`.

## Roadmap
- Global leaderboard. This needs a backend, for example Supabase or Firebase, plus Game Center and Google Play Games sign-in.
