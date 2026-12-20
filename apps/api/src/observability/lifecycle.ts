let shutdown: (() => Promise<void>) | undefined;
export function registerObservationDrain(callback: () => Promise<void>) { shutdown = callback; }
export async function drainObservability() { await shutdown?.(); shutdown = undefined; }
