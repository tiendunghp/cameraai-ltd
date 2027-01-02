import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Lỗi khởi tạo giao diện'
    };
  }

  componentDidCatch(error: Error) {
    console.error('CameraAi.LTD ErrorBoundary:', error);
  }

  handleReset = () => {
    try {
      localStorage.removeItem('cameraai_ltd_settings_v2');
    } catch {
      // Bỏ qua
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: '100%',
            height: '100dvh',
            background: '#000',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            gap: 14
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, color: '#f5b82e' }}>
            CameraAi.LTD — Khôi phục an toàn
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.72)', maxWidth: 320, lineHeight: 1.5 }}>
            Trình duyệt iOS vừa tạm ngắt phiên đồ họa. Bấm nút bên dưới để khởi động lại nhẹ nhàng:
          </div>
          <div
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,0.45)',
              background: 'rgba(255,255,255,0.06)',
              padding: '6px 10px',
              borderRadius: 8,
              maxWidth: 320,
              wordBreak: 'break-word'
            }}
          >
            {this.state.errorMessage}
          </div>
          <button
            onClick={this.handleReset}
            style={{
              padding: '10px 20px',
              borderRadius: 99,
              border: 'none',
              background: '#f5b82e',
              color: '#000',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            Mở lại CameraAi.LTD
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
