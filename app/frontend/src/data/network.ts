/** Release I (D-71): the network could not be reached. `navigator.onLine` alone is not enough: it stays true on a
 * network without internet access (or a captive portal), where a fetch fails with a TypeError — "Failed to fetch"
 * (Chromium), "NetworkError when attempting to fetch resource." (Firefox), "Load failed" (Safari). Errors that crossed
 * a Web Worker arrive as text, so the text is checked too. */
export function isNetworkFailure(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED/i.test(String(e));
}
