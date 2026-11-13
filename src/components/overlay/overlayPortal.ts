/**
 * Helper to get the canonical portal root element.
 * Prioritizes `<div id="overlay-root">` in index.html, falling back to document.body.
 */
export function getOverlayRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    return null as unknown as HTMLElement;
  }
  const root = document.getElementById('overlay-root');
  if (root) return root;
  return document.body;
}
