/**
 * Mosca's inequality (M. Mosca, IEEE Security & Privacy 16(5), 2018):
 *   x = how long data must stay confidential (shelf life),
 *   y = how long it takes to migrate to quantum-safe cryptography,
 *   z = time until a cryptographically relevant quantum computer exists.
 * If x + y > z, some data encrypted with today's public-key schemes will still be
 * sensitive when it becomes decryptable ("harvest now, decrypt later").
 *
 * All quantities in years from now. Traffic keeps being encrypted with vulnerable
 * schemes from t = 0 until migration ends at t = y; data produced at time t is
 * exposed if t + x > z, i.e. t > z − x.
 */
export interface MoscaInput {
  x: number;
  y: number;
  z: number;
}

export interface MoscaResult {
  /** z − (x + y): positive = safety margin, negative = years too late. */
  margin: number;
  atRisk: boolean;
  /** Window [start, end] (years from now) of traffic that will be readable while still sensitive. */
  exposedStart: number;
  exposedEnd: number;
  /** Length of that window in years (0 when safe). */
  exposedYears: number;
}

export function mosca({ x, y, z }: MoscaInput): MoscaResult {
  for (const [k, v] of Object.entries({ x, y, z })) {
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${k} must be a non-negative number, got ${v}`);
  }
  const margin = z - (x + y);
  const exposedStart = Math.max(0, z - x);
  const exposedEnd = y;
  const exposedYears = Math.max(0, exposedEnd - exposedStart);
  return { margin, atRisk: margin < 0, exposedStart, exposedEnd: Math.max(exposedStart, exposedEnd), exposedYears };
}
