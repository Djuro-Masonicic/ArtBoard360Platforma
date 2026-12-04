// Retired now that checkout uses AllSecure. Old environment flags must never
// reactivate simulated payments; historical mock purchases remain readable.
export function mockPaymentsEnabled() {
  return false;
}
