'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';

const SOCKET_SERVER_URL = "http://localhost:5000";

export default function CreateAccountPage() {
  const { data: session, update } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter(); 
  
  const email = searchParams.get('email') || '';
  const fileInputRef = useRef(null);

  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [pfpUrl, setPfpUrl] = useState('https://api.dicebear.com/7.x/bottts/svg?seed=Gapshap');
  const [isCustomPic, setIsCustomPic] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [error, setError] = useState('');
  
  const [usernameStatus, setUsernameStatus] = useState(''); 
  const [isButtonDisabled, setIsButtonDisabled] = useState(true);

  // Set initial fallback avatar variant on mount
  useEffect(() => {
    const randomSeed = Math.random().toString(36).substring(7);
    setPfpUrl(`https://api.dicebear.com/7.x/bottts/svg?seed=${randomSeed}`);
  }, []);

  // Debounced Username Availability Checker
  useEffect(() => {
    const trimmedName = username.trim();
    if (!trimmedName) { 
      setUsernameStatus(''); 
      setIsButtonDisabled(true); 
      return; 
    }
    
    setUsernameStatus('checking');
    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch(`${SOCKET_SERVER_URL}/api/users/check-username?username=${encodeURIComponent(trimmedName)}`);
        const data = await res.json();
        if (data.available) { 
          setUsernameStatus('available'); 
          setIsButtonDisabled(false); 
        } else { 
          setUsernameStatus('taken'); 
          setIsButtonDisabled(true); 
        }
      } catch (err) { 
        setUsernameStatus(''); 
        setIsButtonDisabled(true);
      }
    }, 400);
    
    return () => clearTimeout(delayDebounceFn);
  }, [username]);

  // Handle custom picture upload directly to backend to get short URL reference string
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setError('Profile picture size must be less than 2MB.');
      return;
    }

    const formData = new FormData();
    formData.append('pfp', file);

    try {
      setUploadingImg(true);
      setError('');
      
      const res = await fetch(`${SOCKET_SERVER_URL}/api/users/upload-pfp`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        setPfpUrl(data.url); // Light-weight short URL link string e.g., http://localhost:5000/uploads/...
        setIsCustomPic(true);
      } else {
        throw new Error(data.error || 'Failed to upload image.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    
    if (!email) {
      setError('Missing authentication email context. Please sign in again.');
      return;
    }
    if (usernameStatus !== 'available') {
      setError('Please select an available username handle.');
      return;
    }
    
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${SOCKET_SERVER_URL}/api/users/update-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          email: email.toLowerCase().trim(), 
          username: username.toLowerCase().trim(), 
          pfp: pfpUrl,
          bio: bio.trim()
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to complete profile configuration.');
      }

      await update({
        username: username.toLowerCase().trim(),
        image: pfpUrl
      });

      router.push('/chat');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        :root {
          --bg-main: #060d1a;
          --bg-card: rgba(14, 26, 48, 0.45);
          --border-glow: #0077ff;
          --accent-cyan: #3dfed2;
          --accent-blue: #0066ff;
          --text-primary: #f8fafc;
          --text-secondary: #94a3b8;
          --text-muted: #64748b;
        }

        .paradise-container {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 100vh;
          min-height: 100dvh;
          background: radial-gradient(circle at 50% 10%, #0c1e3d 0%, var(--bg-main) 70%);
          font-family: system-ui, -apple-system, sans-serif;
          padding: clamp(16px, 5vh, 40px) clamp(12px, 4vw, 20px);
          box-sizing: border-box;
        }

        .glass-card {
          background: var(--bg-card);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(0, 119, 255, 0.25);
          box-shadow: 0 20px 50px rgba(2, 6, 12, 0.7), inset 0 1px 0 rgba(255,255,255,0.05);
          border-radius: 20px;
          padding: clamp(20px, 6vw, 40px);
          box-sizing: border-box;
          min-width: 0;
          overflow-wrap: anywhere;
          width: 100%;
          max-width: 440px;
        }

        .input-glow-field {
          width: 100%;
          border: 1px solid rgba(148, 163, 184, 0.15);
          border-radius: 10px;
          padding: 14px 16px;
          background: rgba(4, 10, 20, 0.6);
          color: var(--text-primary);
          font-size: 15px;
          outline: none;
          box-sizing: border-box;
          transition: all 0.25s ease;
        }

        .input-glow-field:focus {
          border-color: var(--accent-blue);
          background: rgba(4, 10, 20, 0.9);
          box-shadow: 0 0 0 3px rgba(0, 102, 255, 0.15);
        }

        .textarea-glow-field {
          resize: none;
          height: 85px;
          font-family: inherit;
        }

        .btn-primary-glow {
          width: 100%;
          border: none;
          border-radius: 10px;
          padding: 15px;
          font-weight: 600;
          font-size: 15px;
          letter-spacing: 0.2px;
          transition: all 0.2s ease;
          background: linear-gradient(135deg, var(--accent-blue) 0%, #004ecc 100%);
          color: #ffffff;
          cursor: pointer;
          box-shadow: 0 4px 15px rgba(0, 102, 255, 0.3);
        }

        .btn-primary-glow:disabled {
          background: rgba(14, 26, 48, 0.8);
          color: var(--text-muted);
          border: 1px solid rgba(255,255,255,0.03);
          cursor: not-allowed;
          box-shadow: none;
        }

        .avatar-hover-trigger {
          position: relative;
          cursor: pointer;
        }

        .avatar-overlay-panel {
          position: absolute;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(4, 10, 20, 0.75);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.2s ease;
          color: #ffffff;
          font-size: 12px;
          font-weight: 500;
          border: 2px solid var(--accent-blue);
        }

        .avatar-hover-trigger:hover .avatar-overlay-panel {
          opacity: 1;
        }

        .control-pill-btn {
          background: rgba(0, 102, 255, 0.06);
          border: 1px solid rgba(0, 102, 255, 0.3);
          color: #8cb4ff;
          padding: 6px 14px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .control-pill-btn:hover {
          background: rgba(0, 102, 255, 0.15);
          border-color: var(--accent-blue);
          color: var(--text-primary);
        }

        .error-banner {
          background: rgba(239, 68, 68, 0.08);
          color: #fca5a5;
          padding: 14px 16px;
          border-radius: 10px;
          font-size: 13px;
          margin-bottom: 24px;
          border: 1px solid rgba(239, 68, 68, 0.25);
        }

        @media (pointer: coarse) {
          .input-glow-field { font-size: 16px; }
          .control-pill-btn { min-height: 40px; }
        }
      `}} />

      <div className="paradise-container">
        <form onSubmit={handleCreateAccount} className="glass-card">
          <h2 style={{ color: 'var(--text-primary)', margin: '0 0 6px 0', fontSize: '26px', fontWeight: '700', letterSpacing: '-0.5px' }}>
            Set Up Profile
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: '0 0 30px 0', lineHeight: '1.5' }}>
            Finalize your details for <span style={{ color: 'var(--accent-cyan)', fontWeight: '500' }}>{email || 'your account'}</span>
          </p>

          {error && (
            <div className="error-banner">
              ⚠️ {error}
            </div>
          )}

          {/* DUAL CUSTOM PIC UPLOADER + RANDOMIZER SYSTEM */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '32px', gap: '14px' }}>
            <input 
              type="file" 
              ref={fileInputRef} 
              accept="image/*" 
              onChange={handleFileChange} 
              style={{ display: 'none' }} 
            />
            
            <div className="avatar-hover-trigger" onClick={() => !uploadingImg && fileInputRef.current?.click()}>
              <img 
                src={pfpUrl} 
                alt="Avatar Preview" 
                style={{ 
                  width: '96px', 
                  height: '96px', 
                  borderRadius: '50%', 
                  border: isCustomPic ? '2px solid var(--accent-cyan)' : '2px solid var(--accent-blue)', 
                  background: '#040a14', 
                  objectFit: 'cover',
                  padding: '4px',
                  boxShadow: '0 0 20px rgba(0, 102, 255, 0.2)',
                  opacity: uploadingImg ? 0.5 : 1
                }} 
              />
              <div className="avatar-overlay-panel">
                {uploadingImg ? "Uploading..." : "📸 Upload"}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px' }}>
              <button 
                type="button" 
                disabled={uploadingImg}
                className="control-pill-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingImg ? 'Uploading...' : '💾 Upload Custom Pic'}
              </button>
              
              <button 
                type="button" 
                disabled={uploadingImg}
                className="control-pill-btn"
                onClick={() => {
                  const freshSeed = Math.random().toString(36).substring(7);
                  setPfpUrl(`https://api.dicebear.com/7.x/bottts/svg?seed=${freshSeed}`);
                  setIsCustomPic(false);
                }} 
              >
                🎲 Roll Bot Variant
              </button>
            </div>
          </div>

          {/* HANDLE SELECTION */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ color: 'var(--text-primary)', display: 'block', fontSize: '14px', marginBottom: '8px', fontWeight: '500' }}>
              Choose a unique handle
            </label>
            <input 
              type="text" 
              required 
              minLength={2}
              value={username} 
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              placeholder="e.g. gautam_dev" 
              className="input-glow-field"
            />
            
            <div style={{ marginTop: '8px', fontSize: '13px', minHeight: '18px' }}>
              {usernameStatus === 'checking' && <span style={{ color: 'var(--text-secondary)' }}>Checking handle...</span>}
              {usernameStatus === 'available' && <span style={{ color: 'var(--accent-cyan)' }}>✨ That handle is available!</span>}
              {usernameStatus === 'taken' && <span style={{ color: '#fca5a5' }}>✕ This handle is already taken</span>}
            </div>
          </div>

          {/* BIO CONFIGURATION */}
          <div style={{ marginBottom: '32px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label style={{ color: 'var(--text-primary)', fontSize: '14px', fontWeight: '500' }}>
                Write a short bio <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>(Optional)</span>
              </label>
              <span style={{ color: bio.length >= 160 ? '#fca5a5' : 'var(--text-muted)', fontSize: '12px' }}>
                {bio.length}/160
              </span>
            </div>
            <textarea 
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell the community something cool about yourself..." 
              className="input-glow-field textarea-glow-field"
            />
          </div>

          <button 
            type="submit" 
            disabled={loading || uploadingImg || isButtonDisabled} 
            className="btn-primary-glow"
          >
            {loading ? 'Creating Gapshap Account...' : 'Finish Onboarding'}
          </button>
        </form>
      </div>
    </>
  );
}