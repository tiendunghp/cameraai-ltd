import { useCallback, useEffect, useRef, useState } from 'react';

export interface CameraStreamState {
  videoRef: React.RefObject<HTMLVideoElement>;
  isLiveCamera: boolean;
  cameraError: string | null;
  facingMode: 'environment' | 'user';
  torchEnabled: boolean;
  torchSupported: boolean;
  flipCamera: () => void;
  toggleTorch: () => void;
  retryCamera: () => void;
  useDemoMode: boolean;
  setUseDemoMode: (v: boolean) => void;
}

export function useCamera(): CameraStreamState {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isLiveCamera, setIsLiveCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [useDemoMode, setUseDemoMode] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsLiveCamera(false);
  }, []);

  useEffect(() => {
    if (useDemoMode) {
      stopStream();
      return;
    }

    let cancelled = false;

    async function start() {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Trình duyệt không hỗ trợ Camera API — đang chạy Live Demo Scene');
        return;
      }

      try {
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1440 }
          }
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setIsLiveCamera(true);
        setCameraError(null);

        // Check torch capability (iPhone Safari / Android Chrome)
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities ? (track.getCapabilities() as { torch?: boolean }) : {};
        setTorchSupported(Boolean(caps.torch));
        setTorchEnabled(false);
      } catch {
        if (!cancelled) {
          setIsLiveCamera(false);
          setCameraError('Không tìm thấy camera hoặc chưa cấp quyền — đang chạy Live Scene');
        }
      }
    }

    start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, useDemoMode, attempt, stopStream]);

  const flipCamera = useCallback(() => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }, []);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    const next = !torchEnabled;
    setTorchEnabled(next);
    if (track && torchSupported) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as MediaTrackConstraintSet]
        });
      } catch {
        // Fallback visual flash indicator
      }
    }
  }, [torchEnabled, torchSupported]);

  const retryCamera = useCallback(() => {
    setUseDemoMode(false);
    setAttempt((a) => a + 1);
  }, []);

  return {
    videoRef,
    isLiveCamera,
    cameraError,
    facingMode,
    torchEnabled,
    torchSupported,
    flipCamera,
    toggleTorch,
    retryCamera,
    useDemoMode,
    setUseDemoMode
  };
}
