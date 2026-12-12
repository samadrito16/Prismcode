import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { config, GEMINI_4_LIVE_MODEL } from '../../config.js';
import { AppError } from '../../middleware/errorHandler.js';

export const liveVoiceName = z.string().trim().min(1).max(200);
export const liveVoiceQuery = z.object({
  search: z.string().trim().max(120).default(''),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  selected: liveVoiceName.optional(),
});

interface CatalogVoice {
  id: string;
  name: string;
  description?: string;
  language?: string;
  accent?: string;
  style?: string;
}

const CATALOG_TTL_MS = 15 * 60_000;
const PAGE_SIZE = 12;
const LEGACY_VOICES = new Set(['Aoede', 'Puck', 'Charon', 'Kore', 'Fenrir']);
let cachedCatalog: { voices: Map<string, CatalogVoice>; expiresAt: number } | undefined;
let pendingCatalog: Promise<Map<string, CatalogVoice>> | undefined;

export function isGemini4Live(model = config.ai.models.gemini.live) {
  return model.replace(/^models\//, '') === GEMINI_4_LIVE_MODEL;
}

async function fetchCatalog() {
  const ai = new GoogleGenAI({ apiKey: config.ai.geminiApiKey, vertexai: false, httpOptions: { apiVersion: 'v1beta' } });
  const voices = new Map<string, CatalogVoice>();
  const seenPageTokens = new Set<string>();
  const signal = AbortSignal.timeout(12_000);
  let pageToken: string | undefined;
  do {
    const page = await ai.voices.list({ type: ['prebuilt'], page_size: 1000, page_token: pageToken },
      { fetch_options: { signal } });
    for (const voice of page.voices ?? []) {
      if (!voice.id || voice.type !== 'prebuilt') continue;
      voices.set(voice.id, {
        id: voice.id, name: voice.display_name || voice.id, description: voice.description,
        language: voice.language_code, accent: voice.accent, style: voice.persona || voice.context,
      });
    }
    pageToken = page.next_page_token;
    if (pageToken) {
      if (seenPageTokens.has(pageToken)) throw new Error('Repeated Gemini voice page token');
      seenPageTokens.add(pageToken);
    }
  } while (pageToken);
  if (!voices.size) throw new Error('Empty Gemini prebuilt voice catalog');
  return new Map([...voices].sort(([, a], [, b]) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)));
}

function getCatalog() {
  if (cachedCatalog && cachedCatalog.expiresAt > Date.now()) return Promise.resolve(cachedCatalog.voices);
  pendingCatalog ??= fetchCatalog().then(voices => {
    cachedCatalog = { voices, expiresAt: Date.now() + CATALOG_TTL_MS };
    return voices;
  }).catch(() => {
    throw new AppError('The Live Coach voice catalog is unavailable. Try again or use the default voice.', 503, 'LIVE_VOICES_UNAVAILABLE');
  }).finally(() => { pendingCatalog = undefined; });
  return pendingCatalog;
}

export async function listLiveVoices({ search, page, selected }: z.infer<typeof liveVoiceQuery>) {
  if (!config.ai.enabled || !config.ai.live.enabled || !config.ai.geminiApiKey) {
    throw new AppError('Live Coach is temporarily unavailable.', 503, 'LIVE_UNAVAILABLE');
  }
  if (!isGemini4Live()) {
    throw new AppError('The voice catalog requires Gemini 4 Live on the server.', 503, 'LIVE_VOICES_UNAVAILABLE');
  }
  const catalog = await getCatalog();
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = [...catalog.values()].filter(voice => {
    const searchable = [voice.id, voice.name, voice.description, voice.language, voice.accent, voice.style].join(' ').toLowerCase();
    return terms.every(term => searchable.includes(term));
  });
  const offset = (page - 1) * PAGE_SIZE;
  return {
    voices: matches.slice(offset, offset + PAGE_SIZE),
    hasNextPage: offset + PAGE_SIZE < matches.length,
    defaultVoice: config.ai.live.defaultVoice,
    selectedVoice: selected ? catalog.get(selected) ?? null : null,
  };
}

export async function selectLiveVoice(voice?: string) {
  const fallback = config.ai.live.defaultVoice;
  if (!voice || voice === fallback) return fallback;
  if (LEGACY_VOICES.has(voice)) return voice;
  if (!isGemini4Live()) return fallback;
  const catalog = await getCatalog();
  return catalog.get(voice)?.id ?? [...catalog.values()].find(entry => entry.name.toLowerCase() === voice.toLowerCase())?.id ?? fallback;
}
