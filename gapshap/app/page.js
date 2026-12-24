
import Link from 'next/link';
// Import the clean server functions we split into actions.js
import { handleGoogleSignIn, handleGitHubSignIn, handleSignOut } from './actions';
import { auth } from '../auth';
import { redirect } from 'next/navigation';



  
export default async function GapshapLandingPage({ session }) {
  

  const serv_session = await auth();

 
  // if (serv_session) {
  //   redirect("/welcome"); 
  // }
  
  return (

  <>
  {/* GLOBAL RESPONSIVE RULES & HOVER EFFECT TRIPPERS */}
  <style dangerouslySetInnerHTML={{__html: `
    @keyframes sapphireGlow {
      0% {
        text-shadow: 0 0 12px rgba(100, 255, 218, 0.25), 0 0 24px rgba(0, 102, 255, 0.2);
        color: #64FFDA;
      }
      50% {
        text-shadow: 0 0 24px rgba(100, 255, 218, 0.65), 0 0 48px rgba(0, 102, 255, 0.5);
        color: #0066FF;
      }
      100% {
        text-shadow: 0 0 12px rgba(100, 255, 218, 0.25), 0 0 24px rgba(0, 102, 255, 0.2);
        color: #64FFDA;
      }
    }

    /* Interactive button scaling rules */
    .btn-primary:hover {
      background: #0052cc !important;
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(0, 102, 255, 0.5) !important;
    }
    .btn-secondary:hover {
      border-color: #64FFDA !important;
      color: #64FFDA !important;
      transform: translateY(-2px);
    }
    .btn-oauth:hover {
      background: #172A45 !important;
      border-color: #64FFDA !important;
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(100, 255, 218, 0.1) !important;
    }

    /* Fluid font size adjustments across different physical devices */
    @media (max-width: 480px) {
      .hero-title { font-size: 2.4rem !important; }
      .hero-desc { font-size: 14px !important; }
      .auth-card { padding: 24px 20px !important; }
      .auth-actions { flex-direction: column !important; }
      .auth-actions > *, .auth-actions form { width: 100% !important; }
    }
  `}} />
  
  <div style={{ 
    minHeight: '100vh',
    padding: '24px 16px', // Scaled padding down to protect small phone interfaces
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', 
    color: '#F4F6FA', 
    backgroundColor: '#0A192F', 
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden'
  }}>
    
    {/* 🌌 AMBIENT BACKGROUND GLOW NODES */}
    <div style={{ position: 'absolute', top: '-10%', left: '-10%', width: '50vw', height: '50vw', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,102,255,0.15) 0%, transparent 70%)', zIndex: 1, pointerEvents: 'none' }} />
    <div style={{ position: 'absolute', bottom: '-10%', right: '-10%', width: '50vw', height: '50vw', borderRadius: '50%', background: 'radial-gradient(circle, rgba(100,255,218,0.08) 0%, transparent 70%)', zIndex: 1, pointerEvents: 'none' }} />

    {/* HEADER HERO AREA */}
    <div style={{ textAlign: 'center', marginBottom: '30px', zIndex: 2, width: '100%', maxWidth: '440px' }}>
      <h1 className="hero-title" style={{ 
        fontSize: '3.5rem', 
        margin: '0 0 12px 0',
        fontWeight: '800',
        letterSpacing: '-1px',
        animation: 'sapphireGlow 3.5s infinite ease-in-out'
      }}>
        Gapshap
      </h1>
      <p className="hero-desc" style={{ color: '#8892B0', fontSize: '16px', margin: '0 auto', fontWeight: '400', maxWidth: '90%', lineHeight: '1.6' }}>
        Connect instantly, chat freely. Your clean space for real-time conversations.
      </p>
    </div>

    <hr style={{ width: '100%', maxWidth: '440px', borderColor: 'rgba(23, 42, 69, 0.7)', marginBottom: '30px', borderWidth: '1px', borderStyle: 'solid' }} />

    {session ? (
      /* ========================================================
         STATE 1: USER IS AUTHENTICATED
         ======================================================== */
      <div className="auth-card" style={{ 
        backgroundColor: 'rgba(23, 42, 69, 0.7)', 
        backdropFilter: 'blur(8px)',
        border: '1px solid #0066FF', 
        borderRadius: '16px',
        padding: '32px', 
        width: '100%',
        maxWidth: '440px',
        boxShadow: '0 20px 40px -15px rgba(2, 12, 27, 0.7)',
        zIndex: 2,
        boxSizing: 'border-box'
      }}>
        <p style={{ color: '#8892B0', margin: '0 0 8px 0', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '1px' }}>
          Welcome Back
        </p>
        <p style={{ 
          fontSize: '14px', 
          color: '#64FFDA', 
          background: '#0A192F', 
          padding: '14px 16px', 
          borderLeft: '3px solid #0066FF',
          margin: '0 0 28px 0',
          borderRadius: '6px',
          wordBreak: 'break-all',
          fontWeight: '500',
          fontFamily: 'monospace',
          border: '1px solid rgba(0, 102, 255, 0.2)',
          borderLeftWidth: '4px'
        }}>
          {session.user?.email}
        </p>
        
        <div className="auth-actions" style={{ display: 'flex', gap: '12px', alignItems: 'center', width: '100%' }}>
          <Link href="/chat" style={{ flex: 2, textDecoration: 'none' }}>
            <button className="btn-primary" style={{ 
              width: '100%',
              padding: '14px', 
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '15px',
              background: '#0066FF', 
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              boxShadow: '0 4px 14px rgba(0, 102, 255, 0.35)',
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}>
              Open Chat Room →
            </button>
          </Link>

          <form action={handleSignOut} style={{ flex: 1 }}>
            <button 
              type="submit" 
              className="btn-secondary"
              style={{ 
                width: '100%',
                padding: '14px', 
                cursor: 'pointer', 
                fontWeight: '500',
                fontSize: '14px',
                background: 'transparent', 
                border: '1px solid #8892B0', 
                color: '#8892B0',
                borderRadius: '8px',
                transition: 'all 0.2s ease'
              }}
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>
    ) : (
      /* ========================================================
         STATE 2: GUEST / SIGN IN SCREEN
         ======================================================== */
      <div className="auth-card" style={{ 
        backgroundColor: 'rgba(23, 42, 69, 0.7)', 
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(0, 102, 255, 0.25)', 
        borderRadius: '16px',
        padding: '35px 32px', 
        width: '100%',
        maxWidth: '440px',
        boxShadow: '0 20px 40px -15px rgba(2, 12, 27, 0.7)',
        zIndex: 2,
        boxSizing: 'border-box'
      }}>
        <h3 style={{ margin: '0 0 8px 0', color: '#F4F6FA', fontSize: '22px', fontWeight: '600', letterSpacing: '-0.3px' }}>
          Get Started
        </h3>
        <p style={{ fontSize: '14px', color: '#8892B0', margin: '0 0 28px 0', lineHeight: '1.5' }}>
          Sign in with a provider below to jump straight into your conversations.
        </p>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          {/* GOOGLE SIGN IN BUTTON */}
          <form action={handleGoogleSignIn}>
            <button 
              type="submit" 
              className="btn-oauth"
              style={{ 
                width: '100%', 
                padding: '14px 16px', 
                cursor: 'pointer', 
                fontWeight: '500',
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                border: '1px solid rgba(255, 255, 255, 0.08)', 
                background: '#0A192F', 
                color: '#F4F6FA',
                borderRadius: '8px',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>
          </form>
          
          {/* GITHUB SIGN IN BUTTON */}
          <form action={handleGitHubSignIn}>
            <button 
              type="submit" 
              className="btn-oauth"
              style={{ 
                width: '100%', 
                padding: '14px 16px', 
                cursor: 'pointer', 
                fontWeight: '500',
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                border: '1px solid rgba(255, 255, 255, 0.08)', 
                background: '#020C1B', 
                color: '#F4F6FA',
                borderRadius: '8px',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
              </svg>
              Continue with GitHub
            </button>
          </form>

        </div>
      </div>
    )}

    {/* FOOTER DETAIL */}
    <div style={{ 
      marginTop: '40px',
      color: '#4A5568', 
      fontSize: '12px', 
      userSelect: 'none',
      zIndex: 2,
      letterSpacing: '0.5px',
      fontFamily: 'monospace',
      textAlign: 'center'
    }}>
      Gapshap // Secure Messaging Platform // 2026
    </div>
  </div>
</>
  );
}