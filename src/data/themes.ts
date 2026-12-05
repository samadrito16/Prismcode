import type { PaletteId, ThemeMode } from '../types';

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
  typography?: { body: string; headings: string };
  editorColors?: Record<ThemeMode, Record<string, string>>;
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
    description: 'Clean stone neutrals with copper ember accent',
    colors: ['#F8F7F6', '#FFFFFF', '#E7E5E4', '#C2410C', '#57534E'],
    primary: '#C2410C',
    secondary: '#57534E',
    editorDark: '#141312',
    editorLight: '#FAF9F8',
    darkCanvas: '#141313',
    darkSurface: '#191818',
    darkPrimary: '#F97316',
    darkSecondary: '#A8A29E',
    darkColors: ['#141313', '#191818', '#232121', '#F97316', '#A8A29E'],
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
    id: 'nova',
    name: 'Nova',
    description: 'Orange on taupe with compact spacing, DM Sans body text, and Lora headings',
    colors: ['#F2F0EF', '#FBFAF9', '#E7E2E0', '#9F2D00', '#635853'],
    primary: '#9F2D00',
    secondary: '#635853',
    editorDark: '#0C0A09',
    editorLight: '#FBFAF9',
    darkCanvas: '#0C0A09',
    darkSurface: '#1D1816',
    darkPrimary: '#FF6900',
    darkSecondary: '#ABA09C',
    darkColors: ['#0C0A09', '#1D1816', '#2B2422', '#9F2D00', '#ABA09C'],
    typography: {
      body: "'DM Sans', ui-sans-serif, system-ui, sans-serif",
      headings: "'Lora', Georgia, ui-serif, serif",
    },
    editorColors: {
      light: {
        'editor.foreground': '#211A17',
        'editorLineNumber.foreground': '#786B66',
        'editorIndentGuide.background': '#E7E2E0',
        'editorWidget.background': '#FBFAF9',
        'editorSuggestWidget.background': '#FBFAF9',
        'editorSuggestWidget.selectedBackground': '#E7E2E0',
      },
      dark: {
        'editor.foreground': '#FBFAF9',
        'editorLineNumber.foreground': '#ABA09C',
        'editorIndentGuide.background': '#2B2422',
        'editorSuggestWidget.selectedBackground': '#2B2422',
      },
    },
  },
];

export const defaultPalette: PaletteId = 'onyx';

export function getPalette(id: PaletteId): ThemePalette {
  return themePalettes.find((palette) => palette.id === id) ?? themePalettes[0];
}
