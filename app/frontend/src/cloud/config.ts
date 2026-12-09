// O-09 / CL-003: build-time switch for the optional private cloud layer. Everything else in src/cloud/ is loaded
// with a dynamic import() only when this build has an API origin AND the owner turned cloud sign-in on in Settings.
// In a default build API_ORIGIN is the constant "" and the bundler drops every branch that uses it.

declare const __ALGEVIA_API_ORIGIN__: string;

/** https origin of the private Worker API, or "" (default build: no cloud code, no extra CSP origin). */
export const API_ORIGIN: string = __ALGEVIA_API_ORIGIN__;

const FLAG = 'algevia:v2:cloud';
/** sessionStorage key of the PKCE verifier while this tab's sign-in is in progress. */
export const VERIFIER_KEY = 'algevia:v2:cloud-verifier';

/** Whether this tab started a sign-in (only then may a returning one-time code be redeemed). */
export function signInStartedHere(): boolean {
  try {
    return sessionStorage.getItem(VERIFIER_KEY) !== null;
  } catch {
    return false;
  }
}

/** The owner's opt-in on this device (a small LocalStorage flag; no personal data). */
export function cloudEnabled(): boolean {
  try {
    return API_ORIGIN !== '' && localStorage.getItem(FLAG) === 'on';
  } catch {
    return false;
  }
}

export function setCloudEnabled(on: boolean): void {
  try {
    if (on) localStorage.setItem(FLAG, 'on');
    else localStorage.removeItem(FLAG);
  } catch {
    /* storage blocked: the switch simply does not persist */
  }
}
