// Playing sideways on a phone that will not turn. Where the browser can hold the screen in landscape it does; where it cannot (an iPhone,
// many in-app browsers) the whole page is turned a quarter by hand. Everything that lays out or reads a touch asks here for the size and
// the point as the player sees them.

let wanted = false, turned = false, ours = false;

export const viewW = () => (turned ? innerHeight : innerWidth);
export const viewH = () => (turned ? innerWidth : innerHeight);
/** A point of the screen (`clientX`, `clientY`) in the page as it is turned. */
export const local = (x, y) => (turned ? { x: y, y: innerWidth - x } : { x, y });

// registered before anyone else's: they all see the new size
addEventListener('resize', () => {
  const on = wanted && innerHeight > innerWidth;
  if (on === turned) return;
  turned = on;
  document.documentElement.classList.toggle('turned', on);
  // the style sheet's width and height rules mean the player's width and height: swap them (and swap back)
  const other = { width: 'height', height: 'width' };
  for (const sheet of document.styleSheets)
    for (const rule of sheet.cssRules)
      if (rule.media) rule.media.mediaText = rule.media.mediaText.replace(/(min|max)-(width|height)/g, (_, end, side) => `${end}-${other[side]}`);
});

/** Full screen and held sideways, which a browser only allows from a tap. */
async function hold() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      ours = true;
    }
    await screen.orientation.lock('landscape');
  } catch {} // not offered here: the turned page does it
}

/** `tapped`: called from a tap, so the screen may be taken at once; otherwise at the next one. */
export function keepLandscape(on, tapped) {
  if (on === wanted) return;
  wanted = on;
  dispatchEvent(new Event('resize'));
  if (on) {
    if (tapped) hold();
    else addEventListener('pointerup', () => wanted && hold(), { once: true });
    return;
  }
  try { screen.orientation.unlock(); } catch {}
  if (ours && document.fullscreenElement) document.exitFullscreen();
  ours = false;
}
