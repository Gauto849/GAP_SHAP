'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';

export default function WelcomePage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // Animation phase: 0=hidden, 1=greeting, 2=name, 3=tagline, 4=bar, 5=done
  const [phase, setPhase] = useState(0);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef(null);
  const startRef = useRef(null);

  const TOTAL = 4000; // ms

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'unauthenticated') { router.push('/'); return; }

    // Stagger the text phases in
    const t1 = setTimeout(() => setPhase(1), 200);   // "Welcome back"
    const t2 = setTimeout(() => setPhase(2), 800);   // username
    const t3 = setTimeout(() => setPhase(3), 1400);  // tagline
    const t4 = setTimeout(() => setPhase(4), 1900);  // progress bar starts

    // Animate progress bar from 0→100 over remaining ~2100ms
    const t5 = setTimeout(() => {
      startRef.current = performance.now();
      const duration = 2000;

      const tick = (now) => {
        const elapsed = now - startRef.current;
        const pct = Math.min((elapsed / duration) * 100, 100);
        setProgress(pct);
        if (pct < 100) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }, 1900);

    // Redirect
    const t6 = setTimeout(() => {
      setPhase(5);
      router.push('/chat');
    }, TOTAL);

    return () => {
      [t1, t2, t3, t4, t5, t6].forEach(clearTimeout);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, router]);

  if (status === 'loading') return null;

  const username = session?.user?.username || session?.user?.name || 'there';
  const avatar = session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${session?.user?.email}`;

  const css = `
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(18px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes avatarPop {
      0%   { opacity: 0; transform: scale(.7); }
      60%  { transform: scale(1.06); }
      100% { opacity: 1; transform: scale(1); }
    }
    @keyframes glow {
      0%, 100% { box-shadow: 0 0 18px rgba(100,255,218,.25); }
      50%       { box-shadow: 0 0 38px rgba(100,255,218,.55); }
    }
    @keyframes shimmer {
      0%   { background-position: -200% center; }
      100% { background-position:  200% center; }
    }
    @keyframes orbit {
      from { transform: rotate(0deg) translateX(54px) rotate(0deg); }
      to   { transform: rotate(360deg) translateX(54px) rotate(-360deg); }
    }
    @keyframes orbitReverse {
      from { transform: rotate(0deg) translateX(76px) rotate(0deg); }
      to   { transform: rotate(-360deg) translateX(76px) rotate(360deg); }
    }

    .phase-greeting {
      animation: fadeUp .55s cubic-bezier(.22,1,.36,1) forwards;
    }
    .phase-name {
      animation: fadeUp .55s cubic-bezier(.22,1,.36,1) forwards;
    }
    .phase-tagline {
      animation: fadeUp .5s cubic-bezier(.22,1,.36,1) forwards;
    }
    .phase-avatar {
      animation: avatarPop .6s cubic-bezier(.34,1.56,.64,1) forwards, glow 2.5s ease-in-out 1s infinite;
    }
    .shimmer-text {
      background: linear-gradient(90deg, #64FFDA 0%, #a8fff0 30%, #0066FF 50%, #64FFDA 70%, #a8fff0 100%);
      background-size: 200% auto;
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      animation: shimmer 2.8s linear infinite;
    }
    .dot-1 {
      width: 7px; height: 7px;
      background: #64FFDA;
      border-radius: 50%;
      animation: orbit 3s linear infinite;
      position: absolute;
      top: 50%; left: 50%;
      margin: -3.5px 0 0 -3.5px;
    }
    .dot-2 {
      width: 5px; height: 5px;
      background: #0066FF;
      border-radius: 50%;
      animation: orbitReverse 4.5s linear infinite;
      position: absolute;
      top: 50%; left: 50%;
      margin: -2.5px 0 0 -2.5px;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: .01ms !important;
        transition-duration: .01ms !important;
      }
    }
  `;

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#0A192F',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Inter', system-ui, sans-serif",
      overflow: 'hidden',
      position: 'relative',
    }}>
      <style dangerouslySetInnerHTML={{ __html: css }} />

      {/* Ambient background glow blobs */}
      <div style={{
        position: 'absolute', top: '-10%', left: '-5%',
        width: '420px', height: '420px',
        background: 'radial-gradient(circle, rgba(0,102,255,.1) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute', bottom: '-10%', right: '-5%',
        width: '380px', height: '380px',
        background: 'radial-gradient(circle, rgba(100,255,218,.08) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Main content card */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0',
        zIndex: 1,
        textAlign: 'center',
      }}>

        {/* Avatar with orbiting dots */}
        <div style={{ position: 'relative', width: '170px', height: '170px', marginBottom: '32px' }}>

          {/* Outer ring */}
          <div style={{
            position: 'absolute', inset: '-2px',
            borderRadius: '50%',
            background: 'conic-gradient(from 0deg, #0066FF, #64FFDA, #0066FF)',
            opacity: phase >= 1 ? 1 : 0,
            transition: 'opacity .6s ease',
            padding: '2px',
          }}>
            <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#0A192F' }} />
          </div>

          {/* Avatar */}
          <img
            src={avatar}
            alt="Your avatar"
            style={{
              position: 'absolute',
              inset: '6px',
              width: 'calc(100% - 12px)',
              height: 'calc(100% - 12px)',
              borderRadius: '50%',
              objectFit: 'cover',
              opacity: 0,
              ...(phase >= 1 ? { animation: 'avatarPop .65s cubic-bezier(.34,1.56,.64,1) forwards' } : {}),
            }}
          />

          {/* Orbiting dots — only show after phase 3 */}
          {phase >= 3 && (
            <>
              <div className="dot-1" />
              <div className="dot-2" />
            </>
          )}
        </div>

        {/* "Welcome back" */}
        <div style={{
          fontSize: '15px',
          fontWeight: '500',
          color: '#8892B0',
          letterSpacing: '3px',
          textTransform: 'uppercase',
          marginBottom: '10px',
          opacity: 0,
          ...(phase >= 1 ? { animation: 'fadeUp .55s cubic-bezier(.22,1,.36,1) forwards' } : {}),
        }}>
          Welcome back
        </div>

        {/* Username */}
        <div style={{
          fontSize: '46px',
          fontWeight: '800',
          letterSpacing: '-1.5px',
          lineHeight: 1.1,
          marginBottom: '18px',
          opacity: 0,
          ...(phase >= 2 ? { animation: 'fadeUp .55s cubic-bezier(.22,1,.36,1) forwards' } : {}),
        }}>
          <span className={phase >= 2 ? 'shimmer-text' : ''}>
            @{username}
          </span>
        </div>

        {/* Tagline */}
        <div style={{
          fontSize: '15px',
          color: '#4A5568',
          letterSpacing: '.3px',
          marginBottom: '48px',
          opacity: 0,
          ...(phase >= 3 ? { animation: 'fadeUp .5s cubic-bezier(.22,1,.36,1) forwards' } : {}),
        }}>
          Your conversations are waiting for you
        </div>

        {/* Progress bar */}
        <div style={{
          width: '220px',
          opacity: phase >= 4 ? 1 : 0,
          transition: 'opacity .4s ease',
        }}>
          <div style={{
            height: '2px',
            background: 'rgba(255,255,255,.06)',
            borderRadius: '2px',
            overflow: 'hidden',
          }}>
            <div style={{
              height: '100%',
              width: `${progress}%`,
              borderRadius: '2px',
              background: 'linear-gradient(90deg, #0066FF, #64FFDA)',
              transition: 'width 16ms linear',
            }} />
          </div>
          <div style={{
            marginTop: '10px',
            fontSize: '11px',
            color: '#4A5568',
            letterSpacing: '1.5px',
            textTransform: 'uppercase',
          }}>
            Taking you to Gapshap
          </div>
        </div>

      </div>

      {/* Corner branding */}
      <div style={{
        position: 'absolute',
        bottom: '28px',
        left: '50%',
        transform: 'translateX(-50%)',
        fontSize: '12px',
        color: 'rgba(136,146,176,.25)',
        letterSpacing: '1px',
        opacity: phase >= 4 ? 1 : 0,
        transition: 'opacity .6s ease',
      }}>
        GAPSHAP
      </div>
    </div>
  );
}