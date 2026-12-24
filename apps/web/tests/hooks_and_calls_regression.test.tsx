import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';

const mockUseAuth = vi.fn();
const mockUseSocket = vi.fn();
const mockUseWebRTC = vi.fn();
const mockGetSessionById = vi.fn();
const mockGetSessionResources = vi.fn();

vi.mock('../src/context/AuthContext.js', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../src/context/SocketContext.js', () => ({
  useSocket: () => mockUseSocket(),
}));

vi.mock('../src/hooks/useWebRTC.js', () => ({
  useWebRTC: (opts: unknown) => mockUseWebRTC(opts),
}));

vi.mock('../src/services/api.js', async () => {
  const actual = await vi.importActual<typeof import('../src/services/api.js')>('../src/services/api.js');
  return {
    ...actual,
    apiService: {
      ...actual.apiService,
      sessions: {
        ...actual.apiService.sessions,
        getById: (...args: unknown[]) => mockGetSessionById(...args),
      },
      resources: {
        ...actual.apiService.resources,
        getSessionResources: (...args: unknown[]) => mockGetSessionResources(...args),
      },
    },
  };
});

import { CallModal } from '../src/components/calls/CallModal.js';
import { SessionDetailPage } from '../src/pages/sessions/SessionDetailPage.js';
import { ErrorBoundary } from '../src/components/ui/ErrorBoundary.js';

describe('React Hooks #310 & Call Lifecycle Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
    });
    mockUseSocket.mockReturnValue({
      activeCall: null,
      endCall: vi.fn(),
    });
    mockUseWebRTC.mockReturnValue({
      localStream: null,
      remoteStream: null,
      isAudioMuted: false,
      isVideoDisabled: false,
      isScreenSharing: false,
      connectionState: 'connecting',
      permissionError: null,
      toggleAudio: vi.fn(),
      toggleVideo: vi.fn(),
      toggleScreenShare: vi.fn(),
    });
  });

  it('SessionDetailPage declares all hooks before any conditional early return', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/sessions/SessionDetailPage.tsx'),
      'utf8'
    );
    const firstEarlyReturn = source.indexOf('if (loading)');
    expect(firstEarlyReturn).toBeGreaterThan(-1);
    const afterEarlyReturn = source.slice(firstEarlyReturn);
    // No useState / useEffect / useRef / useCallback / useMemo after loading guard
    expect(afterEarlyReturn).not.toMatch(/\buse(State|Effect|Ref|Callback|Memo)\s*\(/);
  });

  it('SessionDetailPage renders initial loading state cleanly', () => {
    mockGetSessionById.mockReturnValue(new Promise(() => {}));
    mockGetSessionResources.mockReturnValue(new Promise(() => {}));

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/sessions/sess-1']}>
        <Routes>
          <Route path="/sessions/:sessionId" element={<SessionDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('Loading session details...');
  });

  it('CallModal renders nothing when activeCall is null without invoking useWebRTC conditionally inside the same component', () => {
    mockUseSocket.mockReturnValue({
      activeCall: null,
      endCall: vi.fn(),
    });

    const html = renderToStaticMarkup(<CallModal />);
    expect(html).toBe('');
    expect(mockUseWebRTC).not.toHaveBeenCalled();

    const callModalSource = fs.readFileSync(
      path.resolve(__dirname, '../src/components/calls/CallModal.tsx'),
      'utf8'
    );
    // CallModal must delegate to ActiveCallModal after the null guard so hooks never run conditionally
    expect(callModalSource).toContain('<ActiveCallModal');
    expect(callModalSource).toContain('key={activeCall.id}');
  });

  it('CallModal renders outgoing video call, connected controls, permission error, and failure states', () => {
    const outgoingCall = {
      id: 'call-1',
      callerId: 'user-1',
      callerName: 'Alice',
      receiverId: 'user-2',
      receiverName: 'Bob',
      type: 'VIDEO' as const,
      status: 'ringing' as const,
    };

    // 1. Outgoing call ringing
    mockUseSocket.mockReturnValue({ activeCall: outgoingCall, endCall: vi.fn() });
    mockUseWebRTC.mockReturnValue({
      localStream: null,
      remoteStream: null,
      isAudioMuted: false,
      isVideoDisabled: false,
      isScreenSharing: false,
      connectionState: 'connecting',
      permissionError: null,
      toggleAudio: vi.fn(),
      toggleVideo: vi.fn(),
      toggleScreenShare: vi.fn(),
    });

    const ringingHtml = renderToStaticMarkup(<CallModal />);
    expect(ringingHtml).toContain('Bob');
    expect(ringingHtml).toContain('connecting');
    expect(ringingHtml).toContain('VIDEO Call');

    // 2. Connected state with audio muted & video disabled
    mockUseWebRTC.mockReturnValue({
      localStream: null,
      remoteStream: null,
      isAudioMuted: true,
      isVideoDisabled: true,
      isScreenSharing: false,
      connectionState: 'connected',
      permissionError: null,
      toggleAudio: vi.fn(),
      toggleVideo: vi.fn(),
      toggleScreenShare: vi.fn(),
    });

    const connectedHtml = renderToStaticMarkup(<CallModal />);
    expect(connectedHtml).toContain('connected');
    expect(connectedHtml).toContain('Unmute');
    expect(connectedHtml).toContain('Turn camera on');

    // 3. Permission denied banner
    mockUseWebRTC.mockReturnValue({
      localStream: null,
      remoteStream: null,
      isAudioMuted: false,
      isVideoDisabled: true,
      isScreenSharing: false,
      connectionState: 'connected',
      permissionError: 'Camera permission was denied. Continuing with audio only.',
      toggleAudio: vi.fn(),
      toggleVideo: vi.fn(),
      toggleScreenShare: vi.fn(),
    });

    const permHtml = renderToStaticMarkup(<CallModal />);
    expect(permHtml).toContain('Camera permission was denied. Continuing with audio only.');

    // 4. Connection failure / incoming call transition
    const incomingCall = {
      id: 'call-2',
      callerId: 'user-3',
      callerName: 'Carol',
      receiverId: 'user-1',
      receiverName: 'Alice',
      type: 'AUDIO' as const,
      status: 'active' as const,
    };
    mockUseSocket.mockReturnValue({ activeCall: incomingCall, endCall: vi.fn() });
    mockUseWebRTC.mockReturnValue({
      localStream: null,
      remoteStream: null,
      isAudioMuted: false,
      isVideoDisabled: true,
      isScreenSharing: false,
      connectionState: 'failed',
      permissionError: null,
      toggleAudio: vi.fn(),
      toggleVideo: vi.fn(),
      toggleScreenShare: vi.fn(),
    });

    const failedHtml = renderToStaticMarkup(<CallModal />);
    expect(failedHtml).toContain('Carol');
    expect(failedHtml).toContain('failed');
    expect(failedHtml).toContain('AUDIO Call');
  });

  it('ErrorBoundary renders branded SkillSwap fallback without exposing stack traces and supports reset', () => {
    const normalHtml = renderToStaticMarkup(
      <MemoryRouter>
        <ErrorBoundary>
          <div>Healthy content</div>
        </ErrorBoundary>
      </MemoryRouter>
    );
    expect(normalHtml).toContain('Healthy content');

    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });

    const onReset = vi.fn();
    const boundary = new ErrorBoundary({
      children: React.createElement('div', null, 'Recovered'),
      onReset,
    });
    boundary.state = { hasError: true };
    const fallbackElement = boundary.render();
    const fallbackHtml = renderToStaticMarkup(
      <MemoryRouter>{fallbackElement}</MemoryRouter>
    );

    expect(fallbackHtml).toContain('SkillSwap');
    expect(fallbackHtml).toContain('Something went wrong');
    expect(fallbackHtml).toContain('Try Again');
    expect(fallbackHtml).toContain('Back to Dashboard');
    expect(fallbackHtml).not.toContain('Error:');
    expect(fallbackHtml).not.toContain('at ');
  });

  it('ESLint configuration enforces react-hooks/rules-of-hooks as error', () => {
    const eslintConfig = fs.readFileSync(
      path.resolve(__dirname, '../../../eslint.config.mjs'),
      'utf8'
    );
    expect(eslintConfig).toContain("'react-hooks/rules-of-hooks': 'error'");
  });
});
