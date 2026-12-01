// How two browsers reach each other for co-op. The game only ever sees a `Transport`: an ordered, reliable pipe
// of plain messages. Today there are two: a peer-to-peer link set up through PeerJS's public broker, and a link
// between two tabs of one browser, for trying things without a network. A relay server could be a third.

/** An open link to the other player. Messages arrive whole and in the order they were sent. */
export interface Transport {
  send(msg: unknown): void;
  close(): void;
  onMessage: (msg: unknown) => void;
  onClose: () => void;
}

/** Something that is waiting for a link to open, and can stop waiting. */
export interface Opening {
  close(): void;
}

const PREFIX = 'campfire-crawl-';
/** No 0, O, 1 or I: a code is read out loud and typed in. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export function newCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

/** What the player typed, as a code: upper case, and only characters a code can hold. */
export const tidyCode = (typed: string): string => [...typed.toUpperCase()].filter((c) => CODE_CHARS.includes(c)).join('').slice(0, CODE_LENGTH);

/** `?net=local` in the address links two tabs of this browser instead of going through the network. For development. */
export const LOCAL_LINK = new URLSearchParams(location.search).get('net') === 'local';

// Public STUN servers tell each browser its own address as the internet sees it. There is no relay in this list:
// two networks that cannot reach each other directly will not connect.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
const OPEN_TIMEOUT = 20000;

interface HostEvents {
  /** The room is open and the code can be given out. */
  ready(): void;
  /** A guest's link has opened. */
  peer(t: Transport): void;
  error(msg: string): void;
}

interface JoinEvents {
  open(t: Transport): void;
  error(msg: string): void;
}

// ---------------------------------------------------------------- two tabs of one browser

/** `shared`: the channel is the host's room, used by every guest's link, so closing one link must leave it open. */
function localTransport(bc: BroadcastChannel, me: string, other: string, shared: boolean): Transport {
  const t: Transport = {
    send: (msg) => bc.postMessage({ from: me, to: other, msg }),
    close: () => {
      bc.postMessage({ from: me, to: other, bye: true });
      if (!shared) bc.close();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  window.addEventListener('pagehide', () => bc.postMessage({ from: me, to: other, bye: true }));
  return t;
}

function localHost(code: string, on: HostEvents): Opening {
  const bc = new BroadcastChannel(PREFIX + code);
  const links = new Map<string, Transport>();
  bc.onmessage = (e) => {
    const d = e.data as { from: string; to?: string; hello?: boolean; bye?: boolean; msg?: unknown };
    if (d.hello) {
      links.get(d.from)?.onClose();
      const t = localTransport(bc, 'host', d.from, true);
      links.set(d.from, t);
      bc.postMessage({ from: 'host', to: d.from, hello: true });
      on.peer(t);
      return;
    }
    const t = links.get(d.from);
    if (!t || d.to !== 'host') return;
    if (d.bye) {
      links.delete(d.from);
      t.onClose();
    } else t.onMessage(d.msg);
  };
  setTimeout(on.ready, 0);
  return { close: () => bc.close() };
}

function localJoin(code: string, on: JoinEvents): Opening {
  const bc = new BroadcastChannel(PREFIX + code);
  const me = 'guest-' + Math.random().toString(36).slice(2, 8);
  let t: Transport | null = null;
  bc.onmessage = (e) => {
    const d = e.data as { from: string; to?: string; hello?: boolean; bye?: boolean; msg?: unknown };
    if (d.from !== 'host' || d.to !== me) return;
    if (d.hello) {
      if (!t) on.open((t = localTransport(bc, me, 'host', false)));
    } else if (d.bye) t?.onClose();
    else t?.onMessage(d.msg);
  };
  bc.postMessage({ from: me, hello: true });
  const timer = setTimeout(() => !t && on.error('No game with that code is open in this browser.'), 1500);
  return {
    close: () => {
      clearTimeout(timer);
      if (!t) bc.close();
    },
  };
}

// ---------------------------------------------------------------- peer to peer

type DataConnection = import('peerjs').DataConnection;

/** `done` runs once when the link ends, from either side: the joining side uses it to let go of the broker. */
function peerTransport(c: DataConnection, done: () => void = () => {}): Transport {
  let closed = false;
  // However the link ends, it ends once: the connection is shut, nothing more is delivered, and the game is told.
  const end = (tell: boolean) => {
    if (closed) return;
    closed = true;
    c.close();
    done();
    if (tell) t.onClose();
  };
  const t: Transport = { send: (msg) => !closed && c.open && c.send(msg), close: () => end(false), onMessage: () => {}, onClose: () => {} };
  c.on('data', (d) => !closed && t.onMessage(d));
  c.on('close', () => end(true));
  c.on('error', () => end(true));
  // 'disconnected' can recover by itself, so only a link that has failed or closed is given up on
  c.on('iceStateChanged', (state) => (state === 'failed' || state === 'closed') && end(true));
  return t;
}

function peerProblem(e: { type?: string; message?: string }, hosting: boolean): string {
  switch (e.type) {
    case 'peer-unavailable':
      return 'No game is open with that code. Check the code with the host.';
    case 'unavailable-id':
      return 'That code is already in use. Try opening the room again.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'The matchmaking service could not be reached. Check the internet connection and try again.';
    case 'browser-incompatible':
      return 'This browser cannot make the kind of connection co-op needs.';
    default:
      return `${hosting ? 'The room could not be opened' : 'The connection failed'}${e.message ? `: ${e.message}` : '.'}`;
  }
}

/**
 * Why a link that was offered never opened, as far as the page can tell. Two browsers on one machine or one home
 * network find each other by local names, and the browser can only look those up if the system lets it use the
 * local network. When names were offered and none led anywhere, that is the likely cause.
 */
async function whyNot(c: DataConnection): Promise<string> {
  const direct = 'These two networks could not connect to each other directly. Co-op between them would need a relay server, which this game does not have yet.';
  try {
    const pc = c.peerConnection;
    const offered = (pc?.remoteDescription?.sdp ?? '').split('\n').filter((l) => l.startsWith('a=candidate') && l.includes('.local')).length;
    if (!offered) return direct;
    let resolved = 0;
    (await pc.getStats()).forEach((r) => {
      if (r.type === 'remote-candidate' && r.candidateType === 'host' && r.address) resolved++;
    });
    if (resolved) return direct;
    return 'The other browser was found, but its address on this network could not be looked up. If both players are on the same machine or the same home network, each browser needs permission to use the local network: on a Mac, System Settings, Privacy & Security, Local Network. Turn it on for the browser, restart the browser, and try again.';
  } catch {
    return direct;
  }
}

async function peerHost(code: string, on: HostEvents): Promise<Opening> {
  const { Peer } = await import('peerjs');
  const peer = new Peer(PREFIX + code, { config: ICE });
  peer.on('open', () => on.ready());
  peer.on('connection', (c) => c.on('open', () => on.peer(peerTransport(c))));
  peer.on('error', (e) => on.error(peerProblem(e, true)));
  return { close: () => peer.destroy() };
}

async function peerJoin(code: string, on: JoinEvents): Promise<Opening> {
  const { Peer } = await import('peerjs');
  const peer = new Peer({ config: ICE });
  let done = false;
  let timer = 0;
  const fail = (msg: string) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    on.error(msg);
    peer.destroy();
  };
  peer.on('open', () => {
    const c = peer.connect(PREFIX + code, { reliable: true });
    c.on('open', () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      on.open(peerTransport(c, () => peer.destroy()));
    });
    timer = window.setTimeout(async () => fail(await whyNot(c)), OPEN_TIMEOUT);
  });
  peer.on('error', (e) => fail(peerProblem(e, false)));
  return {
    close: () => {
      clearTimeout(timer);
      done = true;
      peer.destroy();
    },
  };
}

/** Opens a room under a code. `ready` fires when the code can be given out, `peer` each time a guest's link opens. */
export function hostRoom(code: string, on: HostEvents): Promise<Opening> {
  return LOCAL_LINK ? Promise.resolve(localHost(code, on)) : peerHost(code, on);
}

/** Looks for the room with this code and opens a link to it. */
export function joinRoom(code: string, on: JoinEvents): Promise<Opening> {
  return LOCAL_LINK ? Promise.resolve(localJoin(code, on)) : peerJoin(code, on);
}
