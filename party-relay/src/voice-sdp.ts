export interface OpusSdpOptions {
  maxBitrateKbps: number;
  ptimeMs: number;
  stereo?: boolean;
  dtx?: boolean;
  fec?: boolean;
  stripRed?: boolean;
}

/**
 * Audio-only guard (from clay.now platform voice-sdp.ts):
 * Rejects any SDP declaring `m=video` so voice relay/SFU endpoints cannot be abused for video egress.
 */
export function sdpContainsVideo(sdp: string): boolean {
  return /(?:^|[\r\n])m=video(?:\s|$)/i.test(sdp);
}

/**
 * Rewrites an SDP offer/answer's `m=audio` section with clay.now egress-optimized Opus defaults:
 * - `usedtx=1` (comfort noise during silence)
 * - `useinbandfec=1` (lightweight packet-loss recovery)
 * - `stereo=0` / `sprop-stereo=0` (mono voice unless explicitly enabled)
 * - `maxaveragebitrate=<bps>` (8–128 kbps)
 * - `ptime=<ms>` and `maxptime=60`
 * - strips `audio/red` payload types and their rtpmap/fmtp/rtcp-fb lines
 */
export function optimizeOpusSdp(sdp: string, options: OpusSdpOptions): string {
  const eol = sdp.includes("\r\n") ? "\r\n" : "\n";
  const trailingNewline = sdp.endsWith("\n");
  const lines = sdp.split(/\r?\n/);
  if (trailingNewline && lines[lines.length - 1] === "") lines.pop();

  const dtx = options.dtx ?? true;
  const fec = options.fec ?? true;
  const stereo = options.stereo ?? false;
  const stripRed = options.stripRed ?? true;
  const safeBitrateKbps = Number.isFinite(options.maxBitrateKbps) ? options.maxBitrateKbps : 28;
  const safePtimeMs = Number.isFinite(options.ptimeMs)
    ? Math.max(10, Math.min(60, Math.round(options.ptimeMs)))
    : 40;
  const maxAverageBitrate = Math.max(8_000, Math.min(128_000, Math.round(safeBitrateKbps * 1_000)));
  const maxPtime = Math.max(safePtimeMs, 60);

  const audioStart = lines.findIndex((l) => /^m=audio\s/.test(l));
  if (audioStart === -1) return sdp;

  let audioEnd = lines.length;
  for (let i = audioStart + 1; i < lines.length; i++) {
    if (/^m=/.test(lines[i])) {
      audioEnd = i;
      break;
    }
  }

  const audioLines = lines.slice(audioStart, audioEnd);
  let opusPt: string | null = null;
  const redPts = new Set<string>();
  for (const line of audioLines) {
    const opusMatch = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
    if (opusMatch && !opusPt) opusPt = opusMatch[1];
    if (stripRed) {
      const redMatch = /^a=rtpmap:(\d+)\s+red\/48000/i.exec(line);
      if (redMatch) redPts.add(redMatch[1]);
    }
  }

  const mergeFmtpParams = (rawParams: string): string => {
    const map = new Map<string, string>();
    for (const part of rawParams.split(";")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) map.set(trimmed, "");
      else map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
    map.set("usedtx", dtx ? "1" : "0");
    map.set("useinbandfec", fec ? "1" : "0");
    map.set("stereo", stereo ? "1" : "0");
    map.set("sprop-stereo", stereo ? "1" : "0");
    map.set("maxaveragebitrate", String(maxAverageBitrate));
    if (!map.has("minptime")) map.set("minptime", "10");
    return [...map.entries()].map(([k, v]) => (v === "" ? k : `${k}=${v}`)).join(";");
  };

  const nextAudio: string[] = [];
  let sawOpusFmtp = false;
  let sawPtime = false;
  let sawMaxPtime = false;

  for (let i = 0; i < audioLines.length; i++) {
    const line = audioLines[i];
    if (i === 0 && stripRed && redPts.size > 0) {
      const parts = line.split(/\s+/);
      const header = parts.slice(0, 3);
      const pts = parts.slice(3).filter((pt) => !redPts.has(pt));
      nextAudio.push([...header, ...pts].join(" "));
      continue;
    }
    if (stripRed && redPts.size > 0) {
      const attrMatch = /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+)(?:\s|$)/.exec(line);
      if (attrMatch && redPts.has(attrMatch[1])) continue;
    }
    if (opusPt && line.startsWith(`a=fmtp:${opusPt} `)) {
      const existing = line.slice(`a=fmtp:${opusPt} `.length);
      nextAudio.push(`a=fmtp:${opusPt} ${mergeFmtpParams(existing)}`);
      sawOpusFmtp = true;
      continue;
    }
    if (/^a=ptime:/i.test(line)) {
      nextAudio.push(`a=ptime:${safePtimeMs}`);
      sawPtime = true;
      continue;
    }
    if (/^a=maxptime:/i.test(line)) {
      nextAudio.push(`a=maxptime:${maxPtime}`);
      sawMaxPtime = true;
      continue;
    }
    nextAudio.push(line);
  }

  if (opusPt && !sawOpusFmtp) {
    nextAudio.push(`a=fmtp:${opusPt} ${mergeFmtpParams("")}`);
  }
  if (!sawPtime) nextAudio.push(`a=ptime:${safePtimeMs}`);
  if (!sawMaxPtime) nextAudio.push(`a=maxptime:${maxPtime}`);

  const rebuilt = [...lines.slice(0, audioStart), ...nextAudio, ...lines.slice(audioEnd)];
  return rebuilt.join(eol) + (trailingNewline ? eol : "");
}
