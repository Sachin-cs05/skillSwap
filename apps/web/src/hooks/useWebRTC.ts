import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from '../context/SocketContext.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import type { CallSessionDto, WebRtcSignalPayload, IceServerConfig } from '@skillswap/shared';
import { apiService } from '../services/api.js';

interface UseWebRTCOptions {
  callSession: CallSessionDto;
  isCaller: boolean;
  onCallEnded?: () => void;
}

function logWebRtc(event: string, meta?: Record<string, string | number | boolean>): void {
  if (typeof console !== 'undefined' && typeof console.debug === 'function') {
    console.debug(`[WebRTC] ${event}`, meta ?? {});
  }
}

export function useWebRTC({ callSession, isCaller, onCallEnded }: UseWebRTCOptions) {
  const { socket } = useSocket();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState<boolean>(callSession.type === 'AUDIO');
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);
  const [connectionState, setConnectionState] = useState<string>('connecting');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [pcReady, setPcReady] = useState<boolean>(false);

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);
  const pendingOfferRef = useRef<WebRtcSignalPayload | null>(null);
  const makingOfferRef = useRef<boolean>(false);
  const hasSentInitialOfferRef = useRef<boolean>(false);

  const socketRef = useRef(socket);
  socketRef.current = socket;

  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;

  const targetUserId = isCaller ? callSession.receiverId : callSession.callerId;
  const isPolite = !isCaller;

  // Cleanup media tracks and peer connection
  const cleanup = useCallback(() => {
    logWebRtc('cleanup', { callId: callSession.id });
    iceCandidatesQueue.current = [];
    pendingOfferRef.current = null;
    makingOfferRef.current = false;
    hasSentInitialOfferRef.current = false;
    setPcReady(false);

    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setIsScreenSharing(false);
  }, [callSession.id]);

  const applyRemoteOffer = useCallback(
    async (pc: RTCPeerConnection, payload: WebRtcSignalPayload) => {
      if (!payload.sdp) return;

      const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (offerCollision && !isPolite) {
        logWebRtc('offer-collision-ignored', { callId: callSession.id });
        return;
      }

      if (offerCollision && isPolite) {
        await pc.setLocalDescription({ type: 'rollback' });
      }
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      logWebRtc('remote-offer-applied', { callId: callSession.id });

      while (iceCandidatesQueue.current.length > 0) {
        const candidate = iceCandidatesQueue.current.shift();
        if (candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // Ignore stale candidate
          }
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      if (socketRef.current) {
        socketRef.current.emit(SOCKET_EVENTS.CALL_ANSWER, {
          callId: callSession.id,
          senderId: isCaller ? callSession.callerId : callSession.receiverId,
          receiverId: targetUserId,
          sdp: pc.localDescription ?? answer,
        });
        logWebRtc('answer-sent', { callId: callSession.id });
      }
    },
    [callSession.id, callSession.callerId, callSession.receiverId, isCaller, isPolite, targetUserId]
  );

  // Initialize media + ICE config + RTCPeerConnection once per active call
  useEffect(() => {
    let isCancelled = false;

    async function initializeConnection() {
      try {
        setPermissionError(null);
        setConnectionState('connecting');
        logWebRtc('init-start', {
          callId: callSession.id,
          type: callSession.type,
          role: isCaller ? 'caller' : 'callee',
        });

        // 1. Get ICE servers from backend (single-flight + cached + bounded 429 retry)
        let iceServers: IceServerConfig[] = [{ urls: 'stun:stun.l.google.com:19302' }];
        const configRes = await apiService.calls.getIceConfig();
        if (isCancelled) return;

        if (configRes.data?.iceServers && configRes.data.iceServers.length > 0) {
          iceServers = configRes.data.iceServers;
          logWebRtc('ice-config-ready', {
            callId: callSession.id,
            serverCount: iceServers.length,
          });
        } else if (configRes.status === 429) {
          logWebRtc('ice-config-rate-limited', { callId: callSession.id, status: 429 });
          setConnectionState('failed');
          setPermissionError(
            'Call server is temporarily busy (rate limit). Please wait a moment and try again.'
          );
          return;
        } else {
          logWebRtc('ice-config-fallback', {
            callId: callSession.id,
            status: configRes.status,
          });
        }

        // 2. Request user media (audio/video)
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: callSession.type === 'VIDEO',
          });
        } catch {
          if (callSession.type === 'VIDEO') {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              if (!isCancelled) {
                setIsVideoDisabled(true);
                setPermissionError('Camera permission denied or unavailable. Continuing with audio only.');
              }
            } catch {
              if (!isCancelled) {
                setConnectionState('failed');
                setPermissionError('Microphone permission denied or device unavailable.');
              }
              return;
            }
          } else {
            if (!isCancelled) {
              setConnectionState('failed');
              setPermissionError('Microphone permission denied or device unavailable.');
            }
            return;
          }
        }

        if (isCancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        logWebRtc('media-acquired', {
          callId: callSession.id,
          audioTracks: stream.getAudioTracks().length,
          videoTracks: stream.getVideoTracks().length,
        });

        localStreamRef.current = stream;
        setLocalStream(stream);

        // 3. Create RTCPeerConnection
        const pc = new RTCPeerConnection({
          iceServers: iceServers as RTCIceServer[],
        });
        peerConnectionRef.current = pc;
        logWebRtc('pc-created', { callId: callSession.id });

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        pc.ontrack = (event) => {
          if (isCancelled) return;
          logWebRtc('remote-track', { callId: callSession.id, kind: event.track.kind });
          if (event.streams && event.streams[0]) {
            setRemoteStream(event.streams[0]);
          } else {
            const inboundStream = new MediaStream();
            inboundStream.addTrack(event.track);
            setRemoteStream(inboundStream);
          }
        };

        pc.onconnectionstatechange = () => {
          if (isCancelled) return;
          logWebRtc('connection-state', {
            callId: callSession.id,
            state: pc.connectionState,
          });
          if (pc.connectionState === 'disconnected') {
            setConnectionState('reconnecting');
            if (isCaller && typeof pc.restartIce === 'function') {
              try {
                pc.restartIce();
              } catch {
                // Ignore if closed
              }
            }
            return;
          }
          setConnectionState(pc.connectionState);
          if (pc.connectionState === 'failed') {
            setPermissionError('Peer connection failed. Please check your network and try again.');
          } else if (pc.connectionState === 'closed') {
            onCallEndedRef.current?.();
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate && socketRef.current) {
            socketRef.current.emit(SOCKET_EVENTS.CALL_ICE_CANDIDATE, {
              callId: callSession.id,
              senderId: isCaller ? callSession.callerId : callSession.receiverId,
              receiverId: targetUserId,
              candidate: event.candidate.toJSON(),
            });
          }
        };

        // Process any SDP offer that arrived while media/ICE was initializing
        if (pendingOfferRef.current) {
          const queuedOffer = pendingOfferRef.current;
          pendingOfferRef.current = null;
          await applyRemoteOffer(pc, queuedOffer);
        }

        if (!isCancelled) {
          setPcReady(true);
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          setConnectionState('failed');
          setPermissionError(
            err instanceof Error ? err.message : 'Failed to initialize WebRTC call connection.'
          );
        }
      }
    }

    initializeConnection();

    return () => {
      isCancelled = true;
      cleanup();
    };
  }, [callSession.id, callSession.type, callSession.callerId, callSession.receiverId, isCaller, targetUserId, cleanup, applyRemoteOffer]);

  // Caller sends initial SDP offer only after peer connection is ready AND call is accepted
  useEffect(() => {
    if (
      !pcReady ||
      !isCaller ||
      callSession.status !== 'ACCEPTED' ||
      hasSentInitialOfferRef.current ||
      !peerConnectionRef.current
    ) {
      return;
    }

    const pc = peerConnectionRef.current;
    let cancelled = false;

    async function sendInitialOffer() {
      hasSentInitialOfferRef.current = true;
      makingOfferRef.current = true;
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: callSession.type === 'VIDEO',
        });
        if (cancelled) return;
        await pc.setLocalDescription(offer);

        if (socketRef.current && pc.localDescription) {
          socketRef.current.emit(SOCKET_EVENTS.CALL_OFFER, {
            callId: callSession.id,
            senderId: callSession.callerId,
            receiverId: targetUserId,
            sdp: pc.localDescription,
          });
          logWebRtc('offer-sent', { callId: callSession.id });
        }
      } catch (err: unknown) {
        if (!cancelled) {
          hasSentInitialOfferRef.current = false;
          setConnectionState('failed');
          setPermissionError(
            err instanceof Error ? err.message : 'Failed to create WebRTC call offer.'
          );
        }
      } finally {
        makingOfferRef.current = false;
      }
    }

    sendInitialOffer();

    return () => {
      cancelled = true;
    };
  }, [pcReady, isCaller, callSession.status, callSession.id, callSession.type, callSession.callerId, targetUserId]);

  // Handle Socket Signaling Events (Offer, Answer, ICE Candidates)
  useEffect(() => {
    if (!socket) return;

    const handleRemoteOffer = async (payload: WebRtcSignalPayload) => {
      if (payload.callId !== callSession.id || !payload.sdp) return;

      const pc = peerConnectionRef.current;
      if (!pc) {
        logWebRtc('offer-queued-before-pc', { callId: callSession.id });
        pendingOfferRef.current = payload;
        return;
      }

      try {
        await applyRemoteOffer(pc, payload);
      } catch (err: unknown) {
        setConnectionState('failed');
        setPermissionError(
          err instanceof Error ? err.message : 'Failed to handle incoming call offer.'
        );
      }
    };

    const handleRemoteAnswer = async (payload: WebRtcSignalPayload) => {
      if (payload.callId !== callSession.id || !peerConnectionRef.current || !payload.sdp) return;

      const pc = peerConnectionRef.current;
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      logWebRtc('remote-answer-applied', { callId: callSession.id });

      while (iceCandidatesQueue.current.length > 0) {
        const candidate = iceCandidatesQueue.current.shift();
        if (candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // Ignore stale candidate
          }
        }
      }
    };

    const handleRemoteIceCandidate = async (payload: WebRtcSignalPayload) => {
      if (payload.callId !== callSession.id || !payload.candidate) return;

      const pc = peerConnectionRef.current;
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } catch {
          // Ignore candidate errors
        }
      } else {
        iceCandidatesQueue.current.push(payload.candidate);
      }
    };

    socket.on(SOCKET_EVENTS.CALL_OFFER, handleRemoteOffer);
    socket.on(SOCKET_EVENTS.CALL_ANSWER, handleRemoteAnswer);
    socket.on(SOCKET_EVENTS.CALL_ICE_CANDIDATE, handleRemoteIceCandidate);

    return () => {
      socket.off(SOCKET_EVENTS.CALL_OFFER, handleRemoteOffer);
      socket.off(SOCKET_EVENTS.CALL_ANSWER, handleRemoteAnswer);
      socket.off(SOCKET_EVENTS.CALL_ICE_CANDIDATE, handleRemoteIceCandidate);
    };
  }, [socket, callSession.id, applyRemoteOffer]);

  // Audio Toggle
  const toggleAudio = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioMuted(!audioTrack.enabled);
      }
    }
  }, []);

  // Video Toggle (supports acquiring camera on demand after audio-only fallback)
  const toggleVideo = useCallback(async () => {
    if (!localStreamRef.current) return;
    const videoTrack = localStreamRef.current.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsVideoDisabled(!videoTrack.enabled);
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;
      localStreamRef.current.addTrack(newTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setIsVideoDisabled(false);

      const pc = peerConnectionRef.current;
      if (pc && socketRef.current) {
        pc.addTrack(newTrack, localStreamRef.current);
        makingOfferRef.current = true;
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current.emit(SOCKET_EVENTS.CALL_OFFER, {
            callId: callSession.id,
            senderId: isCaller ? callSession.callerId : callSession.receiverId,
            receiverId: targetUserId,
            sdp: pc.localDescription ?? offer,
          });
        } finally {
          makingOfferRef.current = false;
        }
      }
    } catch {
      setPermissionError('Camera permission denied or device unavailable.');
    }
  }, [callSession.id, callSession.callerId, callSession.receiverId, isCaller, targetUserId]);

  // Screen Share Toggle
  const toggleScreenShare = useCallback(async () => {
    const pc = peerConnectionRef.current;
    if (!pc) return;

    if (isScreenSharing) {
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }

      if (localStreamRef.current) {
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender && videoTrack) {
          sender.replaceTrack(videoTrack);
        }
      }
      setIsScreenSharing(false);
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrackRef.current = screenTrack;

        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(screenTrack);
        }

        screenTrack.onended = () => {
          if (localStreamRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (sender && videoTrack) {
              sender.replaceTrack(videoTrack);
            }
          }
          setIsScreenSharing(false);
          screenTrackRef.current = null;
        };

        setIsScreenSharing(true);
      } catch {
        // User cancelled display media prompt
      }
    }
  }, [isScreenSharing]);

  return {
    localStream,
    remoteStream,
    isAudioMuted,
    isVideoDisabled,
    isScreenSharing,
    connectionState,
    permissionError,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    cleanup,
  };
}
