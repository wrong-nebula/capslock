/**
 * Answers a `Range: bytes=...` request from a full file. The asset server always sends the whole
 * file, but Apple's video players only play from servers that can send a part.
 */
export function sliceForRange(file: ArrayBuffer, range: string | null, base: Headers): Response {
  const size = file.byteLength;
  const headers = new Headers(base);
  headers.set('accept-ranges', 'bytes');
  const match = /^bytes=(\d*)-(\d*)$/.exec(range?.trim() ?? '');
  if (!match || (!match[1] && !match[2])) {
    headers.set('content-length', String(size));
    return new Response(file, { status: 200, headers });
  }
  const [, from, to] = match;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (start > end) {
    headers.set('content-range', `bytes */${size}`);
    headers.delete('content-length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', `bytes ${start}-${end}/${size}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
