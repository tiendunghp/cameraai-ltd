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
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // Bỏ qua lỗi dừng track
      }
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

    async function acquireStream(): Promise<MediaStream> {
      // Ưu tiên độ phân giải tối ưu RAM cho iPhone 11 Pro Max & iOS PWA, có fallback nhiều tầng
      const attempts: MediaStreamConstraints[] = [
        {
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 }
          }
        },
        {
          audio: false,
          video: { facingMode }
        },
        {
          audio: false,
          video: true
        }
      ];

      let lastErr: unknown;
      for (const c of attempts) {
        try {
          return await navigator.mediaDevices.getUserMedia(c);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    }

    async function start() {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Trình duyệt chưa cấp quyền Camera — đang chạy khung cảnh mẫu');
        return;
      }

      try {
        const stream = await acquireStream();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.setAttribute('playsinline', 'true');
          vid.setAttribute('webkit-playsinline', 'true');
          vid.muted = true;
          vid.srcObject = stream;
          await vid.play().catch(() => {});
        }
        setIsLiveCamera(true);
        setCameraError(null);

        try {
          const track = stream.getVideoTracks()[0];
          const caps = track?.getCapabilities ? (track.getCapabilities() as { torch?: boolean }) : {};
          setTorchSupported(Boolean(caps?.torch));
        } catch {
          setTorchSupported(false);
        }
        setTorchEnabled(false);
      } catch {
        if (!cancelled) {
          setIsLiveCamera(false);
          setCameraError('Chưa bật quyền Camera — chạm nút Bật Camera để thử lại');
        }
      }
    }

    start();

    // Khi quay lại ứng dụng iPhone PWA từ nền, tự khởi động lại luồng camera mượt mà
    const onVisChange = () => {
      if (document.visibilityState === 'visible' && !cancelled && !useDemoMode) {
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track || track.readyState !== 'live') {
          start();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisChange);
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
        // Fallback visual indicator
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
