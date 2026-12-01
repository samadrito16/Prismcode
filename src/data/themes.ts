import type { PaletteId } from '../types';

export interface ThemePalette {
  id: PaletteId;
  name: string;
  description: string;
  colors: [string, string, string, string, string];
  primary: string;
  secondary: string;
  editorDark: string;
  editorLight: string;
  darkCanvas?: string;
  darkSurface?: string;
  darkPrimary?: string;
  darkSecondary?: string;
  darkColors?: [string, string, string, string, string];
  /** Coolors palette page, when the colors came from a published Coolors palette. */
  sourceUrl?: string;
}

/**
 * PrismCode palettes.
 * Each palette uses a low-saturation neutral ramp for surfaces and borders
 * paired with one high-contrast accent color.
 */
export const themePalettes: ThemePalette[] = [
  {
    id: 'onyx',
    name: 'Graphite',
    description: 'Neutral graphite surfaces with crisp monochrome contrast',
    colors: ['#FAFAFA', '#FFFFFF', '#E4E4E7', '#171717', '#525252'],
    primary: '#171717',
    secondary: '#525252',
    editorDark: '#121214',
    editorLight: '#FAFAFA',
    darkCanvas: '#141415',
    darkSurface: '#19191B',
    darkPrimary: '#EDEDED',
    darkSecondary: '#A1A1A6',
    darkColors: ['#141415', '#19191B', '#232325', '#EDEDED', '#A1A1A6'],
  },
  {
    id: 'frost',
    name: 'Ink Cobalt',
    description: 'Deep ink neutrals with restrained cobalt blue accent',
    colors: ['#F5F7FA', '#FFFFFF', '#DDE2EB', '#0369A1', '#4B5565'],
    primary: '#0369A1',
    secondary: '#4B5565',
    editorDark: '#0D1017',
    editorLight: '#F8FAFC',
    darkCanvas: '#0B0D14',
    darkSurface: '#11141C',
    darkPrimary: '#38BDF8',
    darkSecondary: '#A3A9B8',
    darkColors: ['#0B0D14', '#11141C', '#1A1E28', '#38BDF8', '#A3A9B8'],
  },
  {
    id: 'copper',
    name: 'Warm Copper',
    description: 'Warm neutral surfaces with copper ember accent',
    colors: ['#F7F4EE', '#FDFBF7', '#E3DCD0', '#C2410C', '#5E554A'],
    primary: '#C2410C',
    secondary: '#5E554A',
    editorDark: '#141210',
    editorLight: '#FDFBF7',
    darkCanvas: '#12110F',
    darkSurface: '#181614',
    darkPrimary: '#F97316',
    darkSecondary: '#AAA398',
    darkColors: ['#12110F', '#181614', '#23201C', '#F97316', '#AAA398'],
  },
  {
    id: 'crimson',
    name: 'Slate Crimson',
    description: 'Neutral slate surfaces with muted crimson accent',
    colors: ['#F8F7F7', '#FFFFFF', '#E4DFE1', '#BE123C', '#524B4E'],
    primary: '#BE123C',
    secondary: '#524B4E',
    editorDark: '#141213',
    editorLight: '#FAF9F9',
    darkCanvas: '#131113',
    darkSurface: '#1A1719',
    darkPrimary: '#FB7185',
    darkSecondary: '#A8A0A4',
    darkColors: ['#131113', '#1A1719', '#242023', '#FB7185', '#A8A0A4'],
  },
  {
    id: 'dune',
    name: 'Warm Linen',
    description: 'Warm stone neutrals with muted ochre accent',
    colors: ['#F7F4EE', '#FDFBF7', '#E2DAD0', '#85582B', '#5E554A'],
    primary: '#85582B',
    secondary: '#5E554A',
    editorDark: '#141210',
    editorLight: '#FDFBF7',
    darkCanvas: '#12110F',
    darkSurface: '#1C1A18',
    darkPrimary: '#D4A373',
    darkSecondary: '#AAA398',
    darkColors: ['#12110F', '#1C1A18', '#262421', '#D4A373', '#AAA398'],
  },
];

export const defaultPalette: PaletteId = 'onyx';

export function getPalette(id: PaletteId): ThemePalette {
  return themePalettes.find((palette) => palette.id === id) ?? themePalettes[0];
}
