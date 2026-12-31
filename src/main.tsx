import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || '页面加载异常' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[RootErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100svh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            background: '#111111',
            color: '#FAFAFA',
            padding: '24px',
            textAlign: 'center',
            fontFamily:
              "-apple-system,BlinkMacSystemFont,'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
          }}
        >
          <p style={{ fontSize: '15px', color: 'rgba(255,255,255,0.88)', margin: 0 }}>
            页面加载遇到一点问题
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '9px 18px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.32)',
              background: '#FFFFFF',
              color: '#111111',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            重新加载页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore registration errors on restricted origins
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
