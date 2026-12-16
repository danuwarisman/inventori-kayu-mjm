/**
 * Bandingkan tokenVersion di JWT dengan versi di DB.
 * Kosong/undefined dianggap 0 (kompatibel token lama sebelum fitur ini).
 */
export function isTokenCurrent(
  tokenVersion: number | undefined,
  currentVersion: number,
): boolean {
  return (tokenVersion ?? 0) === currentVersion;
}