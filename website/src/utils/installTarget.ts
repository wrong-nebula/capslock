/** Browser only. The id of the installer that fits this visitor. */
export function detectInstallTarget(): string {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'windows';
  if (/Linux|X11|CrOS/i.test(ua) && !/Android/i.test(ua)) return 'linux';
  return 'macos';
}
