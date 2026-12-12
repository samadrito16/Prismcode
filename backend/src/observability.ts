type LogValue = string | number | boolean | undefined;

export function logEvent(level: 'info' | 'warn' | 'error', event: string, fields: Record<string, LogValue> = {}) {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), level, event, ...fields });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

const storageFailures = new Set<string>();

export function reportStorageFailure(store: string, operation: 'read' | 'write') {
  if (storageFailures.has(store)) return;
  storageFailures.add(store);
  logEvent('error', 'storage_failure', { store, operation });
}

export function storageIsHealthy(store?: string) {
  return store ? !storageFailures.has(store) : storageFailures.size === 0;
}
