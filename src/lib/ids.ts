let sequence = 0;

function randomPart(): string {
  const c = globalThis.crypto;
  // randomUUID só existe em contexto seguro (https ou localhost)
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  sequence += 1;
  const bytes = new Uint8Array(12);
  if (typeof c?.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${Date.now().toString(36)}-${sequence.toString(36)}-${hex}`;
}

/** Id único, inclusive quando muitos são criados no mesmo milissegundo. */
export function makeId(prefix: string): string {
  return `${prefix}-${randomPart()}`;
}
