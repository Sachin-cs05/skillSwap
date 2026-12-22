import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  PhoneCall,
  AlertCircle,
  Users,
} from 'lucide-react';
import { SOCKET_EVENTS } from '@skillswap/shared';
import type {
  StudyRoomParticipantDto,
  RoomMediaParticipantDto,
  IceServerConfig,
} from '@skillswap/shared';
import { useSocket } from '../../context/SocketContext.js';
import { apiService } from '../../services/api.js';
import { Avatar, Badge, Button } from '../ui/index.js';

interface StudyRoomCallPanelProps {
  roomId: string;
  participants: StudyRoomParticipantDto[];
  currentUserId: string;
}

interface RoomSignalPayload {
  roomId: string;
  senderId: string;
  signal: {
    type: 'offer' | 'answer' | 'ice-candidate';
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  };
}

const RemoteMediaTile: React.FC<{
  participant: RoomMediaParticipantDto;
  stream?: MediaStream;
  connectionState: string;
}> = ({ participant, stream, connectionState }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = stream || null;
    }
  }, [stream]);

  const hasLiveVideo =
    participant.videoEnabled &&
    Boolean(stream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));

  return (
    <div
      className="relative rounded-lg border border-border bg-surface-hover overflow-hidden aspect-video flex flex-col items-center justify-center p-2"
      data-testid={`remote-media-tile-${participant.userId}`}
    >
      <audio ref={audioRef} autoPlay playsInline />
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover rounded"
        />
      ) : (
        <div className="flex flex-col items-center gap-1.5">
          <Avatar src={participant.avatarUrl} name={participant.fullName} size="md" />
          <span className="text-xs font-medium text-foreground truncate max-w-[140px]">
            {participant.fullName}
          </span>
        </div>
      )}

      <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
        <span className="px-1.5 py-0.5 rounded bg-background/85 text-[10px] font-medium text-foreground truncate">
          {participant.fullName}
        </span>
        <div className="flex items-center gap-1">
          {!participant.audioEnabled && (
            <span className="p-1 rounded bg-error/90 text-white" title="Microphone muted">
              <MicOff className="w-2.5 h-2.5" />
            </span>
          )}
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
              connectionState === 'connected'
                ? 'bg-success/90 text-white'
                : connectionState === 'failed'
                  ? 'bg-error/90 text-white'
                  : 'bg-background/85 text-foreground-muted'
            }`}
          >
            {connectionState === 'connected'
              ? 'Connected'
              : connectionState === 'reconnecting' || connectionState === 'disconnected'
                ? 'Reconnecting'
                : connectionState === 'failed'
                  ? 'Failed'
                  : 'Connecting'}
          </span>
        </div>
      </div>
    </div>
  );
};

export const StudyRoomCallPanel: React.FC<StudyRoomCallPanelProps> = ({
  roomId,
  participants: _roomParticipants,
  currentUserId,
}) => {
  const { socket } = useSocket();
  const [inCall, setInCall] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaParticipants, setMediaParticipants] = useState<RoomMediaParticipantDto[]>([]);
  const [maxParticipants, setMaxParticipants] = useState<number>(4);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStates, setPeerStates] = useState<Record<string, string>>({});

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const iceQueuesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const iceServersRef = useRef<IceServerConfig[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const inCallRef = useRef(false);

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  const closePeer = useCallback((remoteUserId: string) => {
    const pc = peersRef.current.get(remoteUserId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(remoteUserId);
    }
    iceQueuesRef.current.delete(remoteUserId);
    setRemoteStreams((prev) => {
      if (!(remoteUserId in prev)) return prev;
      const next = { ...prev };
      delete next[remoteUserId];
      return next;
    });
    setPeerStates((prev) => {
      if (!(remoteUserId in prev)) return prev;
      const next = { ...prev };
      delete next[remoteUserId];
      return next;
    });
  }, []);

  const stopAllMediaAndPeers = useCallback(() => {
    for (const remoteId of Array.from(peersRef.current.keys())) {
      closePeer(remoteId);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  }, [closePeer]);

  const getOrCreatePeer = useCallback(
    (remoteUserId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current as RTCIceServer[],
      });
      peersRef.current.set(remoteUserId, pc);
      setPeerStates((prev) => ({ ...prev, [remoteUserId]: 'connecting' }));

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.ontrack = (event) => {
        const stream =
          event.streams && event.streams[0]
            ? event.streams[0]
            : (() => {
                const s = new MediaStream();
                s.addTrack(event.track);
                return s;
              })();
        setRemoteStreams((prev) => ({ ...prev, [remoteUserId]: stream }));
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeerStates((prev) => ({ ...prev, [remoteUserId]: st }));
        if (st === 'disconnected' && typeof pc.restartIce === 'function') {
          try {
            pc.restartIce();
          } catch {
            // Ignore
          }
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
            roomId,
            targetUserId: remoteUserId,
            signal: {
              type: 'ice-candidate',
              candidate: event.candidate.toJSON(),
            },
          });
        }
      };

      return pc;
    },
    [roomId, socket]
  );

  const syncPeersWithParticipants = useCallback(
    async (list: RoomMediaParticipantDto[]) => {
      if (!inCallRef.current || !socket) return;

      const activeRemoteIds = new Set(
        list.filter((p) => p.userId !== currentUserId).map((p) => p.userId)
      );

      // Close peers that left the media session
      for (const existingPeerId of Array.from(peersRef.current.keys())) {
        if (!activeRemoteIds.has(existingPeerId)) {
          closePeer(existingPeerId);
        }
      }

      // Connect to any new remote peers (deterministic initiator: lower userId sends offer)
      for (const remoteId of activeRemoteIds) {
        if (!peersRef.current.has(remoteId)) {
          const pc = getOrCreatePeer(remoteId);
          if (currentUserId < remoteId) {
            try {
              const offer = await pc.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: true,
              });
              await pc.setLocalDescription(offer);
              socket.emit(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
                roomId,
                targetUserId: remoteId,
                signal: {
                  type: 'offer',
                  sdp: pc.localDescription ?? offer,
                },
              });
            } catch {
              // Handled by connection state
            }
          }
        }
      }
    },
    [closePeer, currentUserId, getOrCreatePeer, roomId, socket]
  );

  // Listen to room media state & WebRTC signals
  useEffect(() => {
    if (!socket) return;

    const handleMediaState = (data: {
      roomId: string;
      participants: RoomMediaParticipantDto[];
      maxParticipants?: number;
    }) => {
      if (data.roomId !== roomId) return;
      setMediaParticipants(data.participants);
      if (data.maxParticipants) setMaxParticipants(data.maxParticipants);
      void syncPeersWithParticipants(data.participants);
    };

    const handleSignal = async (payload: RoomSignalPayload) => {
      if (!inCallRef.current || payload.roomId !== roomId || payload.senderId === currentUserId) {
        return;
      }

      const { senderId, signal } = payload;
      const pc = getOrCreatePeer(senderId);

      try {
        if (signal.type === 'offer' && signal.sdp) {
          const isPolite = currentUserId > senderId;
          if (pc.signalingState !== 'stable') {
            if (!isPolite) return;
            await pc.setLocalDescription({ type: 'rollback' });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          const queued = iceQueuesRef.current.get(senderId) || [];
          while (queued.length > 0) {
            const c = queued.shift();
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c));
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
            roomId,
            targetUserId: senderId,
            signal: {
              type: 'answer',
              sdp: pc.localDescription ?? answer,
            },
          });
        } else if (signal.type === 'answer' && signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const queued = iceQueuesRef.current.get(senderId) || [];
          while (queued.length > 0) {
            const c = queued.shift();
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c));
          }
        } else if (signal.type === 'ice-candidate' && signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            const q = iceQueuesRef.current.get(senderId) || [];
            q.push(signal.candidate);
            iceQueuesRef.current.set(senderId, q);
          }
        }
      } catch {
        // Ignore transient signaling errors
      }
    };

    socket.on(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, handleMediaState);
    socket.on(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, handleSignal);

    return () => {
      socket.off(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, handleMediaState);
      socket.off(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, handleSignal);
    };
  }, [socket, roomId, currentUserId, getOrCreatePeer, syncPeersWithParticipants]);

  // Attach local stream to preview video element when inCall or videoEnabled changes
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [inCall, videoEnabled]);

  const handleJoinMediaCall = async () => {
    if (!socket || isJoining) return;
    setMediaError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError('Camera and microphone access is not supported in this browser.');
      return;
    }

    setIsJoining(true);
    try {
      try {
        const iceRes = await apiService.calls.getIceConfig();
        if (iceRes.data?.iceServers?.length) {
          iceServersRef.current = iceRes.data.iceServers;
        }
      } catch {
        // Keep default STUN
      }

      let stream: MediaStream;
      let actualVideo = videoEnabled;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: videoEnabled ? { width: 320, height: 240 } : false,
        });
      } catch {
        if (videoEnabled) {
          // Audio-only fallback when camera permission/device fails
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            actualVideo = false;
            setVideoEnabled(false);
          } catch {
            setMediaError('Microphone permission denied or device unavailable.');
            return;
          }
        } else {
          setMediaError('Microphone permission denied or device unavailable.');
          return;
        }
      }

      stream.getAudioTracks().forEach((t) => {
        t.enabled = micEnabled;
      });
      localStreamRef.current = stream;

      const joinAck = await new Promise<{
        success: boolean;
        participants?: RoomMediaParticipantDto[];
        maxParticipants?: number;
        error?: string;
      }>((resolve) => {
        socket.emit(
          SOCKET_EVENTS.STUDY_ROOM_MEDIA_JOIN,
          { roomId, audioEnabled: micEnabled, videoEnabled: actualVideo },
          (res?: {
            success: boolean;
            participants?: RoomMediaParticipantDto[];
            maxParticipants?: number;
            error?: string;
          }) => resolve(res || { success: false, error: 'No server acknowledgment' })
        );
      });

      if (!joinAck.success) {
        stopAllMediaAndPeers();
        setMediaError(joinAck.error || 'Unable to join room media session.');
        return;
      }

      inCallRef.current = true;
      setInCall(true);
      const list = joinAck.participants || [];
      setMediaParticipants(list);
      if (joinAck.maxParticipants) setMaxParticipants(joinAck.maxParticipants);
      await syncPeersWithParticipants(list);
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeaveMediaCall = useCallback(() => {
    inCallRef.current = false;
    setInCall(false);
    stopAllMediaAndPeers();
    if (socket) {
      socket.emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_LEAVE, { roomId });
    }
  }, [roomId, socket, stopAllMediaAndPeers]);

  useEffect(() => {
    return () => {
      if (inCallRef.current) {
        handleLeaveMediaCall();
      } else {
        stopAllMediaAndPeers();
      }
    };
  }, [handleLeaveMediaCall, stopAllMediaAndPeers]);

  const handleToggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    if (inCall && socket) {
      socket.emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
        roomId,
        audioEnabled: next,
        videoEnabled,
      });
    }
  };

  const handleToggleVideo = async () => {
    const next = !videoEnabled;
    setMediaError(null);

    if (!inCall || !localStreamRef.current) {
      setVideoEnabled(next);
      return;
    }

    const existingVideoTrack = localStreamRef.current.getVideoTracks()[0];
    if (existingVideoTrack) {
      existingVideoTrack.enabled = next;
      setVideoEnabled(next);
      socket?.emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
        roomId,
        audioEnabled: micEnabled,
        videoEnabled: next,
      });
      return;
    }

    if (next) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240 },
          audio: false,
        });
        const newTrack = camStream.getVideoTracks()[0];
        if (!newTrack) return;
        localStreamRef.current.addTrack(newTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        setVideoEnabled(true);

        // Add track to existing mesh peers and renegotiate
        for (const [remoteId, pc] of peersRef.current.entries()) {
          pc.addTrack(newTrack, localStreamRef.current);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket?.emit(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
              roomId,
              targetUserId: remoteId,
              signal: { type: 'offer', sdp: pc.localDescription ?? offer },
            });
          } catch {
            // Ignore renegotiation error on closing peer
          }
        }

        socket?.emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
          roomId,
          audioEnabled: micEnabled,
          videoEnabled: true,
        });
      } catch {
        setMediaError('Camera permission denied or device unavailable.');
      }
    }
  };

  const remoteMediaParticipants = mediaParticipants.filter((p) => p.userId !== currentUserId);

  return (
    <div className="p-3 bg-surface border border-border rounded-xl space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-primary shrink-0" />
          <h4 className="text-xs font-semibold text-foreground truncate">Room Audio & Video</h4>
        </div>
        <Badge variant="neutral" size="sm">
          {mediaParticipants.length}/{maxParticipants} in call
        </Badge>
      </div>

      {mediaError && (
        <div className="p-2 rounded-lg bg-error-muted border border-error/20 flex items-start gap-2 text-xs text-error">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{mediaError}</span>
        </div>
      )}

      {inCall ? (
        <div className="space-y-2.5">
          {/* Local participant tile */}
          <div className="relative rounded-lg border border-border bg-surface-hover overflow-hidden aspect-video flex items-center justify-center">
            {videoEnabled ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs text-foreground-muted">
                You (audio {micEnabled ? 'on' : 'muted'})
              </span>
            )}
            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-background/85 text-[10px] font-medium text-foreground">
              You
            </span>
          </div>

          {/* Remote mesh participant tiles */}
          {remoteMediaParticipants.length === 0 ? (
            <p className="text-xs text-foreground-muted text-center py-2">
              Waiting for other room members to join the call...
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {remoteMediaParticipants.map((p) => (
                <RemoteMediaTile
                  key={p.userId}
                  participant={p}
                  stream={remoteStreams[p.userId]}
                  connectionState={peerStates[p.userId] || 'connecting'}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-foreground-muted leading-relaxed">
          Join the study room call to talk with up to {maxParticipants} active participants over peer-to-peer WebRTC.
        </p>
      )}

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMic}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              micEnabled
                ? 'bg-surface-hover border-border text-foreground hover:bg-surface-active'
                : 'bg-error-muted border-error/20 text-error'
            }`}
          >
            {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleVideo()}
            title={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            aria-label={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              videoEnabled
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-surface-hover border-border text-foreground-muted hover:text-foreground'
            }`}
          >
            {videoEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
          </button>
        </div>

        {inCall ? (
          <Button variant="destructive" size="sm" onClick={handleLeaveMediaCall}>
            <PhoneOff className="w-3.5 h-3.5 mr-1.5" />
            Leave Call
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleJoinMediaCall()}
            disabled={isJoining}
          >
            <PhoneCall className="w-3.5 h-3.5 mr-1.5" />
            {isJoining ? 'Joining...' : 'Join Call'}
          </Button>
        )}
      </div>
    </div>
  );
};
