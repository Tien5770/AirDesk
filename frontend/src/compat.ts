// Opt-in client-side rendering modes; independent of Android USB eco settings.
const mode = new URLSearchParams(window.location.search).get('compat');
export const safeDisplay = mode === 'safe';
export const tabletCompat = mode === '1' || safeDisplay;

document.documentElement.classList.toggle('ad-tablet-compat', tabletCompat);
document.documentElement.classList.toggle('ad-safe-display', safeDisplay);
