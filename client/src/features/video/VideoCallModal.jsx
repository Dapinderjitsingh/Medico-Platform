
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  FiMic,
  FiMicOff,
  FiVideo,
  FiVideoOff,
  FiPhoneOff,
  FiPhone,
} from 'react-icons/fi';

import socket from '../../lib/socket.js';
import { useVideoCall } from './VideoCallContext.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import { drName } from '../../utils/drName.js';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export default function VideoCallModal() {
  const { callState, endCall } = useVideoCall();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);

  const pendingOfferRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const endingRef = useRef(false);

  const [status, setStatus] = useState(
    callState?.role === 'caller' ? 'calling' : 'incoming'
  );

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [error, setError] = useState('');

  const {
    appointmentId,
    role,
    remoteUser,
    pending,
  } = callState ?? {};

  // --------------------------------------------------
  // Cleanup
  // --------------------------------------------------

  const cleanup = useCallback(() => {
    const pc = pcRef.current;

    pcRef.current = null;

    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
    }

    localStreamRef.current = null;
    pendingOfferRef.current = null;
    pendingIceCandidatesRef.current = [];

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  // --------------------------------------------------
  // End call
  // --------------------------------------------------

  const hangUp = useCallback((notify = true) => {
    if (endingRef.current) return;

    endingRef.current = true;

    if (notify && appointmentId && socket.connected) {
      socket.emit('video:call-ended', { appointmentId });
    }

    cleanup();
    endCall();
  }, [appointmentId, cleanup, endCall]);

  // --------------------------------------------------
  // Decline incoming call
  // --------------------------------------------------

  const decline = useCallback(() => {
    if (appointmentId && socket.connected) {
      socket.emit('video:call-declined', { appointmentId });
    }

    cleanup();
    endCall();
  }, [appointmentId, cleanup, endCall]);

  // --------------------------------------------------
  // Add queued ICE candidates
  // --------------------------------------------------

  const flushPendingIceCandidates = useCallback(async () => {
    const pc = pcRef.current;

    if (!pc?.remoteDescription) return;

    const candidates = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];

    for (const candidate of candidates) {
      try {
        await pc.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (err) {
        console.error('Failed to add queued ICE candidate:', err);
      }
    }
  }, []);

  // --------------------------------------------------
  // Handle incoming WebRTC offer
  // --------------------------------------------------

  const processOffer = useCallback(async (offer) => {
    const pc = pcRef.current;

    if (!pc || !offer) {
      pendingOfferRef.current = offer;
      return;
    }

    try {
      await pc.setRemoteDescription(
        new RTCSessionDescription(offer)
      );

      await flushPendingIceCandidates();

      const answer = await pc.createAnswer();

      await pc.setLocalDescription(answer);

      socket.emit('video:answer', {
        appointmentId,
        answer,
      });

      setStatus('connecting');
    } catch (err) {
      console.error('Error processing video offer:', err);
      setError('Could not establish the video connection.');
    }
  }, [appointmentId, flushPendingIceCandidates]);

  // --------------------------------------------------
  // Create WebRTC peer connection
  // --------------------------------------------------

  const setupPeerConnection = useCallback(async (isInitiator) => {
    try {
      if (pcRef.current) return;

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('MEDIA_UNAVAILABLE');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      if (endingRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];

          remoteVideoRef.current.play().catch(() => {
            // Browser may require a user interaction to start playback.
          });
        }

        setStatus('connected');
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket.connected) {
          socket.emit('video:ice-candidate', {
            appointmentId,
            candidate: event.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pcRef.current !== pc) return;

        if (pc.connectionState === 'connected') {
          setStatus('connected');
        }

        if (pc.connectionState === 'failed') {
          setError('Connection failed. Please try again.');
          hangUp(true);
        }
      };

      if (isInitiator) {
        const offer = await pc.createOffer();

        await pc.setLocalDescription(offer);

        socket.emit('video:offer', {
          appointmentId,
          offer,
        });

        setStatus('ringing');
      } else if (pendingOfferRef.current) {
        const offer = pendingOfferRef.current;
        pendingOfferRef.current = null;

        await processOffer(offer);
      }
    } catch (err) {
      console.error('Video setup error:', err);

      let message = 'Could not start your camera or microphone.';

      if (err.name === 'NotAllowedError') {
        message = 'Camera/microphone permission denied. Please allow access.';
      } else if (err.name === 'NotFoundError') {
        message = 'No camera or microphone was found on your device.';
      } else if (err.message === 'MEDIA_UNAVAILABLE') {
        message = 'Video calling requires a supported browser and HTTPS.';
      }

      setError(message);
      cleanup();
    }
  }, [appointmentId, cleanup, hangUp, processOffer]);

  // --------------------------------------------------
  // Socket event listeners
  // --------------------------------------------------

  useEffect(() => {
    if (!callState) return;

    const onAccepted = async ({ appointmentId: aid }) => {
      if (aid !== appointmentId || role !== 'caller') return;

      setStatus('connecting');
      await setupPeerConnection(true);
    };

    const onDeclined = ({ appointmentId: aid }) => {
      if (aid !== appointmentId) return;

      cleanup();
      endCall();
    };

    const onEnded = ({ appointmentId: aid }) => {
      if (aid !== appointmentId) return;

      cleanup();
      endCall();
    };

    const onOffer = async ({ appointmentId: aid, offer }) => {
      if (aid !== appointmentId || role !== 'callee') return;

      if (!pcRef.current) {
        pendingOfferRef.current = offer;
        return;
      }

      await processOffer(offer);
    };

    const onAnswer = async ({ appointmentId: aid, answer }) => {
      if (aid !== appointmentId || role !== 'caller') return;

      const pc = pcRef.current;

      if (!pc) return;

      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription(answer)
        );

        await flushPendingIceCandidates();
      } catch (err) {
        console.error('Error processing video answer:', err);
        setError('Could not complete the video connection.');
      }
    };

    const onIce = async ({ appointmentId: aid, candidate }) => {
      if (aid !== appointmentId || !candidate) return;

      const pc = pcRef.current;

      if (!pc || !pc.remoteDescription) {
        pendingIceCandidatesRef.current.push(candidate);
        return;
      }

      try {
        await pc.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (err) {
        console.error('Error adding ICE candidate:', err);
      }
    };

    socket.on('video:call-accepted', onAccepted);
    socket.on('video:call-declined', onDeclined);
    socket.on('video:call-ended', onEnded);
    socket.on('video:offer', onOffer);
    socket.on('video:answer', onAnswer);
    socket.on('video:ice-candidate', onIce);

    return () => {
      socket.off('video:call-accepted', onAccepted);
      socket.off('video:call-declined', onDeclined);
      socket.off('video:call-ended', onEnded);
      socket.off('video:offer', onOffer);
      socket.off('video:answer', onAnswer);
      socket.off('video:ice-candidate', onIce);
    };
  }, [
    callState,
    appointmentId,
    role,
    setupPeerConnection,
    processOffer,
    flushPendingIceCandidates,
    cleanup,
    endCall,
  ]);

  // --------------------------------------------------
  // Reset ending guard for a new call
  // --------------------------------------------------

  useEffect(() => {
    endingRef.current = false;

    return () => {
      cleanup();
    };
  }, [appointmentId, cleanup]);

  // --------------------------------------------------
  // Accept incoming call
  // --------------------------------------------------

  const acceptCall = async () => {
    if (!socket.connected) {
      setError('Connection to the server was lost. Please refresh and try again.');
      return;
    }

    setStatus('connecting');

    socket.emit('video:call-accepted', {
      appointmentId,
    });

    await setupPeerConnection(false);
  };

  // --------------------------------------------------
  // Microphone control
  // --------------------------------------------------

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks();

    if (!tracks?.length) return;

    const nextState = !micOn;

    tracks.forEach((track) => {
      track.enabled = nextState;
    });

    setMicOn(nextState);
  };

  // --------------------------------------------------
  // Camera control
  // --------------------------------------------------

  const toggleCam = () => {
    const tracks = localStreamRef.current?.getVideoTracks();

    if (!tracks?.length) return;

    const nextState = !camOn;

    tracks.forEach((track) => {
      track.enabled = nextState;
    });

    setCamOn(nextState);
  };

  // --------------------------------------------------
  // Incoming call UI
  // --------------------------------------------------

  if (pending && status === 'incoming') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div className="bg-white rounded-2xl p-8 shadow-2xl w-80 text-center space-y-5">
          <Avatar
            src={remoteUser?.avatar}
            name={remoteUser?.name}
            size="xl"
            className="mx-auto"
          />

          <div>
            <p className="text-sm text-gray-500 font-medium">
              Incoming video call
            </p>

            <p className="text-lg font-bold text-gray-900 mt-1">
              {drName(remoteUser?.name)}
            </p>
          </div>

          <div className="flex gap-4 justify-center">
            <button
              onClick={decline}
              className="h-14 w-14 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-lg transition-colors"
              aria-label="Decline call"
            >
              <FiPhoneOff size={22} className="text-white" />
            </button>

            <button
              onClick={acceptCall}
              className="h-14 w-14 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center shadow-lg transition-colors"
              aria-label="Accept call"
            >
              <FiPhone size={22} className="text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // Error UI
  // --------------------------------------------------

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div className="bg-white rounded-2xl p-8 shadow-2xl w-80 text-center space-y-4">
          <p className="text-red-500 font-medium">
            {error}
          </p>

          <button
            onClick={() => hangUp(true)}
            className="px-4 py-2 bg-gray-100 rounded-lg text-sm font-medium hover:bg-gray-200"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // Active call UI
  // --------------------------------------------------

  const statusText = {
    calling: 'Initiating call...',
    ringing: 'Ringing...',
    connecting: 'Connecting...',
    connected: 'Connected',
  }[status] ?? '';

  return (
    <div className="fixed inset-0 z-50 bg-gray-950 flex flex-col">
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className="absolute inset-0 w-full h-full object-cover"
      />

      {status !== 'connected' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-950/80 space-y-4">
          <Avatar
            src={remoteUser?.avatar}
            name={remoteUser?.name}
            size="xl"
            className="ring-4 ring-white/20"
          />

          <p className="text-white text-lg font-semibold">
            {role === 'callee'
              ? drName(remoteUser?.name)
              : remoteUser?.name}
          </p>

          <p className="text-gray-400 text-sm">
            {statusText}
          </p>
        </div>
      )}

      <video
        ref={localVideoRef}
        autoPlay
        muted
        playsInline
        className="absolute bottom-24 right-4 w-32 h-24 rounded-xl object-cover border-2 border-white/20 shadow-xl"
      />

      <div className="relative z-10 flex items-center justify-between px-6 pt-6">
        <p className="text-white text-sm font-medium">
          {role === 'callee'
            ? drName(remoteUser?.name)
            : remoteUser?.name}
        </p>

        {status === 'connected' && (
          <span className="text-green-400 text-xs font-medium">
            Connected
          </span>
        )}
      </div>

      <div className="relative z-10 mt-auto pb-10 flex items-center justify-center gap-5">
        <ControlBtn
          onClick={toggleMic}
          active={micOn}
          activeIcon={FiMic}
          offIcon={FiMicOff}
          label="Microphone"
        />

        <ControlBtn
          onClick={toggleCam}
          active={camOn}
          activeIcon={FiVideo}
          offIcon={FiVideoOff}
          label="Camera"
        />

        <button
          onClick={() => hangUp(true)}
          className="h-16 w-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-xl transition-colors"
          aria-label="End call"
        >
          <FiPhoneOff size={26} className="text-white" />
        </button>
      </div>
    </div>
  );
}

// --------------------------------------------------
// Reusable call control button
// --------------------------------------------------

function ControlBtn({
  onClick,
  active,
  activeIcon: ActiveIcon,
  offIcon: OffIcon,
  label,
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={active ? `Turn off ${label}` : `Turn on ${label}`}
      className={`h-12 w-12 rounded-full flex items-center justify-center shadow-lg transition-colors ${
        active
          ? 'bg-white/20 hover:bg-white/30'
          : 'bg-red-500/80 hover:bg-red-500'
      }`}
    >
      {active
        ? <ActiveIcon size={18} className="text-white" />
        : <OffIcon size={18} className="text-white" />}
    </button>
  );
}
