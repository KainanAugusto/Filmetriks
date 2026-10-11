import { ImageResponse } from 'next/og';

export const alt = 'Filmetriks — data-driven movie discovery and analytics';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0f0d0b', color: '#ece6da', padding: '64px 72px', fontFamily: 'serif' }}>
      <div style={{ display: 'flex', fontSize: 28, fontStyle: 'italic' }}>Filmetriks</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', fontSize: 106, letterSpacing: '-3px', lineHeight: 1 }}>Cinema, measured.</div>
        <div style={{ display: 'flex', fontSize: 34, color: '#e8a33d' }}>Data-driven movie discovery & analytics</div>
      </div>
      <svg width="1056" height="138" viewBox="0 0 1056 138" style={{ display: 'flex' }}>
        <path d="M0 120 L96 119 L180 112 L264 94 L348 58 L432 24 L492 9 L552 13 L612 30 L696 76 L792 109 L900 119 L1056 120" fill="none" stroke="#e8a33d" strokeWidth="4" />
        <path d="M552 0V138" stroke="#ece6da" strokeWidth="2" />
        <path d="M0 121H1056" stroke="#34302a" strokeWidth="2" />
      </svg>
    </div>,
    size,
  );
}
