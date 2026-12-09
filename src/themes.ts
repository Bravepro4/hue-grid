import type { Stats } from './storage';

export interface Theme {
  id: string;
  name: string;
  bg: string;
  board: string;
  cellEmpty: string;
  text: string;
  subtext: string;
  accent: string;
  card: string;
  tiles: string[]; // 6 tile colors
  unlock: { label: string; test: (s: Stats) => boolean };
}

export const THEMES: Theme[] = [
  {
    id: 'classic',
    name: 'Classic',
    bg: '#14122B',
    board: '#221F45',
    cellEmpty: '#2E2A5C',
    text: '#FFFFFF',
    subtext: '#A7A3D9',
    accent: '#FFC93C',
    card: '#221F45',
    tiles: ['#FF5D73', '#FFC93C', '#3DDC97', '#4CC9F0', '#9B5DE5', '#FF8C42'],
    unlock: { label: 'Unlocked', test: () => true },
  },
  {
    id: 'pastel',
    name: 'Pastel',
    bg: '#FFF6EE',
    board: '#F3E3D6',
    cellEmpty: '#E9D3C3',
    text: '#4A3B52',
    subtext: '#8C7A93',
    accent: '#E07A9B',
    card: '#F7E8DC',
    tiles: ['#F4A7B9', '#FFD59E', '#A8E6CF', '#A0C4FF', '#CDB4DB', '#FFB997'],
    unlock: { label: 'Play 5 games', test: (s) => s.gamesPlayed >= 5 },
  },
  {
    id: 'neon',
    name: 'Neon',
    bg: '#050508',
    board: '#101018',
    cellEmpty: '#1B1B28',
    text: '#F5F5FF',
    subtext: '#8A8AA8',
    accent: '#39FF14',
    card: '#11111A',
    tiles: ['#FF2079', '#FFF01F', '#39FF14', '#00F0FF', '#B026FF', '#FF6F00'],
    unlock: { label: 'Score 1,500 in Endless', test: (s) => s.best.endless >= 1500 },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    bg: '#2B1331',
    board: '#43204A',
    cellEmpty: '#552B5C',
    text: '#FFF1E6',
    subtext: '#D6A8C4',
    accent: '#FF9F1C',
    card: '#43204A',
    tiles: ['#FF4E50', '#FC913A', '#F9D423', '#E84A5F', '#C06C84', '#6C5B7B'],
    unlock: { label: 'Reach a x4 combo', test: (s) => s.bestCombo >= 4 },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    bg: '#04263A',
    board: '#0A3A55',
    cellEmpty: '#0F4A6B',
    text: '#E8FBFF',
    subtext: '#8FC7D9',
    accent: '#5EF2D6',
    card: '#0A3A55',
    tiles: ['#00B4D8', '#90E0EF', '#5EF2D6', '#FFD166', '#EF476F', '#B5E48C'],
    unlock: { label: 'Finish 3 daily puzzles', test: (s) => s.dailiesCompleted >= 3 },
  },
  {
    id: 'gold',
    name: 'Gold Rush',
    bg: '#111111',
    board: '#1E1B14',
    cellEmpty: '#2B2619',
    text: '#FFF8E1',
    subtext: '#BFAE7E',
    accent: '#FFD700',
    card: '#1E1B14',
    tiles: ['#FFD700', '#E5B13A', '#C0C0C0', '#CD7F32', '#FFF3B0', '#9C7A3C'],
    unlock: { label: 'Score 5,000 in Endless', test: (s) => s.best.endless >= 5000 },
  },
];

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];
