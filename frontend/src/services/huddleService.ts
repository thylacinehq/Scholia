import wsClient from './websocket';

export interface HuddleParticipant {
  userId: string;
  displayName: string;
  stream?: MediaStream;
  isMuted?: boolean;
  isCameraOff?: boolean;
  isSpeaking?: boolean;
}

type HuddleEvent =
  | 'participant_joined'
  | 'participant_left'
  | 'local_stream_ready'
  | 'remote_stream'
  | 'state_changed'
  | 'error';

const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

class HuddleService {
  private channelId: string | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private participants = new Map<string, HuddleParticipant>();
  private handlers = new Map<HuddleEvent, Set<(data: unknown) => void>>();
  private myUserId: string | null = null;
  private myDisplayName: string | null = null;
  private _isMuted = false;
  private _isCameraOff = false;

  constructor() {
    this.setupWsHandlers();
  }

  private setupWsHandlers() {
    wsClient.on('huddle.state', (raw) => {
      const p = raw as unknown as { channel_id: string; participants: HuddleParticipant[] };
      if (p.channel_id !== this.channelId) return;
      p.participants.forEach(participant => {
        this.participants.set(participant.userId, participant);
        this.createOffer(participant.userId);
      });
      this.emit('state_changed', this.getState());
    });

    wsClient.on('huddle.participant_joined', (raw) => {
      const p = raw as unknown as { channel_id: string; user_id: string; display_name: string };
      if (p.channel_id !== this.channelId) return;
      this.participants.set(p.user_id, { userId: p.user_id, displayName: p.display_name });
      this.emit('participant_joined', p);
      this.emit('state_changed', this.getState());
    });

    wsClient.on('huddle.participant_left', (raw) => {
      const p = raw as unknown as { channel_id: string; user_id: string };
      if (p.channel_id !== this.channelId) return;
      const peer = this.peers.get(p.user_id);
      if (peer) { peer.close(); this.peers.delete(p.user_id); }
      this.participants.delete(p.user_id);
      this.emit('participant_left', p);
      this.emit('state_changed', this.getState());
    });

    wsClient.on('huddle.offer', async (raw) => {
      const p = raw as unknown as { from: string; sdp: RTCSessionDescriptionInit };
      await this.handleOffer(p.from, p.sdp);
    });

    wsClient.on('huddle.answer', async (raw) => {
      const p = raw as unknown as { from: string; sdp: RTCSessionDescriptionInit };
      const peer = this.peers.get(p.from);
      if (peer) await peer.setRemoteDescription(new RTCSessionDescription(p.sdp));
    });

    wsClient.on('huddle.ice', async (raw) => {
      const p = raw as unknown as { from: string; candidate: RTCIceCandidateInit };
      const peer = this.peers.get(p.from);
      if (peer && p.candidate) {
        try { await peer.addIceCandidate(new RTCIceCandidate(p.candidate)); } catch { /* ignore */ }
      }
    });
  }

  async join(channelId: string, userId: string, displayName: string, video = true, audio = true) {
    this.channelId = channelId;
    this.myUserId = userId;
    this.myDisplayName = displayName;

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video,
      });
      this._isCameraOff = !video;
      this._isMuted = !audio;
      this.emit('local_stream_ready', this.localStream);
    } catch {
      // Try audio-only if camera fails
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        this._isCameraOff = true;
        this.emit('local_stream_ready', this.localStream);
      } catch (err) {
        this.emit('error', { message: 'Could not access microphone' });
        throw err;
      }
    }

    wsClient.send('huddle.join', { channel_id: channelId });
  }

  async leave() {
    if (this.channelId) {
      wsClient.send('huddle.leave', { channel_id: this.channelId });
    }
    this.cleanup();
  }

  private cleanup() {
    this.peers.forEach(p => p.close());
    this.peers.clear();
    this.participants.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach(t => t.stop());
      this.localStream = null;
    }
    this.channelId = null;
    this.emit('state_changed', this.getState());
  }

  private createPeer(peerId: string): RTCPeerConnection {
    const peer = new RTCPeerConnection({ iceServers: STUN_SERVERS });

    // Add local tracks
    this.localStream?.getTracks().forEach(track => {
      peer.addTrack(track, this.localStream!);
    });

    // ICE candidates
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) {
        wsClient.send('huddle.ice', { to: peerId, candidate: candidate.toJSON() });
      }
    };

    // Remote stream
    peer.ontrack = ({ streams }) => {
      const participant = this.participants.get(peerId);
      if (participant && streams[0]) {
        participant.stream = streams[0];
        this.participants.set(peerId, participant);
        this.emit('remote_stream', { userId: peerId, stream: streams[0] });
        this.emit('state_changed', this.getState());
      }
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed' || peer.connectionState === 'disconnected') {
        peer.close();
        this.peers.delete(peerId);
        this.participants.delete(peerId);
        this.emit('participant_left', { user_id: peerId });
        this.emit('state_changed', this.getState());
      }
    };

    this.peers.set(peerId, peer);
    return peer;
  }

  private async createOffer(peerId: string) {
    const peer = this.createPeer(peerId);
    const offer = await peer.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await peer.setLocalDescription(offer);
    wsClient.send('huddle.offer', { to: peerId, sdp: offer });
  }

  private async handleOffer(fromId: string, sdp: RTCSessionDescriptionInit) {
    if (!this.localStream) return;
    const peer = this.createPeer(fromId);
    await peer.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    wsClient.send('huddle.answer', { to: fromId, sdp: answer });
  }

  toggleMute() {
    this._isMuted = !this._isMuted;
    this.localStream?.getAudioTracks().forEach(t => { t.enabled = !this._isMuted; });
    this.emit('state_changed', this.getState());
    return this._isMuted;
  }

  toggleCamera() {
    this._isCameraOff = !this._isCameraOff;
    this.localStream?.getVideoTracks().forEach(t => { t.enabled = !this._isCameraOff; });
    this.emit('state_changed', this.getState());
    return this._isCameraOff;
  }

  async shareScreen() {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const videoTrack = screenStream.getVideoTracks()[0];
      this.peers.forEach(peer => {
        const sender = peer.getSenders().find(s => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(videoTrack);
      });
      videoTrack.onended = () => this.stopScreenShare();
      return screenStream;
    } catch {
      return null;
    }
  }

  async stopScreenShare() {
    const cameraTrack = this.localStream?.getVideoTracks()[0];
    if (cameraTrack) {
      this.peers.forEach(peer => {
        const sender = peer.getSenders().find(s => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(cameraTrack);
      });
    }
  }

  getState() {
    return {
      channelId: this.channelId,
      isActive: !!this.channelId,
      localStream: this.localStream,
      isMuted: this._isMuted,
      isCameraOff: this._isCameraOff,
      participants: Array.from(this.participants.values()),
      myUserId: this.myUserId,
    };
  }

  on(event: HuddleEvent, handler: (data: unknown) => void) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
  }

  off(event: HuddleEvent, handler: (data: unknown) => void) {
    this.handlers.get(event)?.delete(handler);
  }

  private emit(event: HuddleEvent, data: unknown) {
    this.handlers.get(event)?.forEach(h => h(data));
  }
}

export const huddleService = new HuddleService();
export default huddleService;
