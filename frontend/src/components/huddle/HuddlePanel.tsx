import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import huddleService, { HuddleParticipant } from '../../services/huddleService';
import { useAuthStore } from '../../stores/authStore';

interface HuddleState {
  channelId: string | null;
  isActive: boolean;
  localStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  participants: HuddleParticipant[];
  myUserId: string | null;
}

interface Props {
  channelId: string;
  channelName: string;
  onClose: () => void;
}

function VideoTile({ participant, stream, isMuted, isLocal }: {
  participant: HuddleParticipant;
  stream: MediaStream | undefined;
  isMuted?: boolean;
  isLocal?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const hasVideo = stream?.getVideoTracks().some(t => t.enabled && t.readyState === 'live');

  return (
    <div className="relative bg-dark-800 rounded-2xl overflow-hidden aspect-video flex items-center justify-center min-w-0">
      {hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-3xl font-black text-white">
            {participant.displayName?.[0]?.toUpperCase()}
          </div>
          <span className="text-sm text-dark-400 font-medium">{participant.displayName}</span>
        </div>
      )}

      {/* Overlay: name + status */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm rounded-full px-2.5 py-1">
          <span className="text-xs font-semibold text-white">
            {isLocal ? `${participant.displayName} (You)` : participant.displayName}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {isMuted && (
            <div className="w-6 h-6 bg-red-500/90 rounded-full flex items-center justify-center">
              <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HuddlePanel({ channelId, channelName, onClose }: Props) {
  const { user } = useAuthStore();
  const [huddleState, setHuddleState] = useState<HuddleState>({
    channelId: null, isActive: false, localStream: null,
    isMuted: false, isCameraOff: false, participants: [], myUserId: null,
  });
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const updateState = useCallback((state: unknown) => {
    setHuddleState(state as HuddleState);
  }, []);

  const handleRemoteStream = useCallback((data: unknown) => {
    const { userId, stream } = data as { userId: string; stream: MediaStream };
    setRemoteStreams(prev => new Map(prev).set(userId, stream));
  }, []);

  const handleError = useCallback((data: unknown) => {
    const { message } = data as { message: string };
    setError(message);
  }, []);

  useEffect(() => {
    huddleService.on('state_changed', updateState);
    huddleService.on('remote_stream', handleRemoteStream);
    huddleService.on('error', handleError);
    return () => {
      huddleService.off('state_changed', updateState);
      huddleService.off('remote_stream', handleRemoteStream);
      huddleService.off('error', handleError);
    };
  }, [updateState, handleRemoteStream, handleError]);

  useEffect(() => {
    if (huddleState.isActive) {
      timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setElapsed(0);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [huddleState.isActive]);

  const handleJoin = async (withVideo: boolean) => {
    setJoining(true);
    setError(null);
    try {
      await huddleService.join(channelId, user!.id, user!.display_name, withVideo, true);
    } catch {
      setError('Could not access media devices. Please check permissions.');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    await huddleService.leave();
    onClose();
  };

  const handleToggleMute = () => huddleService.toggleMute();
  const handleToggleCamera = () => huddleService.toggleCamera();

  const handleScreenShare = async () => {
    if (isScreenSharing) {
      await huddleService.stopScreenShare();
      setIsScreenSharing(false);
    } else {
      const stream = await huddleService.shareScreen();
      if (stream) setIsScreenSharing(true);
    }
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  };

  const allParticipants = huddleState.isActive
    ? [{ userId: user!.id, displayName: user!.display_name, stream: huddleState.localStream ?? undefined, isLocal: true },
       ...huddleState.participants.map(p => ({ ...p, stream: remoteStreams.get(p.userId), isLocal: false }))]
    : [];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget && !huddleState.isActive) onClose(); }}
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={() => { if (!huddleState.isActive) onClose(); }} />

      <div className="relative w-full max-w-4xl bg-dark-950 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '85vh', minHeight: '400px' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-dark-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500/30 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-sm">
              🎙
            </div>
            <div>
              <h2 className="font-bold text-dark-100 text-sm">Huddle · #{channelName}</h2>
              {huddleState.isActive && (
                <p className="text-xs text-emerald-400">{formatTime(elapsed)} · {allParticipants.length} participant{allParticipants.length !== 1 ? 's' : ''}</p>
              )}
            </div>
          </div>
          {!huddleState.isActive && (
            <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {!huddleState.isActive ? (
          /* Join screen */
          <div className="flex-1 flex flex-col items-center justify-center p-8 gap-6">
            <div className="text-center">
              <div className="text-6xl mb-4">🎙</div>
              <h3 className="text-xl font-black text-white mb-2">Start a Huddle</h3>
              <p className="text-dark-400 text-sm max-w-sm">
                Quick audio/video call with your team in <strong className="text-dark-200">#{channelName}</strong>.
                No scheduling needed.
              </p>
            </div>

            {error && (
              <div className="px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-300 text-center max-w-sm">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-3 w-full max-w-xs">
              <button
                onClick={() => handleJoin(true)}
                disabled={joining}
                className="flex items-center justify-center gap-3 py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                {joining ? 'Joining...' : 'Join with Video & Audio'}
              </button>
              <button
                onClick={() => handleJoin(false)}
                disabled={joining}
                className="flex items-center justify-center gap-3 py-3 px-6 rounded-xl border border-dark-700 text-dark-300 hover:bg-dark-800 font-semibold text-sm transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
                Audio Only
              </button>
            </div>

            <p className="text-xs text-dark-600 text-center max-w-sm">
              Your browser will request permission to use your camera and microphone.
            </p>
          </div>
        ) : (
          /* Active huddle */
          <>
            {/* Video grid */}
            <div className="flex-1 p-4 overflow-auto">
              <div className={`grid gap-3 h-full ${
                allParticipants.length === 1 ? 'grid-cols-1' :
                allParticipants.length === 2 ? 'grid-cols-2' :
                allParticipants.length <= 4 ? 'grid-cols-2' :
                'grid-cols-3'
              }`}>
                {allParticipants.map(p => (
                  <VideoTile
                    key={p.userId}
                    participant={p}
                    stream={p.stream ?? undefined}
                    isMuted={p.isLocal ? huddleState.isMuted : p.isMuted}
                    isLocal={p.isLocal}
                  />
                ))}
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-3 px-6 py-4 border-t border-dark-800 flex-shrink-0">
              {/* Mute */}
              <button
                onClick={handleToggleMute}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                  huddleState.isMuted
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-dark-700 text-dark-200 hover:bg-dark-600'
                }`}
                title={huddleState.isMuted ? 'Unmute' : 'Mute'}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  {huddleState.isMuted ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15zM17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  )}
                </svg>
              </button>

              {/* Camera */}
              <button
                onClick={handleToggleCamera}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                  huddleState.isCameraOff
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-dark-700 text-dark-200 hover:bg-dark-600'
                }`}
                title={huddleState.isCameraOff ? 'Turn on camera' : 'Turn off camera'}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  {huddleState.isCameraOff ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2zM3 3l18 18" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  )}
                </svg>
              </button>

              {/* Screen share */}
              <button
                onClick={handleScreenShare}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                  isScreenSharing
                    ? 'bg-pulse-500 text-white hover:bg-pulse-600'
                    : 'bg-dark-700 text-dark-200 hover:bg-dark-600'
                }`}
                title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </button>

              {/* Leave */}
              <button
                onClick={handleLeave}
                className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-all ml-4"
                title="Leave huddle"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
                </svg>
              </button>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
