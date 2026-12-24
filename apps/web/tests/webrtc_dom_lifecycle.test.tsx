// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SOCKET_EVENTS, type CallSessionDto, type WebRtcSignalPayload } from '@skillswap/shared';
import { callsApi, clearIceConfigCache } from '../src/services/api/realtime.api.js';
import { CallModal } from '../src/components/calls/CallModal.js';

// Enable React 18 act() environment flag for JSDOM
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

type SocketHandler = (payload: WebRtcSignalPayload) => void;

class MockMediaStreamTrack {
  kind: 'audio' | 'video';
  enabled = true;
  stopped = false;
  onended: (() => void) | null = null;
  constructor(kind: 'audio' | 'video') {
    this.kind = kind;
  }
  stop() {
    this.stopped = true;
  }
}

class MockMediaStream {
  private tracks: MockMediaStreamTrack[];
  constructor(tracks: MockMediaStreamTrack[] = []) {
    this.tracks = tracks;
  }
  getTracks() {
    return [...this.tracks];
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === 'audio');
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === 'video');
  }
  addTrack(track: MockMediaStreamTrack) {
    this.tracks.push(track);
  }
}

class MockSocket {
  private listeners = new Map<string, Set<SocketHandler>>();
  peer?: MockSocket;

  on(event: string, handler: SocketHandler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
  }

  off(event: string, handler: SocketHandler) {
    this.listeners.get(event)?.delete(handler);
  }

  emit(event: string, payload: WebRtcSignalPayload) {
    const peerListeners = this.peer?.listeners.get(event);
    if (peerListeners) {
      for (const fn of peerListeners) {
        queueMicrotask(() => fn(payload));
      }
    }
  }
}

const mockSocketState = new Map<string, { socket: MockSocket | null; activeCall: CallSessionDto | null; endCall: (id: string) => void }>();
let currentMockKey = 'default';

vi.mock('../src/context/AuthContext.js', () => ({
  useAuth: () => ({
    user: { id: currentMockKey === 'callee' ? 'user-2' : 'user-1', name: currentMockKey === 'callee' ? 'Bob' : 'Alice' },
  }),
}));

vi.mock('../src/context/SocketContext.js', () => ({
  useSocket: () => {
    const state = mockSocketState.get(currentMockKey);
    if (!state) {
      return { socket: null, activeCall: null, endCall: vi.fn() };
    }
    return state;
  },
}));

function installMockWebRtcGlobals() {
  const createdPCs: MockRTCPeerConnection[] = [];
  const createdStreams: MockMediaStream[] = [];
  let getUserMediaCalls = 0;

  class MockRTCSessionDescription {
    type: RTCSdpType;
    sdp: string;
    constructor(init: RTCSessionDescriptionInit) {
      this.type = init.type;
      this.sdp = init.sdp ?? '';
    }
  }

  class MockRTCIceCandidate {
    candidate: string;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    constructor(init: RTCIceCandidateInit) {
      this.candidate = init.candidate ?? 'candidate:1 1 udp 2122260223 192.0.2.1 54321 typ host';
      this.sdpMid = init.sdpMid ?? '0';
      this.sdpMLineIndex = init.sdpMLineIndex ?? 0;
    }
    toJSON() {
      return {
        candidate: this.candidate,
        sdpMid: this.sdpMid,
        sdpMLineIndex: this.sdpMLineIndex,
      };
    }
  }

  class MockRTCPeerConnection {
    signalingState: RTCSignalingState = 'stable';
    connectionState: RTCPeerConnectionState = 'new';
    localDescription: RTCSessionDescriptionInit | null = null;
    remoteDescription: RTCSessionDescriptionInit | null = null;
    ontrack: ((ev: { track: MockMediaStreamTrack; streams: MockMediaStream[] }) => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    onicecandidate: ((ev: { candidate: MockRTCIceCandidate | null }) => void) | null = null;
    closed = false;
    addedTracks: MockMediaStreamTrack[] = [];
    addedIceCandidates: RTCIceCandidateInit[] = [];

    constructor() {
      createdPCs.push(this);
    }

    addTrack(track: MockMediaStreamTrack) {
      this.addedTracks.push(track);
    }

    getSenders() {
      return this.addedTracks.map((track) => ({
        track,
        replaceTrack: vi.fn(),
      }));
    }

    async createOffer() {
      return { type: 'offer' as const, sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n' };
    }

    async createAnswer() {
      return { type: 'answer' as const, sdp: 'v=0\r\no=- 2 1 IN IP4 127.0.0.1\r\n' };
    }

    async setLocalDescription(desc: RTCSessionDescriptionInit) {
      this.localDescription = desc;
      if (desc.type === 'offer') {
        this.signalingState = 'have-local-offer';
      } else {
        this.signalingState = 'stable';
      }
      queueMicrotask(() => {
        if (!this.closed) {
          this.onicecandidate?.({
            candidate: new MockRTCIceCandidate({}),
          });
          if (this.remoteDescription && this.connectionState !== 'connected') {
            this.connectionState = 'connected';
            this.onconnectionstatechange?.();
            const remoteStream = new MockMediaStream([
              new MockMediaStreamTrack('audio'),
              new MockMediaStreamTrack('video'),
            ]);
            this.ontrack?.({ track: remoteStream.getVideoTracks()[0], streams: [remoteStream] });
          }
        }
      });
    }

    async setRemoteDescription(desc: RTCSessionDescriptionInit) {
      this.remoteDescription = desc;
      if (desc.type === 'offer') {
        this.signalingState = 'have-remote-offer';
      } else {
        this.signalingState = 'stable';
      }
    }

    async addIceCandidate(candidate: RTCIceCandidateInit) {
      this.addedIceCandidates.push(candidate);
      if (this.remoteDescription && this.localDescription && this.connectionState !== 'connected') {
        this.connectionState = 'connected';
        this.onconnectionstatechange?.();
        const remoteStream = new MockMediaStream([
          new MockMediaStreamTrack('audio'),
          new MockMediaStreamTrack('video'),
        ]);
        this.ontrack?.({ track: remoteStream.getVideoTracks()[0], streams: [remoteStream] });
      }
    }

    close() {
      this.closed = true;
      this.connectionState = 'closed';
    }
  }

  Object.defineProperty(globalThis, 'MediaStream', {
    value: MockMediaStream,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'RTCPeerConnection', {
    value: MockRTCPeerConnection,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'RTCSessionDescription', {
    value: MockRTCSessionDescription,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'RTCIceCandidate', {
    value: MockRTCIceCandidate,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      getUserMedia: vi.fn(async ({ audio, video }: { audio?: boolean; video?: boolean }) => {
        getUserMediaCalls += 1;
        const tracks: MockMediaStreamTrack[] = [];
        if (audio) tracks.push(new MockMediaStreamTrack('audio'));
        if (video) tracks.push(new MockMediaStreamTrack('video'));
        const stream = new MockMediaStream(tracks);
        createdStreams.push(stream);
        return stream;
      }),
    },
    configurable: true,
  });

  return {
    createdPCs,
    createdStreams,
    getUserMediaCalls: () => getUserMediaCalls,
  };
}

async function flushAsync(ticks = 6) {
  for (let i = 0; i < ticks; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

describe('WebRTC Initialization Storm & DOM Call Lifecycle Regression Suite', () => {
  const roots: Root[] = [];

  beforeEach(() => {
    vi.restoreAllMocks();
    clearIceConfigCache();
    mockSocketState.clear();
    currentMockKey = 'default';
  });

  afterEach(async () => {
    for (const root of roots) {
      await act(async () => {
        root.unmount();
      });
    }
    roots.length = 0;
    document.body.innerHTML = '';
  });

  it('deduplicates concurrent GET /api/calls/config requests and caches within TTL', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const results = await Promise.all([
      callsApi.getIceConfig(),
      callsApi.getIceConfig(),
      callsApi.getIceConfig(),
      callsApi.getIceConfig(),
      callsApi.getIceConfig(),
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    for (const res of results) {
      expect(res.status).toBe(200);
      expect(res.data?.iceServers).toHaveLength(1);
    }

    // Subsequent call within TTL uses cache (0 extra HTTP requests)
    const cachedRes = await callsApi.getIceConfig();
    expect(cachedRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('handles HTTP 429 with bounded Retry-After backoff without infinite looping', async () => {
    let calls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(
          JSON.stringify({ success: false, error: { message: 'Too many requests' } }),
          {
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '0' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const recovered = await callsApi.getIceConfig();
    expect(calls).toBe(2);
    expect(recovered.status).toBe(200);

    // Persistent 429 stops after max 2 retries (3 attempts total)
    clearIceConfigCache();
    let persistentCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      persistentCalls += 1;
      return new Response(
        JSON.stringify({ success: false, error: { message: 'Rate limited' } }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '0' },
        }
      );
    });

    const failed = await callsApi.getIceConfig();
    expect(persistentCalls).toBe(3);
    expect(failed.status).toBe(429);
    expect(failed.data).toBeNull();
  });

  it('does not storm /api/calls/config or tear down RTCPeerConnection across parent re-renders', async () => {
    const env = installMockWebRtcGlobals();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const socket = new MockSocket();
    const call: CallSessionDto = {
      id: 'call-storm-1',
      callerId: 'user-1',
      callerName: 'Alice',
      callerAvatar: null,
      receiverId: 'user-2',
      receiverName: 'Bob',
      receiverAvatar: null,
      type: 'VIDEO',
      status: 'INITIATED',
      startedAt: null,
      endedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockSocketState.set('default', { socket, activeCall: call, endCall: vi.fn() });

    let triggerRerender: (() => void) | null = null;
    const Host: React.FC = () => {
      const [, setTick] = useState(0);
      triggerRerender = () => setTick((t) => t + 1);
      return <CallModal />;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    await act(async () => {
      root.render(<Host />);
    });
    await flushAsync();

    // Trigger 5 unrelated parent re-renders
    for (let i = 0; i < 5; i++) {
      await act(async () => {
        triggerRerender?.();
      });
    }
    await flushAsync();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(env.getUserMediaCalls()).toBe(1);
    expect(env.createdPCs).toHaveLength(1);
    expect(env.createdPCs[0].closed).toBe(false);
    expect(container.textContent).not.toContain('Camera off');
    expect(container.textContent).toContain('Ringing...');

    const localVideo = container.querySelector('video') as HTMLVideoElement | null;
    expect(localVideo).not.toBeNull();
    expect(localVideo?.muted).toBe(true);
    expect(localVideo?.srcObject).toBe(env.createdStreams[0]);
  });

  it('completes two-peer SDP/ICE negotiation, renders remote video, toggles controls, and handles consecutive calls', async () => {
    const env = installMockWebRtcGlobals();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const callerSocket = new MockSocket();
    const calleeSocket = new MockSocket();
    callerSocket.peer = calleeSocket;
    calleeSocket.peer = callerSocket;

    const baseCall: CallSessionDto = {
      id: 'call-two-peer-1',
      callerId: 'user-1',
      callerName: 'Alice',
      callerAvatar: null,
      receiverId: 'user-2',
      receiverName: 'Bob',
      receiverAvatar: null,
      type: 'VIDEO',
      status: 'INITIATED',
      startedAt: null,
      endedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const callerContainer = document.createElement('div');
    const calleeContainer = document.createElement('div');
    document.body.appendChild(callerContainer);
    document.body.appendChild(calleeContainer);

    const callerRoot = createRoot(callerContainer);
    const calleeRoot = createRoot(calleeContainer);
    roots.push(callerRoot, calleeRoot);

    // 1. Caller initiates call (INITIATED)
    mockSocketState.set('caller', { socket: callerSocket, activeCall: baseCall, endCall: vi.fn() });
    currentMockKey = 'caller';
    await act(async () => {
      callerRoot.render(<CallModal />);
    });
    await flushAsync();

    // 2. Callee accepts call (ACCEPTED), Caller transitions to ACCEPTED
    const acceptedCall: CallSessionDto = { ...baseCall, status: 'ACCEPTED' };
    mockSocketState.set('callee', { socket: calleeSocket, activeCall: acceptedCall, endCall: vi.fn() });
    mockSocketState.set('caller', { socket: callerSocket, activeCall: acceptedCall, endCall: vi.fn() });

    currentMockKey = 'callee';
    await act(async () => {
      calleeRoot.render(<CallModal />);
    });
    currentMockKey = 'caller';
    await act(async () => {
      callerRoot.render(<CallModal />);
    });

    await flushAsync(10);

    expect(env.createdPCs).toHaveLength(2);
    expect(env.createdPCs[0].connectionState).toBe('connected');
    expect(env.createdPCs[1].connectionState).toBe('connected');
    expect(callerContainer.textContent).toContain('connected');
    expect(calleeContainer.textContent).toContain('connected');

    // Toggle mic on caller
    const muteBtn = callerContainer.querySelector('button[title="Mute microphone"]') as HTMLButtonElement | null;
    expect(muteBtn).not.toBeNull();
    await act(async () => {
      muteBtn?.click();
    });
    expect(env.createdStreams[0].getAudioTracks()[0].enabled).toBe(false);

    // 3. Consecutive call cleans up previous call PC/tracks
    const secondCall: CallSessionDto = { ...acceptedCall, id: 'call-two-peer-2' };
    mockSocketState.set('caller', { socket: callerSocket, activeCall: secondCall, endCall: vi.fn() });
    currentMockKey = 'caller';
    await act(async () => {
      callerRoot.render(<CallModal />);
    });
    await flushAsync();

    expect(env.createdPCs[0].closed).toBe(true);
    expect(env.createdStreams[0].getAudioTracks()[0].stopped).toBe(true);
  });

  it('surfaces meaningful rate-limit error instead of hanging on Connecting', async () => {
    installMockWebRtcGlobals();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({ success: false, error: { message: 'Too many requests' } }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '0' },
        }
      )
    );

    const socket = new MockSocket();
    const call: CallSessionDto = {
      id: 'call-429-1',
      callerId: 'user-1',
      callerName: 'Alice',
      callerAvatar: null,
      receiverId: 'user-2',
      receiverName: 'Bob',
      receiverAvatar: null,
      type: 'VIDEO',
      status: 'ACCEPTED',
      startedAt: null,
      endedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockSocketState.set('default', { socket, activeCall: call, endCall: vi.fn() });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    await act(async () => {
      root.render(<CallModal />);
    });
    // Wait past 2 bounded 250ms 429 retries (~500ms total)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    await flushAsync();

    expect(container.textContent).toContain('Connection failed');
    expect(container.textContent).toContain('rate limit');
  });
});
