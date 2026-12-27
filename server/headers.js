// Single source of truth for security headers: used by the API at runtime and by the build to write dist/_headers.
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  // OpenStreetMap tiles load only after the visitor opens a map.
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "manifest-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  // YouTube's no-cookie player: loaded only after a visitor picks a song in the game.
  'frame-src https://www.youtube-nocookie.com',
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

// The page of the virtual world alone needs two more things. 'wasm-unsafe-eval' lets its physics engine (WebAssembly, served by this site)
// start; it does not allow eval of JavaScript. blob: plays songs a visitor picks from their own device, which never leave it.
export const CSP_WORLD = CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'").replace("media-src 'self'", "media-src 'self' blob:");

export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
