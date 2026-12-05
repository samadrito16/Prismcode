import { prepareJsTrace } from './jsTraceInstrument';
import type { TraceRequestOptions } from '../../types/scrubber';

self.onmessage = async ({ data }: MessageEvent<TraceRequestOptions & { countOnly?: boolean }>) => {
  try {
    self.postMessage({ result: await prepareJsTrace(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Trace preparation failed.' });
  }
};
