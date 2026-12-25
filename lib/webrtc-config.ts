/**
 * ICE server list for RTCPeerConnection. STUN-only works for the
 * common case (both peers behind simple/full-cone NATs), but fails
 * for symmetric NAT — common on carrier-grade mobile networks — where
 * a relay (TURN) is the only thing that actually connects the call.
 *
 * TURN servers are configured through environment variables so any
 * provider (Metered, Twilio, self-hosted coturn) can be dropped in
 * without a code change. Two forms are supported and combined:
 *
 *  - NEXT_PUBLIC_TURN_SERVERS: a JSON array of
 *    `{ "urls": string | string[], "username": string, "credential": string }`.
 *    Every entry goes into `iceServers`; the browser's ICE agent tries
 *    them all, so no explicit "failover" logic is needed — a dead or
 *    over-quota server is simply never selected as the working pair.
 *  - The original NEXT_PUBLIC_TURN_SERVER_URL / _USERNAME / _CREDENTIAL
 *    trio (url may be comma-separated), kept for existing deployments.
 *
 * Malformed entries are dropped (with a console warning) rather than
 * allowed to throw inside RTCPeerConnection's constructor, which would
 * make every call fail.
 */

const STUN_ONLY_FALLBACKS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

const URL_PATTERN = /^(stun|stuns|turn|turns):/i;
const RELAY_PATTERN = /^(turn|turns):/i;

export interface TurnEnv {
  turnServers?: string | undefined;
  turnUrl?: string | undefined;
  turnUsername?: string | undefined;
  turnCredential?: string | undefined;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Parses the NEXT_PUBLIC_TURN_SERVERS JSON array. Never throws. */
export function parseTurnServers(raw: string | undefined): RTCIceServer[] {
  if (!nonEmptyString(raw)) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("NEXT_PUBLIC_TURN_SERVERS is not valid JSON — ignoring it.");
    return [];
  }
  if (!Array.isArray(parsed)) {
    console.warn("NEXT_PUBLIC_TURN_SERVERS must be a JSON array — ignoring it.");
    return [];
  }

  const servers: RTCIceServer[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { urls, username, credential } = item as Record<string, unknown>;

    const urlList = (Array.isArray(urls) ? urls : [urls])
      .filter(nonEmptyString)
      .map((url) => url.trim())
      .filter((url) => URL_PATTERN.test(url));
    if (urlList.length === 0) continue;

    const needsCredentials = urlList.some((url) => RELAY_PATTERN.test(url));
    if (needsCredentials && !(nonEmptyString(username) && nonEmptyString(credential))) {
      console.warn("A TURN entry in NEXT_PUBLIC_TURN_SERVERS has no username/credential — skipped.");
      continue;
    }

    const server: RTCIceServer = { urls: urlList.length === 1 ? urlList[0]! : urlList };
    if (nonEmptyString(username)) server.username = username;
    if (nonEmptyString(credential)) server.credential = credential;
    servers.push(server);
  }
  return servers;
}

/** Pure builder (no process.env access) so it can be unit-tested. */
export function buildIceServers(env: TurnEnv): RTCIceServer[] {
  const servers: RTCIceServer[] = STUN_ONLY_FALLBACKS.map((url) => ({ urls: url }));

  servers.push(...parseTurnServers(env.turnServers));

  if (
    nonEmptyString(env.turnUrl) &&
    nonEmptyString(env.turnUsername) &&
    nonEmptyString(env.turnCredential)
  ) {
    const urls = env.turnUrl
      .split(",")
      .map((url) => url.trim())
      .filter((url) => URL_PATTERN.test(url));
    if (urls.length > 0) {
      servers.push({ urls, username: env.turnUsername, credential: env.turnCredential });
    }
  }

  return servers;
}

export function getIceServers(): RTCIceServer[] {
  // Each NEXT_PUBLIC_* variable must be referenced literally so Next.js
  // can inline it into the client bundle at build time.
  return buildIceServers({
    turnServers: process.env.NEXT_PUBLIC_TURN_SERVERS,
    turnUrl: process.env.NEXT_PUBLIC_TURN_SERVER_URL,
    turnUsername: process.env.NEXT_PUBLIC_TURN_SERVER_USERNAME,
    turnCredential: process.env.NEXT_PUBLIC_TURN_SERVER_CREDENTIAL,
  });
}

export function getRtcConfig(): RTCConfiguration {
  return {
    iceServers: getIceServers(),
    iceCandidatePoolSize: 4,
  };
}
