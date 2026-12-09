import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  COLOR_MATCH,
  GRID,
  canPlace,
  dailyBoard,
  difficultyFor,
  emptyBoard,
  fitsAnywhere,
  hashString,
  idx,
  makeTray,
  mulberry32,
  placePiece,
  todayKey,
  type Board,
  type Mode,
  type Piece,
} from './engine';
import { buzz, play } from './feedback';
import type { Theme } from './themes';

export const TIMED_SECONDS = 60;
export const DAILY_PIECES = 30;
const GAP = 3;
const PAD = 6;
const LIFT = 36; // how far above the finger a dragged piece floats

export interface GameResult {
  mode: Mode;
  score: number;
  bestCombo: number;
  completedDaily: boolean;
  dateKey: string;
}

interface Props {
  mode: Mode;
  theme: Theme;
  best: number;
  onFinish: (r: GameResult) => Promise<{ newBest: boolean; unlocked: string[] }>;
  onExit: () => void;
}

const MODE_LABEL: Record<Mode, string> = {
  endless: 'Endless',
  timed: '60s Challenge',
  daily: 'Daily Puzzle',
};

// ---------------- Board ----------------

interface BoardProps {
  board: Board;
  theme: Theme;
  cell: number;
  ghost: Record<number, number> | null; // cell index -> color
  preview: Set<number> | null; // cells that would clear
  flash: Record<number, number> | null;
  flashAnim: Animated.Value;
}

const BoardView = memo(function BoardView({
  board,
  theme,
  cell,
  ghost,
  preview,
  flash,
  flashAnim,
}: BoardProps) {
  const rows = [];
  for (let r = 0; r < GRID; r++) {
    const cells = [];
    for (let c = 0; c < GRID; c++) {
      const i = idx(r, c);
      const v = board[i];
      const g = ghost?.[i];
      const willClear = preview?.has(i);
      const f = flash?.[i];
      let bg = theme.cellEmpty;
      let opacity = 1;
      if (v !== null) bg = theme.tiles[v];
      else if (g !== undefined) {
        bg = theme.tiles[g];
        opacity = 0.5;
      }
      cells.push(
        <View
          key={c}
          style={[
            styles.cell,
            {
              width: cell,
              height: cell,
              marginLeft: c === 0 ? 0 : GAP,
              backgroundColor: bg,
              opacity,
              borderRadius: cell * 0.18,
            },
            v !== null && styles.tileBevel,
            willClear && { borderWidth: 3, borderColor: '#FFFFFF', opacity: 1 },
          ]}
        >
          {f !== undefined && v === null && (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: theme.tiles[f],
                  borderRadius: cell * 0.18,
                  opacity: flashAnim,
                  transform: [
                    { scale: flashAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1.1] }) },
                  ],
                },
              ]}
            />
          )}
        </View>,
      );
    }
    rows.push(
      <View key={r} style={{ flexDirection: 'row', marginTop: r === 0 ? 0 : GAP }}>
        {cells}
      </View>,
    );
  }
  return <>{rows}</>;
});

// ---------------- Piece ----------------

function PieceView({ piece, cell, theme, dim }: { piece: Piece; cell: number; theme: Theme; dim?: boolean }) {
  const gap = Math.max(1, cell * 0.08);
  return (
    <View style={{ width: piece.cols * (cell + gap) - gap, height: piece.rows * (cell + gap) - gap, opacity: dim ? 0.3 : 1 }}>
      {piece.cells.map(([r, c]) => (
        <View
          key={`${r}-${c}`}
          style={[
            styles.tileBevel,
            {
              position: 'absolute',
              left: c * (cell + gap),
              top: r * (cell + gap),
              width: cell,
              height: cell,
              borderRadius: cell * 0.18,
              backgroundColor: theme.tiles[piece.color],
            },
          ]}
        />
      ))}
    </View>
  );
}

interface SlotProps {
  piece: Piece | null;
  width: number;
  cell: number;
  theme: Theme;
  hidden: boolean;
  dim: boolean;
  onStart: (piece: Piece, x: number, y: number) => void;
  onMove: (x: number, y: number) => void;
  onEnd: () => void;
}

function TraySlot({ piece, width, cell, theme, hidden, dim, onStart, onMove, onEnd }: SlotProps) {
  const handlers = useRef({ onStart, onMove, onEnd, piece });
  handlers.current = { onStart, onMove, onEnd, piece };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !!handlers.current.piece,
        onMoveShouldSetPanResponder: () => !!handlers.current.piece,
        onPanResponderGrant: (e) => {
          const p = handlers.current.piece;
          if (p) handlers.current.onStart(p, e.nativeEvent.pageX, e.nativeEvent.pageY);
        },
        onPanResponderMove: (_e, g) => handlers.current.onMove(g.moveX, g.moveY),
        onPanResponderRelease: () => handlers.current.onEnd(),
        onPanResponderTerminate: () => handlers.current.onEnd(),
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );
  return (
    <View {...responder.panHandlers} style={[styles.slot, { width, height: width }]}>
      {piece && (
        <View pointerEvents="none" style={{ opacity: hidden ? 0 : 1 }}>
          <PieceView piece={piece} cell={cell} theme={theme} dim={dim} />
        </View>
      )}
    </View>
  );
}

// ---------------- Game ----------------

interface Drag {
  piece: Piece;
  x: number;
  y: number;
}

export default function GameScreen({ mode, theme, best, onFinish, onExit }: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const boardSize = Math.min(winW - 24, winH * 0.52, 520);
  const cell = (boardSize - PAD * 2 - GAP * (GRID - 1)) / GRID;
  const slotW = Math.min(boardSize / 3, 150);
  const trayCell = Math.min(cell * 0.5, (slotW - 16) / 5.4);

  const dateKey = useMemo(() => todayKey(), []);
  const [runId, setRunId] = useState(0);

  // Game state
  const rngRef = useRef(mulberry32(1));
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [tray, setTray] = useState<(Piece | null)[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [comboGrace, setComboGrace] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [piecesDealt, setPiecesDealt] = useState(0);
  const [level, setLevel] = useState(1);
  const [over, setOver] = useState<null | { reason: string; newBest: boolean; unlocked: string[] }>(null);
  const [timeLeft, setTimeLeft] = useState(TIMED_SECONDS);
  const startRef = useRef(Date.now());

  // Visual state
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ghost, setGhost] = useState<{ row: number; col: number } | null>(null);
  const [flash, setFlash] = useState<Record<number, number> | null>(null);
  const flashAnim = useRef(new Animated.Value(0)).current;
  const [banner, setBanner] = useState<{ text: string; sub?: string; key: number } | null>(null);
  const bannerAnim = useRef(new Animated.Value(0)).current;

  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const boardRef = useRef<React.ComponentRef<typeof View>>(null);
  const geo = useRef({ rootX: 0, rootY: 0, boardX: 0, boardY: 0 });

  const elapsed = () => (Date.now() - startRef.current) / 1000;

  // ----- start / restart -----
  useEffect(() => {
    const seed = mode === 'daily' ? hashString(`huegrid-daily-${dateKey}`) : (Math.random() * 2 ** 32) >>> 0;
    const rng = mulberry32(seed);
    rngRef.current = rng;
    const diff = difficultyFor(mode, 0, 0);
    const b = mode === 'daily' ? dailyBoard(rng, diff.colors) : emptyBoard();
    setBoard(b);
    setTray(makeTray(rng, diff, b, mode !== 'daily'));
    setPiecesDealt(3);
    setScore(0);
    setCombo(0);
    setComboGrace(0);
    setBestCombo(0);
    setLevel(diff.level);
    setOver(null);
    setTimeLeft(TIMED_SECONDS);
    setFlash(null);
    startRef.current = Date.now();
  }, [mode, dateKey, runId]);

  // ----- timer -----
  useEffect(() => {
    if (mode !== 'timed' || over) return;
    const t = setInterval(() => {
      const left = Math.max(0, TIMED_SECONDS - elapsed());
      setTimeLeft(left);
    }, 100);
    return () => clearInterval(t);
  }, [mode, over, runId]);

  const showBanner = useCallback(
    (text: string, sub?: string) => {
      setBanner({ text, sub, key: Date.now() });
      bannerAnim.setValue(0);
      Animated.sequence([
        Animated.spring(bannerAnim, { toValue: 1, useNativeDriver: true, friction: 5 }),
        Animated.delay(550),
        Animated.timing(bannerAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    },
    [bannerAnim],
  );

  const finish = useCallback(
    async (reason: string, finalScore: number, finalBestCombo: number, completedDaily: boolean) => {
      setOver({ reason, newBest: false, unlocked: [] });
      setDrag(null);
      setGhost(null);
      play('gameover');
      buzz('error');
      const r = await onFinish({ mode, score: finalScore, bestCombo: finalBestCombo, completedDaily, dateKey });
      setOver({ reason, ...r });
      if (r.unlocked.length) setTimeout(() => play('unlock'), 900);
    },
    [mode, dateKey, onFinish],
  );

  // time's up
  useEffect(() => {
    if (mode === 'timed' && timeLeft <= 0 && !over) finish("Time's up!", score, bestCombo, false);
  }, [timeLeft, mode, over, score, bestCombo, finish]);

  // ----- drag geometry -----
  const dropTarget = useCallback(
    (d: Drag) => {
      const g = geo.current;
      const pieceW = d.piece.cols * (cell + GAP) - GAP;
      const pieceH = d.piece.rows * (cell + GAP) - GAP;
      const left = d.x - pieceW / 2;
      const top = d.y - pieceH - LIFT;
      const col = Math.round((left - g.boardX - PAD) / (cell + GAP));
      const row = Math.round((top - g.boardY - PAD) / (cell + GAP));
      return { row, col, left, top };
    },
    [cell],
  );

  const measure = () => {
    rootRef.current?.measureInWindow((x, y) => {
      geo.current.rootX = x;
      geo.current.rootY = y;
    });
    boardRef.current?.measureInWindow((x, y) => {
      geo.current.boardX = x;
      geo.current.boardY = y;
    });
  };

  const updateGhost = (d: Drag) => {
    const { row, col } = dropTarget(d);
    if (canPlace(board, d.piece, row, col)) {
      setGhost((g) => (g && g.row === row && g.col === col ? g : { row, col }));
    } else setGhost(null);
  };

  // Source of truth for the live drag; state only drives rendering.
  const dragRef = useRef<Drag | null>(null);

  const onStart = (piece: Piece, x: number, y: number) => {
    if (over) return;
    measure();
    const d = { piece, x, y };
    dragRef.current = d;
    setDrag(d);
    play('tap');
    buzz('light');
  };


  const onMove = (x: number, y: number) => {
    const cur = dragRef.current;
    if (!cur) return;
    const d = { ...cur, x, y };
    dragRef.current = d;
    setDrag(d);
    updateGhost(d);
  };

  const onEnd = () => {
    const d = dragRef.current;
    setDrag(null);
    setGhost(null);
    dragRef.current = null;
    if (!d || over) return;
    const { row, col } = dropTarget(d);
    if (!canPlace(board, d.piece, row, col)) {
      // Only complain if they actually dragged onto the board area.
      if (d.y < geo.current.boardY + boardSize + LIFT) {
        play('invalid');
        buzz('error');
      }
      return;
    }
    doPlace(d.piece, row, col);
  };

  // ----- placing -----
  const doPlace = (piece: Piece, row: number, col: number) => {
    const res = placePiece(board, piece, row, col, combo, comboGrace);
    const newScore = score + res.points;
    const newBestCombo = Math.max(bestCombo, res.combo);
    setBoard(res.board);
    setScore(newScore);
    setCombo(res.combo);
    setComboGrace(res.comboGrace);
    setBestCombo(newBestCombo);

    if (res.cleared.length) {
      setFlash(res.clearedColors);
      flashAnim.setValue(1);
      Animated.timing(flashAnim, { toValue: 0, duration: 380, useNativeDriver: true }).start(() =>
        setFlash(null),
      );
      const parts: string[] = [];
      if (res.monoLines) parts.push(res.monoLines > 1 ? `${res.monoLines}× MONO LINE` : 'MONO LINE!');
      else if (res.lines) parts.push(res.lines > 1 ? `${res.lines} LINES` : 'LINE CLEAR');
      if (res.colorGroups) parts.push(res.colorGroups > 1 ? `${res.colorGroups}× COLOR MATCH` : 'COLOR MATCH');
      const head = res.combo > 1 ? `COMBO ×${res.combo}` : parts.join(' + ');
      showBanner(head, `+${res.points}${res.combo > 1 ? '  ·  ' + parts.join(' + ') : ''}`);
      if (res.combo > 1) {
        play('combo');
        buzz('success');
      } else {
        play('clear');
        buzz('medium');
      }
    } else {
      play('place');
      buzz('light');
    }

    // Tray / refill
    let nextTray = tray.map((p) => (p && p.id === piece.id ? null : p));
    let dealt = piecesDealt;
    const diff = difficultyFor(mode, newScore, elapsed());
    if (diff.level > level) {
      setLevel(diff.level);
      setTimeout(() => showBanner(`LEVEL ${diff.level}`, diff.colors > difficultyFor(mode, score, elapsed()).colors ? 'New color added!' : 'Bigger pieces incoming'), res.cleared.length ? 900 : 0);
    }
    if (nextTray.every((p) => p === null)) {
      if (mode === 'daily' && dealt >= DAILY_PIECES) {
        setTray(nextTray);
        finish('Puzzle complete!', newScore, newBestCombo, true);
        return;
      }
      nextTray = makeTray(rngRef.current, diff, res.board, mode !== 'daily');
      dealt += 3;
      setPiecesDealt(dealt);
    }
    setTray(nextTray);

    const remaining = nextTray.filter((p): p is Piece => p !== null);
    if (!remaining.some((p) => fitsAnywhere(res.board, p))) {
      finish('No room left!', newScore, newBestCombo, false);
    }
  };

  // ----- derived visuals -----
  const ghostCells = useMemo(() => {
    if (!drag || !ghost) return null;
    const m: Record<number, number> = {};
    for (const [dr, dc] of drag.piece.cells) m[idx(ghost.row + dr, ghost.col + dc)] = drag.piece.color;
    return m;
  }, [drag?.piece, ghost]);

  const preview = useMemo(() => {
    if (!drag || !ghost) return null;
    const res = placePiece(board, drag.piece, ghost.row, ghost.col, 0, 0);
    return res.cleared.length ? new Set(res.cleared) : null;
  }, [drag?.piece, ghost, board]);

  const fits = useMemo(() => tray.map((p) => (p ? fitsAnywhere(board, p) : true)), [tray, board]);

  const shareScore = () => {
    const what =
      mode === 'daily' ? `the Daily Puzzle (${dateKey})` : mode === 'timed' ? 'the 60-second challenge' : 'Endless mode';
    Share.share({ message: `I scored ${score.toLocaleString()} in ${what} on Hue Grid 🟥🟨🟩🟦 Can you beat it?` }).catch(
      () => {},
    );
  };

  const floating = drag ? dropTarget(drag) : null;
  const shownBest = Math.max(best, score);

  return (
    <View ref={rootRef} style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      {/* Header */}
      <View style={[styles.header, { width: boardSize }]}>
        <Pressable onPress={onExit} hitSlop={12} style={[styles.iconBtn, { backgroundColor: theme.card }]}>
          <Text style={[styles.iconTxt, { color: theme.text }]}>‹</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={[styles.modeLabel, { color: theme.subtext }]}>{MODE_LABEL[mode].toUpperCase()}</Text>
          <Text style={[styles.score, { color: theme.text }]}>{score.toLocaleString()}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', minWidth: 44 }}>
          <Text style={[styles.smallLbl, { color: theme.subtext }]}>BEST</Text>
          <Text style={[styles.smallVal, { color: theme.accent }]}>{shownBest.toLocaleString()}</Text>
        </View>
      </View>

      <View style={[styles.statusRow, { width: boardSize }]}>
        <Chip theme={theme} label={mode === 'daily' ? 'PIECES' : 'LEVEL'} value={mode === 'daily' ? `${Math.max(0, DAILY_PIECES - piecesDealt + tray.filter(Boolean).length)}` : `${level}`} />
        {mode === 'timed' && (
          <Chip theme={theme} label="TIME" value={`${Math.ceil(timeLeft)}s`} warn={timeLeft < 10} />
        )}
        <Chip theme={theme} label="COMBO" value={combo > 0 ? `×${combo}` : '—'} hot={combo > 1} />
      </View>
      {mode === 'timed' && (
        <View style={[styles.timeBar, { width: boardSize, backgroundColor: theme.cellEmpty }]}>
          <View
            style={{
              width: `${(timeLeft / TIMED_SECONDS) * 100}%`,
              height: '100%',
              borderRadius: 3,
              backgroundColor: timeLeft < 10 ? theme.tiles[0] : theme.accent,
            }}
          />
        </View>
      )}

      {/* Board */}
      <View
        ref={boardRef}
        onLayout={measure}
        style={[styles.board, { width: boardSize, height: boardSize, backgroundColor: theme.board, padding: PAD }]}
      >
        <BoardView
          board={board}
          theme={theme}
          cell={cell}
          ghost={ghostCells}
          preview={preview}
          flash={flash}
          flashAnim={flashAnim}
        />
        {banner && (
          <Animated.View
            key={banner.key}
            pointerEvents="none"
            style={[
              styles.banner,
              {
                opacity: bannerAnim,
                transform: [
                  { scale: bannerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                  { translateY: bannerAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) },
                ],
              },
            ]}
          >
            <Text style={[styles.bannerTxt, { color: theme.accent }]}>{banner.text}</Text>
            {banner.sub ? <Text style={styles.bannerSub}>{banner.sub}</Text> : null}
          </Animated.View>
        )}
      </View>

      {/* Tray */}
      <View style={[styles.tray, { width: boardSize }]}>
        {[0, 1, 2].map((i) => (
          <TraySlot
            key={i}
            piece={tray[i] ?? null}
            width={slotW}
            cell={trayCell}
            theme={theme}
            hidden={!!drag && drag.piece.id === tray[i]?.id}
            dim={!fits[i]}
            onStart={onStart}
            onMove={onMove}
            onEnd={onEnd}
          />
        ))}
      </View>
      <Text style={[styles.hint, { color: theme.subtext }]}>
        Drag shapes onto the grid · fill a row/column or join {COLOR_MATCH}+ of one color
      </Text>

      {/* Floating dragged piece */}
      {drag && floating && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: floating.left - geo.current.rootX, top: floating.top - geo.current.rootY }}
        >
          <View style={{ transform: [{ scale: 1.0 }] }}>
            <PieceView piece={drag.piece} cell={cell} theme={theme} />
          </View>
        </View>
      )}

      {/* Game over */}
      {over && (
        <View style={styles.overlay}>
          <View style={[styles.modal, { backgroundColor: theme.card }]}>
            <Text style={[styles.overTitle, { color: theme.text }]}>{over.reason}</Text>
            <Text style={[styles.modeLabel, { color: theme.subtext, marginTop: 6 }]}>SCORE</Text>
            <Text style={[styles.overScore, { color: theme.accent }]}>{score.toLocaleString()}</Text>
            {over.newBest && <Text style={[styles.newBest, { color: theme.tiles[2] }]}>★ NEW BEST! ★</Text>}
            <Text style={{ color: theme.subtext, marginTop: 4 }}>Best combo ×{bestCombo}</Text>
            {over.unlocked.map((name) => (
              <Text key={name} style={[styles.unlock, { color: theme.tiles[3] }]}>
                🎨 New theme unlocked: {name}
              </Text>
            ))}
            <Pressable
              style={[styles.btn, { backgroundColor: theme.accent }]}
              onPress={() => {
                play('tap');
                setRunId((n) => n + 1);
              }}
            >
              <Text style={[styles.btnTxt, { color: theme.bg }]}>Play again</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, alignSelf: 'stretch' }}>
              <Pressable style={[styles.btnSmall, { borderColor: theme.subtext }]} onPress={shareScore}>
                <Text style={[styles.btnSmallTxt, { color: theme.text }]}>Share score</Text>
              </Pressable>
              <Pressable style={[styles.btnSmall, { borderColor: theme.subtext }]} onPress={onExit}>
                <Text style={[styles.btnSmallTxt, { color: theme.text }]}>Menu</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function Chip({ theme, label, value, warn, hot }: { theme: Theme; label: string; value: string; warn?: boolean; hot?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: theme.card }]}>
      <Text style={[styles.chipLbl, { color: theme.subtext }]}>{label}</Text>
      <Text style={[styles.chipVal, { color: warn ? theme.tiles[0] : hot ? theme.accent : theme.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconTxt: { fontSize: 30, fontWeight: '700', marginTop: -4 },
  modeLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  score: { fontSize: 40, fontWeight: '900' },
  smallLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  smallVal: { fontSize: 18, fontWeight: '900' },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 8 },
  chip: { flex: 1, borderRadius: 12, paddingVertical: 6, alignItems: 'center' },
  chipLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  chipVal: { fontSize: 18, fontWeight: '900' },
  timeBar: { height: 6, borderRadius: 3, marginBottom: 8, overflow: 'hidden' },
  board: { borderRadius: 18 },
  cell: {},
  tileBevel: { borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.22)' },
  banner: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '38%',
    alignItems: 'center',
  },
  bannerTxt: {
    fontSize: 34,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 2 },
  },
  bannerSub: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  tray: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, flex: 1, maxHeight: 170, alignItems: 'center' },
  slot: { alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 12, textAlign: 'center', paddingHorizontal: 20 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modal: { width: 300, borderRadius: 24, padding: 24, alignItems: 'center' },
  overTitle: { fontSize: 26, fontWeight: '900' },
  overScore: { fontSize: 52, fontWeight: '900' },
  newBest: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  unlock: { fontSize: 15, fontWeight: '800', marginTop: 8, textAlign: 'center' },
  btn: { marginTop: 18, borderRadius: 16, paddingVertical: 14, alignSelf: 'stretch', alignItems: 'center' },
  btnTxt: { fontSize: 18, fontWeight: '900' },
  btnSmall: { flex: 1, borderWidth: 1.5, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  btnSmallTxt: { fontSize: 14, fontWeight: '800' },
});
