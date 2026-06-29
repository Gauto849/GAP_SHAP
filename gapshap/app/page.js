import Link from 'next/link';
// Import the clean server functions we split into actions.js
import { handleGoogleSignIn, handleGitHubSignIn, handleSignOut } from './actions';

export default function GapshapLandingPage({ session }) {
  
  return (

    <>
    
    <div style={{ 
      minHeight: '100vh',
      padding: '40px', 
      fontFamily: 'sans-serif', // Clean, user-friendly modern interface typography
      color: '#F4F6FA', // Frost White primary text
      backgroundColor: '#0A192F', // Deep Sapphire canvas background
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      overflow: 'hidden'
    }}>
      
      {/* INJECTING GLOW KEYFRAME ANIMATION FOR THE BRANDING */}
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
      `}} />

      {/* HEADER HERO AREA */}
      <div style={{ textAlign: 'center', marginBottom: '35px', zIndex: 2 }}>
        <h1 style={{ 
          fontSize: '3.2rem', 
          margin: '0 0 ',
          margin: '0 0 12px 0',
          fontWeight: '800',
          letterSpacing: '-0.5px',
          animation: 'sapphireGlow 3.5s infinite ease-in-out' // Smooth radiant shimmer
        }}>
          Gapshap
        </h1>
        <p style={{ color: '#8892B0', fontSize: '16px', margin: 0, fontWeight: '400', maxWidth: '360px', lineHeight: '1.5' }}>
          Connect instantly, chat freely. Your clean space for real-time conversations.
        </p>
      </div>

      <hr style={{ width: '100%', maxWidth: '440px', borderColor: '#172A45', marginBottom: '30px', borderWidth: '1px', borderStyle: 'solid' }} />

      {session ? (
        /* ========================================================
           STATE 1: USER IS AUTHENTICATED
           ======================================================== */
        <div style={{ 
          backgroundColor: '#172A45', // Midnight Cobalt Panel Surface
          border: '1px solid #0066FF', // Solid Sapphire Accent Border
          borderRadius: '12px',
          padding: '30px', 
          width: '100%',
          maxWidth: '440px',
          boxShadow: '0 20px 40px -15px rgba(2, 12, 27, 0.5)',
          zIndex: 2
        }}>
          <p style={{ color: '#8892B0', margin: '0 0 8px 0', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Welcome Back
          </p>
          <p style={{ 
            fontSize: '15px', 
            color: '#64FFDA', // Glowing feedback profile confirmation
            background: '#0A192F', 
            padding: '14px', 
            borderLeft: '4px solid #0066FF',
            margin: '0 0 25px 0',
            borderRadius: '4px',
            wordBreak: 'break-all',
            fontWeight: '500'
          }}>
            {session.user?.email}
          </p>
          
          <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
            <Link href="/chat" style={{ flex: 2, textDecoration: 'none' }}>
              <button style={{ 
                width: '100%',
                padding: '14px', 
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '15px',
                background: '#0066FF', // Vibrant Sapphire core button
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '8px',
                boxShadow: '0 4px 14px rgba(0, 102, 255, 0.35)',
                transition: 'all 0.2s ease-in-out'
              }}>
                Open Chat Room →
              </button>
            </Link>

            <form action={handleSignOut} style={{ flex: 1 }}>
              <button 
                type="submit" 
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
        <div style={{ 
          backgroundColor: '#172A45', // Midnight Cobalt Panel Surface
          border: '1px solid rgba(0, 102, 255, 0.3)', // Subtle dark sapphire border frame
          borderRadius: '12px',
          padding: '35px 30px', 
          width: '100%',
          maxWidth: '400px',
          boxShadow: '0 20px 40px -15px rgba(2, 12, 27, 0.5)',
          zIndex: 2
        }}>
          <h3 style={{ margin: '0 0 10px 0', color: '#F4F6FA', fontSize: '20px', fontWeight: '600' }}>
            Get Started
          </h3>
          <p style={{ fontSize: '14px', color: '#8892B0', margin: '0 0 25px 0', lineHeight: '1.4' }}>
            Sign in with a provider below to jump straight into your conversations.
          </p>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            
            {/* Clean OAuth execution forms pointing to actions handler endpoints */}
            <form action={handleGoogleSignIn}>
              <button 
                type="submit" 
                style={{ 
                  width: '100%', 
                  padding: '14px', 
                  cursor: 'pointer', 
                  fontWeight: '500',
                  fontSize: '14px',
                  textAlign: 'center', 
                  border: '1px solid #0066FF', 
                  background: '#0A192F', 
                  color: '#F4F6FA',
                  borderRadius: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                Continue with Google
              </button>
            </form>
            
            <form action={handleGitHubSignIn}>
              <button 
                type="submit" 
                style={{ 
                  width: '100%', 
                  padding: '14px', 
                  cursor: 'pointer', 
                  fontWeight: '500',
                  fontSize: '14px',
                  textAlign: 'center', 
                  border: '1px solid #172A45', 
                  background: '#020C1B', // Deeper base contrast block 
                  color: '#F4F6FA',
                  borderRadius: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                Continue with GitHub
              </button>
            </form>

          </div>
        </div>
      )}

      {/* FOOTER DETAIL */}
      <div style={{ 
        position: 'absolute', 
        bottom: '20px', 
        color: '#8892B0', 
        fontSize: '12px', 
        userSelect: 'none',
        zIndex: 1,
        letterSpacing: '0.3px'
      }}>
        Gapshap © 2026 // Secure Messaging Platform
      </div>
    </div>
    
    </>
  );
}