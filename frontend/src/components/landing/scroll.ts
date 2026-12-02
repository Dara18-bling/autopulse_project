export type LandingSectionId = 'home' | 'services' | 'contact';

export function scrollToLandingSection(id: LandingSectionId): void {
  const section = document.getElementById(id);
  if (!section) {
    return;
  }

  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  section.scrollIntoView({
    behavior: reducedMotion ? 'auto' : 'smooth',
    block: 'start',
  });
  window.history.replaceState(null, '', `#${id}`);
}
