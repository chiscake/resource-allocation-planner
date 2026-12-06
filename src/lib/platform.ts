export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function editionLabel(): string {
  return isTauri() ? 'Desktop версия' : 'Web версия';
}

const ONBOARDING_KEY = 'rap_onboarding_done';
const CONNECTION_INTRO_KEY = 'rap_connection_intro_done';

export function isOnboardingDone(): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(ONBOARDING_KEY) === '1';
}

export function completeOnboarding(): void {
  localStorage.setItem(ONBOARDING_KEY, '1');
}

/** First-run connection screen was shown (Skip or Save). */
export function isConnectionIntroDone(): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(CONNECTION_INTRO_KEY) === '1';
}

export function completeConnectionIntro(): void {
  localStorage.setItem(CONNECTION_INTRO_KEY, '1');
}
