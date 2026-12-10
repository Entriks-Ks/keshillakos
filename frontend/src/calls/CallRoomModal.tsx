import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  type RemoteTrack,
  type TrackPublication,
  type RemoteParticipant,
  type Participant,
  type LocalTrackPublication,
} from 'livekit-client'
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  PhoneOff,
  SwitchCamera,
  Maximize2,
  Minimize2,
  Volume2,
  AlertTriangle,
  Radio,
  Wifi,
  WifiOff,
  ScreenShare,
  ScreenShareOff,
  Circle,
  Square,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ProfileAvatar from '../components/ProfileAvatar'
import { fetchLivekitToken } from '../api/calls'
import { useCall } from './CallContext'
import './Call.css'

const RECORDING_MESSAGE = 'call-recording'
const SCREEN_SHARE_MESSAGE = 'call-screen-share'

/** What the browser says is being captured: a whole screen, one window or one browser tab. */
type ShareSurface = 'monitor' | 'window' | 'browser' | 'unknown'

function toShareSurface(value: unknown): ShareSurface {
  return value === 'monitor' || value === 'window' || value === 'browser' ? value : 'unknown'
}

/** Read which kind of surface our current screen-share track captures. */
function getLocalShareSurface(room: Room): ShareSurface {
  const track = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track
  const settings = track?.mediaStreamTrack.getSettings() as
    | (MediaTrackSettings & { displaySurface?: string })
    | undefined
  return toShareSurface(settings?.displaySurface)
}

/** Tell the other participant(s) what we are sharing (or that we stopped). */
async function announceScreenShare(room: Room, surface: ShareSurface | null) {
  try {
    const payload = new TextEncoder().encode(
      JSON.stringify({ type: SCREEN_SHARE_MESSAGE, active: surface !== null, surface }),
    )
    await room.localParticipant.publishData(payload, { reliable: true })
  } catch (err) {
    console.warn('Could not announce screen share:', err)
  }
}

/** Tell the other participant(s) that this call is (no longer) being recorded. */
async function announceRecording(room: Room, active: boolean) {
  try {
    const payload = new TextEncoder().encode(JSON.stringify({ type: RECORDING_MESSAGE, active }))
    await room.localParticipant.publishData(payload, { reliable: true })
  } catch (err) {
    console.warn('Could not announce recording state:', err)
  }
}

interface CallRecording {
  addAudio: (track: MediaStreamTrack) => void
  stop: () => void
}

function pickRecordingMimeType(): string {
  const candidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

/**
 * Records the call: the picture comes from a capture of this tab (so it includes
 * the shared screen, the cameras and everything visible in the call), the sound is
 * a mix of our microphone and every remote audio track. When stopped, the video is
 * downloaded to this device.
 */
async function startCallRecording(
  room: Room,
  peerName: string,
  onCaptureEnded: () => void,
): Promise<CallRecording> {
  const display = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30 },
    audio: false,
    // Chrome: offer "this tab" first in the picker
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  } as DisplayMediaStreamOptions)

  const audioCtx = new AudioContext()
  const destination = audioCtx.createMediaStreamDestination()
  const mixedIds = new Set<string>()
  const addAudio = (track: MediaStreamTrack | undefined) => {
    if (!track || track.kind !== 'audio' || mixedIds.has(track.id)) return
    mixedIds.add(track.id)
    audioCtx.createMediaStreamSource(new MediaStream([track])).connect(destination)
  }

  addAudio(room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack)
  room.remoteParticipants.forEach((p) => {
    p.audioTrackPublications.forEach((pub) => addAudio(pub.track?.mediaStreamTrack))
  })

  const stream = new MediaStream([
    ...display.getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ])
  const mimeType = pickRecordingMimeType()
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 2_500_000,
  })
  const chunks: Blob[] = []
  const startedAt = new Date()

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  recorder.onstop = () => {
    display.getTracks().forEach((tr) => tr.stop())
    void audioCtx.close()
    if (chunks.length === 0) return
    const type = recorder.mimeType || mimeType || 'video/webm'
    const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm'
    const blob = new Blob(chunks, { type })
    const stamp = startedAt.toISOString().slice(0, 16).replace('T', '_').replace(':', '-')
    const safeName = peerName.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'call'
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `keshillakos-${safeName}-${stamp}.${ext}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  display.getVideoTracks()[0]?.addEventListener('ended', onCaptureEnded)
  // Flush data every second so a long call does not sit in one huge chunk.
  recorder.start(1000)

  return {
    addAudio,
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop()
      else display.getTracks().forEach((tr) => tr.stop())
    },
  }
}

export default function CallRoomModal() {
  const { activeCall, endCall, peerDisconnected } = useCall()
  const { t } = useTranslation()

  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Connecting,
  )
  // Either a raw error message from the call server or a translation key for the fallback.
  const [error, setError] = useState<{ message?: string; key?: string } | null>(null)
  const [permissionError, setPermissionError] = useState<string | null>(null)
  const [durationSeconds, setDurationSeconds] = useState(0)

  // Media controls state
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(activeCall?.callType === 'audio')
  const [isVoiceOnly, setIsVoiceOnly] = useState(activeCall?.callType === 'audio')
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([])
  const [currentDeviceIndex, setCurrentDeviceIndex] = useState(0)
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [hasRemoteScreen, setHasRemoteScreen] = useState(false)
  const [localShareSurface, setLocalShareSurface] = useState<ShareSurface>('unknown')
  const [peerShareSurface, setPeerShareSurface] = useState<ShareSurface>('unknown')
  const localShareSurfaceRef = useRef<ShareSurface | null>(null)
  const localScreenPreviewRef = useRef<HTMLVideoElement | null>(null)
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [peerIsRecording, setPeerIsRecording] = useState(false)
  // Screen capture is only available on desktop browsers (not on iOS / most mobile browsers).
  const canShareScreen =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  // Elements and room references
  const containerRef = useRef<HTMLDivElement | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const remoteScreenRef = useRef<HTMLVideoElement | null>(null)
  const remoteScreenAudioRef = useRef<HTMLAudioElement | null>(null)
  const recordingRef = useRef<CallRecording | null>(null)
  const roomRef = useRef<Room | null>(null)

  // Format call duration MM:SS or HH:MM:SS
  const formatTime = (secs: number) => {
    const hours = Math.floor(secs / 3600)
    const minutes = Math.floor((secs % 3600) / 60)
    const seconds = secs % 60
    const pad = (n: number) => n.toString().padStart(2, '0')
    if (hours > 0) {
      return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    }
    return `${pad(minutes)}:${pad(seconds)}`
  }

  // Duration timer
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return
    const interval = window.setInterval(() => {
      setDurationSeconds((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [connectionState])

  // Recording timer
  useEffect(() => {
    if (!isRecording) return
    setRecordingSeconds(0)
    const interval = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [isRecording])

  // Enumerate video devices for mobile camera switching
  useEffect(() => {
    async function loadDevices() {
      try {
        const devices = await Room.getLocalDevices('videoinput')
        setVideoDevices(devices)
      } catch {
        // Device enumeration unsupported or denied
      }
    }
    void loadDevices()
  }, [])

  // Fullscreen change listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  // Connect to LiveKit Room
  useEffect(() => {
    if (!activeCall) return

    let isDisposed = false
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    })
    roomRef.current = room

    async function initRoom() {
      try {
        setError(null)
        setPermissionError(null)

        // 1. Fetch token from backend
        const { token, livekitUrl } = await fetchLivekitToken(activeCall!.callId)
        if (isDisposed) return

        const host = window.location.hostname || '127.0.0.1'
        const defaultLocalUrl =
          (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + host + ':7880'
        const rawUrl = livekitUrl || import.meta.env.VITE_LIVEKIT_URL || defaultLocalUrl
        const resolvedUrl =
          rawUrl.includes('127.0.0.1') || rawUrl.includes('localhost')
            ? rawUrl.replace('127.0.0.1', host).replace('localhost', host)
            : rawUrl

        // Helper to attach tracks safely
        const attachTrack = (track: RemoteTrack) => {
          if (track.source === Track.Source.ScreenShare) {
            if (remoteScreenRef.current) {
              track.attach(remoteScreenRef.current)
            }
            setHasRemoteScreen(true)
          } else if (track.source === Track.Source.ScreenShareAudio) {
            if (remoteScreenAudioRef.current) {
              track.attach(remoteScreenAudioRef.current)
            }
          } else if (track.kind === Track.Kind.Video) {
            if (remoteVideoRef.current) {
              track.attach(remoteVideoRef.current)
            }
            setHasRemoteVideo(true)
          } else if (track.kind === Track.Kind.Audio) {
            if (remoteAudioRef.current) {
              track.attach(remoteAudioRef.current)
            }
          }
        }

        // 2. Set up Room Event Listeners
        room.on(
          RoomEvent.TrackSubscribed,
          (track: RemoteTrack, _pub: TrackPublication, _participant: RemoteParticipant) => {
            attachTrack(track)
            if (track.kind === Track.Kind.Audio) {
              recordingRef.current?.addAudio(track.mediaStreamTrack)
            }
          },
        )

        room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
          track.detach()
          if (track.source === Track.Source.ScreenShare) {
            setHasRemoteScreen(false)
            setPeerShareSurface('unknown')
          } else if (track.kind === Track.Kind.Video) {
            setHasRemoteVideo(false)
          }
        })

        // TrackMuted/TrackUnmuted also fire for our own tracks, so ignore the local participant.
        room.on(RoomEvent.TrackMuted, (pub: TrackPublication, participant: Participant) => {
          if (participant.isLocal) return
          if (pub.source === Track.Source.ScreenShare) {
            setHasRemoteScreen(false)
          } else if (pub.kind === Track.Kind.Video) {
            setHasRemoteVideo(false)
          }
        })

        room.on(RoomEvent.TrackUnmuted, (pub: TrackPublication, participant: Participant) => {
          if (participant.isLocal) return
          if (pub.source === Track.Source.ScreenShare) {
            if (pub.track && remoteScreenRef.current) {
              pub.track.attach(remoteScreenRef.current)
            }
            setHasRemoteScreen(true)
          } else if (pub.kind === Track.Kind.Video) {
            if (pub.track && remoteVideoRef.current) {
              pub.track.attach(remoteVideoRef.current)
            }
            setHasRemoteVideo(true)
          }
        })

        // Fired when we stop sharing, including via the browser's own "Stop sharing" bar.
        room.on(RoomEvent.LocalTrackUnpublished, (pub: LocalTrackPublication) => {
          if (pub.source === Track.Source.ScreenShare && !isDisposed) {
            setIsScreenSharing(false)
            localShareSurfaceRef.current = null
            void announceScreenShare(room, null)
          }
        })

        // The peer tells us when they start/stop recording the call.
        room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: RemoteParticipant) => {
          if (!participant) return
          try {
            const msg = JSON.parse(new TextDecoder().decode(payload))
            if (isDisposed) return
            if (msg?.type === RECORDING_MESSAGE) {
              setPeerIsRecording(Boolean(msg.active))
            } else if (msg?.type === SCREEN_SHARE_MESSAGE) {
              setPeerShareSurface(msg.active ? toShareSurface(msg.surface) : 'unknown')
            }
          } catch {
            // Not one of our messages
          }
        })

        // Someone (re)joined: let them know if we are recording or sharing.
        room.on(RoomEvent.ParticipantConnected, () => {
          if (recordingRef.current) void announceRecording(room, true)
          if (localShareSurfaceRef.current) void announceScreenShare(room, localShareSurfaceRef.current)
        })

        room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
          if (!isDisposed) setConnectionState(state)
        })

        room.on(RoomEvent.Disconnected, () => {
          if (!isDisposed) setConnectionState(ConnectionState.Disconnected)
        })

        room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
          if (!isDisposed) {
            setPeerIsRecording(false)
            setPeerShareSurface('unknown')
          }
          console.log('[CallRoom] Remote participant disconnected:', participant.identity)
        })

        // 3. Connect to the LiveKit Room
        await room.connect(resolvedUrl, token)
        if (isDisposed) return

        // 3b. Check for already published tracks from remote participants
        room.remoteParticipants.forEach((p) => {
          p.trackPublications.forEach((pub) => {
            if (pub.track) {
              attachTrack(pub.track)
            }
          })
        })

        // 4. Publish local tracks - Microphone first
        try {
          await room.localParticipant.setMicrophoneEnabled(true)
        } catch (micErr: unknown) {
          console.warn('Microphone permission warning:', micErr)
          setPermissionError('calls.room.errors.micDenied')
        }

        // Publish local camera if video call
        if (activeCall!.callType === 'video') {
          try {
            await room.localParticipant.setCameraEnabled(true)
            const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
            if (camPub?.videoTrack && localVideoRef.current) {
              camPub.videoTrack.attach(localVideoRef.current)
            }
          } catch (camErr: any) {
            console.warn('Camera capture warning:', camErr)
            setIsCameraOff(true)
            const isLocked =
              camErr?.name === 'NotReadableError' ||
              camErr?.name === 'AbortError' ||
              camErr?.message?.includes('start video source') ||
              camErr?.message?.includes('in use')

            if (isLocked) {
              setPermissionError('calls.room.errors.cameraInUse')
            } else if (
              camErr?.name === 'NotAllowedError' ||
              camErr?.name === 'PermissionDeniedError' ||
              camErr?.message?.includes('denied')
            ) {
              setPermissionError('calls.room.errors.cameraDenied')
            } else if (camErr?.name === 'NotFoundError') {
              setPermissionError('calls.room.errors.cameraNotFound')
            } else {
              setPermissionError('calls.room.errors.cameraFailed')
            }
          }
        } else {
          await room.localParticipant.setCameraEnabled(false)
        }
      } catch (err: unknown) {
        if (!isDisposed) {
          console.error('LiveKit connection error:', err)
          setError(
            err instanceof Error && err.message
              ? { message: err.message }
              : { key: 'calls.room.errors.connectFailed' },
          )
        }
      }
    }

    void initRoom()

    return () => {
      isDisposed = true
      // Ending the call while recording still saves the file.
      if (recordingRef.current) {
        recordingRef.current.stop()
        recordingRef.current = null
      }
      if (roomRef.current) {
        roomRef.current.disconnect()
        roomRef.current = null
      }
    }
  }, [activeCall?.callId])

  // Toggle Microphone
  const toggleMic = useCallback(async () => {
    const room = roomRef.current
    if (!room) return
    const next = !isMuted
    await room.localParticipant.setMicrophoneEnabled(!next)
    setIsMuted(next)
  }, [isMuted])

  // Toggle Camera
  const toggleCamera = useCallback(async () => {
    const room = roomRef.current
    if (!room) return
    const next = !isCameraOff
    await room.localParticipant.setCameraEnabled(!next)
    setIsCameraOff(next)

    if (!next) {
      setTimeout(() => {
        const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
        if (camPub?.videoTrack && localVideoRef.current) {
          camPub.videoTrack.attach(localVideoRef.current)
        }
      }, 100)
    }
  }, [isCameraOff])

  // Switch Mobile Camera (Front / Back)
  const switchCamera = useCallback(async () => {
    const room = roomRef.current
    if (!room || videoDevices.length <= 1) return

    const nextIndex = (currentDeviceIndex + 1) % videoDevices.length
    const nextDevice = videoDevices[nextIndex]
    try {
      await room.switchActiveDevice('videoinput', nextDevice.deviceId)
      setCurrentDeviceIndex(nextIndex)

      const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
      if (camPub?.videoTrack && localVideoRef.current) {
        camPub.videoTrack.attach(localVideoRef.current)
      }
    } catch (err) {
      console.warn('Switch camera failed:', err)
    }
  }, [currentDeviceIndex, videoDevices])

  // Toggle Voice-Only mode
  const toggleVoiceOnly = useCallback(async () => {
    const room = roomRef.current
    if (!room) return
    const next = !isVoiceOnly
    setIsVoiceOnly(next)
    if (next) {
      await room.localParticipant.setCameraEnabled(false)
      setIsCameraOff(true)
    } else {
      await room.localParticipant.setCameraEnabled(true)
      setIsCameraOff(false)
      setTimeout(() => {
        const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
        if (camPub?.videoTrack && localVideoRef.current) {
          camPub.videoTrack.attach(localVideoRef.current)
        }
      }, 100)
    }
  }, [isVoiceOnly])

  // Toggle Screen Share
  const toggleScreenShare = useCallback(async () => {
    const room = roomRef.current
    if (!room) return
    const next = !isScreenSharing
    try {
      await room.localParticipant.setScreenShareEnabled(next, {
        audio: false,
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
      })
      setIsScreenSharing(next)
      setIsPreviewExpanded(false)
      if (next) {
        const surface = getLocalShareSurface(room)
        localShareSurfaceRef.current = surface
        setLocalShareSurface(surface)
        void announceScreenShare(room, surface)
      }
    } catch (err: any) {
      // The user closed the browser's screen picker: not an error.
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return
      console.warn('Screen share failed:', err)
      setPermissionError('calls.room.errors.screenShareFailed')
    }
  }, [isScreenSharing])

  // Show the sharer a small preview of exactly what the other side sees
  useEffect(() => {
    const room = roomRef.current
    const el = localScreenPreviewRef.current
    if (!isScreenSharing || !room || !el) return
    const track = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.videoTrack
    track?.attach(el)
    return () => {
      track?.detach(el)
    }
  }, [isScreenSharing])

  // Start / stop recording the call (saved as a video file on this device)
  const stopRecording = useCallback(() => {
    const rec = recordingRef.current
    if (!rec) return
    recordingRef.current = null
    rec.stop()
    setIsRecording(false)
    if (roomRef.current) void announceRecording(roomRef.current, false)
  }, [])

  const toggleRecording = useCallback(async () => {
    const room = roomRef.current
    if (!room || !activeCall) return
    if (recordingRef.current) {
      stopRecording()
      return
    }
    try {
      const rec = await startCallRecording(room, activeCall.peer.name, () => {
        // Capture ended from the browser's own "Stop sharing" bar
        if (recordingRef.current === rec) stopRecording()
      })
      recordingRef.current = rec
      setIsRecording(true)
      void announceRecording(room, true)
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return
      console.warn('Recording failed:', err)
      setPermissionError('calls.room.errors.recordingFailed')
    }
  }, [activeCall, stopRecording])

  // Toggle Fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return
    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen().catch(() => undefined)
    } else {
      void document.exitFullscreen().catch(() => undefined)
    }
  }, [])

  if (!activeCall) return null

  const isConnected = connectionState === ConnectionState.Connected
  const isReconnecting = connectionState === ConnectionState.Reconnecting

  return (
    <div
      ref={containerRef}
      className={`call-room-modal${isFullscreen ? ' is-fullscreen' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('calls.room.label')}
    >
      {/* Hidden remote audio element */}
      <audio ref={remoteAudioRef} autoPlay playsInline />
      <audio ref={remoteScreenAudioRef} autoPlay playsInline />

      {/* Header bar: Peer info, connection status & timer */}
      <header className="call-room-head">
        <div className="call-room-peer-meta">
          <ProfileAvatar
            src={activeCall.peer.profilePhoto}
            seed={activeCall.peer.uid}
            alt=""
            size={40}
          />
          <div>
            <h3 className="call-room-peer-name">{activeCall.peer.name}</h3>
            <div className="call-room-status-indicator">
              {isConnected ? (
                <span className="call-indicator is-connected">
                  <Wifi size={13} /> {formatTime(durationSeconds)}
                </span>
              ) : isReconnecting ? (
                <span className="call-indicator is-reconnecting">
                  <Radio size={13} className="animate-spin" /> {t('calls.reconnecting')}
                </span>
              ) : (
                <span className="call-indicator is-connecting">
                  <Radio size={13} className="animate-spin" /> {t('calls.connecting')}
<<<<<<< Updated upstream
                </span>
              )}
              {isScreenSharing && (
                <span className="call-badge is-share">
                  <ScreenShare size={12} />{' '}
                  {t('calls.room.sharingWhat', { what: t(`calls.room.surface.${localShareSurface}`) })}
                </span>
              )}
              {hasRemoteScreen && (
                <span className="call-badge is-share">
                  <ScreenShare size={12} />{' '}
                  {t('calls.room.peerSharingWhat', {
                    name: activeCall.peer.name,
                    what: t(`calls.room.surface.${peerShareSurface}`),
                  })}
                </span>
              )}
              {isRecording && (
                <span className="call-badge is-rec" role="status">
                  <span className="call-rec-dot" /> REC {formatTime(recordingSeconds)}
=======
>>>>>>> Stashed changes
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="call-room-head-actions">
          <button
            type="button"
            className="call-icon-btn"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? t('calls.room.exitFullscreen') : t('calls.room.fullscreen')}
            title={isFullscreen ? t('calls.room.exitFullscreen') : t('calls.room.fullscreen')}
          >
            {isFullscreen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
          </button>
        </div>
      </header>

      {/* Warnings & Banners */}
      {permissionError && (
        <div className="call-banner is-warning" role="alert">
          <AlertTriangle size={18} />
          <span>{t(permissionError)}</span>
        </div>
      )}

      {error && (
        <div className="call-banner is-danger" role="alert">
          <WifiOff size={18} />
          <span>{error.key ? t(error.key) : error.message}</span>
          <button
            type="button"
            className="call-banner-btn"
            onClick={endCall}
          >
            {t('feedback.close')}
          </button>
        </div>
      )}

      {peerDisconnected && (
        <div className="call-banner is-warning" role="alert">
          <Radio size={18} className="animate-spin" />
          <span>{t('calls.room.peerDisconnected')}</span>
<<<<<<< Updated upstream
        </div>
      )}

      {peerIsRecording && (
        <div className="call-banner is-recording" role="status">
          <span className="call-rec-dot" />
          <span>{t('calls.room.peerRecording', { name: activeCall.peer.name })}</span>
=======
>>>>>>> Stashed changes
        </div>
      )}

      {/* Main View Area: Remote Participant Video / Audio Visualizer */}
      <main className={`call-stage-area${hasRemoteScreen ? ' is-screen-share' : ''}`}>
        {/* Remote video element is kept always mounted in DOM so track.attach never misses a null ref */}
        <video
          ref={remoteScreenRef}
          className={`call-remote-video call-remote-screen${hasRemoteScreen ? '' : ' is-hidden'}`}
          aria-label={t('calls.room.peerSharingWhat', {
            name: activeCall.peer.name,
            what: t(`calls.room.surface.${peerShareSurface}`),
          })}
          autoPlay
          playsInline
          muted
        />

        {/* While the peer shares their screen, their camera moves to a small tile */}
        <video
          ref={remoteVideoRef}
          className={`call-remote-video${hasRemoteScreen ? ' is-pip' : ''}${hasRemoteVideo && !isVoiceOnly ? '' : ' is-hidden'}`}
          aria-label={hasRemoteScreen ? t('calls.room.peerCamera', { name: activeCall.peer.name }) : undefined}
          autoPlay
          playsInline
        />

        {hasRemoteScreen && (
          <div className="call-share-pill is-peer" role="status">
            <ScreenShare size={14} />
            <span>
              {t('calls.room.peerSharingWhat', {
                name: activeCall.peer.name,
                what: t(`calls.room.surface.${peerShareSurface}`),
              })}
            </span>
          </div>
        )}

        {isScreenSharing && (
          <div className={`call-share-pill${hasRemoteScreen ? ' is-stacked' : ''}`} role="status">
            <ScreenShare size={14} />
            <span>
              {t('calls.room.sharingWhat', { what: t(`calls.room.surface.${localShareSurface}`) })}
            </span>
            <button type="button" className="call-share-pill-btn" onClick={toggleScreenShare}>
              {t('calls.room.stopShare')}
            </button>
          </div>
        )}

        {/* Preview of what the other participant sees from our screen */}
        {isScreenSharing && (
          <div className={`call-share-preview${isPreviewExpanded ? ' is-expanded' : ''}`}>
            <div className="call-share-preview-head">
              <ScreenShare size={14} />
              <span className="call-share-preview-title">
                {t('calls.room.sharingWhat', { what: t(`calls.room.surface.${localShareSurface}`) })}
              </span>
              <button
                type="button"
                className="call-share-preview-btn"
                onClick={() => setIsPreviewExpanded((v) => !v)}
                aria-label={isPreviewExpanded ? t('calls.room.previewShrink') : t('calls.room.previewExpand')}
                title={isPreviewExpanded ? t('calls.room.previewShrink') : t('calls.room.previewExpand')}
              >
                {isPreviewExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </div>
            <video
              ref={localScreenPreviewRef}
              autoPlay
              playsInline
              muted
              onClick={() => setIsPreviewExpanded((v) => !v)}
            />
            <span className="call-share-preview-label">
              {t('calls.room.peerSeesThis', { name: activeCall.peer.name })}
            </span>
          </div>
        )}

        {!hasRemoteScreen && (!hasRemoteVideo || isVoiceOnly) && (
          <div className="call-voice-only-stage">
            <div className="call-voice-pulse-wrap">
              <div className="call-voice-wave wave-1" />
              <div className="call-voice-wave wave-2" />
              <ProfileAvatar
                src={activeCall.peer.profilePhoto}
                seed={activeCall.peer.uid}
                alt=""
                size={120}
              />
            </div>
            <p className="call-voice-label">
              {isVoiceOnly ? t('calls.room.voiceOnlyMode') : t('calls.room.peerCameraOff', { name: activeCall.peer.name })}
            </p>
          </div>
        )}

        {/* Local Participant Preview (Picture-in-Picture) */}
        {!isVoiceOnly && (
          <div className="call-local-pip" aria-label={t('calls.room.selfView')}>
            <video
              ref={localVideoRef}
              className={`call-local-video${isCameraOff ? ' is-hidden' : ''}`}
              autoPlay
              playsInline
              muted
            />
            {isCameraOff && (
              <div className="call-local-placeholder">
                <VideoOff size={24} />
                <span>{t('calls.room.selfCameraOff')}</span>
              </div>
            )}
            {videoDevices.length > 1 && !isCameraOff && (
              <button
                type="button"
                className="call-flip-camera-btn"
                onClick={switchCamera}
                title={t('calls.room.switchCameraHint')}
                aria-label={t('calls.room.switchCamera')}
              >
                <SwitchCamera size={16} />
              </button>
            )}
          </div>
        )}
      </main>

      {/* Bottom Control Dock */}
      <footer className="call-controls-dock" role="toolbar" aria-label={t('calls.room.controls')}>
        {/* Mic Toggle */}
        <button
          type="button"
          className={`call-ctrl-btn${isMuted ? ' is-off' : ''}`}
          onClick={toggleMic}
          aria-label={isMuted ? t('calls.room.micOn') : t('calls.room.micOffAction')}
          title={isMuted ? t('calls.room.micOn') : t('calls.room.micOffAction')}
        >
          {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
          <span>{isMuted ? t('calls.room.micOff') : t('calls.room.mic')}</span>
        </button>

        {/* Camera Toggle */}
        <button
          type="button"
          className={`call-ctrl-btn${isCameraOff ? ' is-off' : ''}`}
          onClick={toggleCamera}
          aria-label={isCameraOff ? t('calls.room.cameraOn') : t('calls.room.cameraOffAction')}
          title={isCameraOff ? t('calls.room.cameraOn') : t('calls.room.cameraOffAction')}
        >
          {isCameraOff ? <VideoOff size={22} /> : <VideoIcon size={22} />}
          <span>{isCameraOff ? t('calls.room.cameraOff') : t('calls.room.camera')}</span>
        </button>

        {/* Voice-Only Toggle */}
        <button
          type="button"
          className={`call-ctrl-btn${isVoiceOnly ? ' is-active-mode' : ''}`}
          onClick={toggleVoiceOnly}
          aria-label={isVoiceOnly ? t('calls.room.videoOn') : t('calls.room.voiceOnlyAction')}
          title={isVoiceOnly ? t('calls.room.videoOn') : t('calls.room.voiceOnlyAction')}
        >
          <Volume2 size={22} />
          <span>{isVoiceOnly ? t('calls.room.voiceOnly') : t('calls.room.videoVoice')}</span>
        </button>

        {/* Screen Share Toggle (desktop browsers only) */}
        {canShareScreen && (
          <button
            type="button"
            className={`call-ctrl-btn${isScreenSharing ? ' is-active-mode' : ''}`}
            onClick={toggleScreenShare}
            disabled={connectionState !== ConnectionState.Connected}
            aria-pressed={isScreenSharing}
            aria-label={isScreenSharing ? t('calls.room.stopShareAction') : t('calls.room.shareScreenAction')}
            title={isScreenSharing ? t('calls.room.stopShareAction') : t('calls.room.shareScreenAction')}
          >
            {isScreenSharing ? <ScreenShareOff size={22} /> : <ScreenShare size={22} />}
            <span>{isScreenSharing ? t('calls.room.stopShare') : t('calls.room.shareScreen')}</span>
          </button>
        )}

        {/* Mobile camera flip (if 2+ cameras available) */}
        {videoDevices.length > 1 && !isCameraOff && !isVoiceOnly && (
          <button
            type="button"
            className="call-ctrl-btn"
            onClick={switchCamera}
            aria-label={t('calls.room.switchCamera')}
            title={t('calls.room.switchCamera')}
          >
            <SwitchCamera size={22} />
            <span>{t('calls.room.camera')}</span>
<<<<<<< Updated upstream
          </button>
        )}

        {/* Record Toggle (desktop browsers only) */}
        {canShareScreen && typeof MediaRecorder !== 'undefined' && (
          <button
            type="button"
            className={`call-ctrl-btn${isRecording ? ' is-recording' : ''}`}
            onClick={toggleRecording}
            disabled={connectionState !== ConnectionState.Connected}
            aria-pressed={isRecording}
            aria-label={isRecording ? t('calls.room.stopRecordingAction') : t('calls.room.recordAction')}
            title={isRecording ? t('calls.room.stopRecordingAction') : t('calls.room.recordAction')}
          >
            {isRecording ? <Square size={22} /> : <Circle size={22} />}
            <span>{isRecording ? t('calls.room.stopRecording') : t('calls.room.record')}</span>
=======
>>>>>>> Stashed changes
          </button>
        )}

        {/* End Call Button */}
        <button
          type="button"
          className="call-ctrl-btn call-ctrl-btn-end"
          onClick={endCall}
          aria-label={t('calls.endCall')}
          title={t('calls.endCall')}
        >
          <PhoneOff size={24} />
          <span>{t('calls.end')}</span>
        </button>
      </footer>
    </div>
  )
}
