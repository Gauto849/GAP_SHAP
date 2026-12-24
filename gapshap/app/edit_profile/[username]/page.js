"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';

const SOCKET_SERVER_URL = "http://localhost:5000";

export default function EditProfilePage() {
  const router = useRouter();
  const { data: session, status, update } = useSession();
  const fileInputRef = useRef(null);

  const [bio, setBio] = useState('');
  const [username, setUsername] = useState('');
  const [pfpUrl, setPfpUrl] = useState('');
  const [pfpPreview, setPfpPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Username availability check state
  const [usernameStatus, setUsernameStatus] = useState(''); // '', 'checking', 'available', 'taken', 'same'
  const originalUsernameRef = useRef('');

  const [saveHovered, setSaveHovered] = useState(false);
  const [backHovered, setBackHovered] = useState(false);
  const [avatarHovered, setAvatarHovered] = useState(false);

  // Hydrate form with current profile data
  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.push('/');
      return;
    }

    async function loadProfile() {
      try {
        const email = session?.user?.email;
        if (!email) return;

        const res = await fetch(`${SOCKET_SERVER_URL}/api/users/profile/${encodeURIComponent(email)}`);
        const data = await res.json();

        setBio(data.bio || '');
        setUsername(data.username || '');
        originalUsernameRef.current = data.username || '';
        setPfpUrl(data.image || '');
        setPfpPreview(data.image || '');
      } catch (err) {
        console.error("Failed to load profile for editing:", err);
        setError("Could not load your current profile data.");
      }
    }

    loadProfile();
  }, [status, session, router]);

  // Debounced username availability check (skips check if unchanged)
  useEffect(() => {
    const trimmed = username.trim();

    if (!trimmed) {
      setUsernameStatus('');
      return;
    }

    if (trimmed === originalUsernameRef.current) {
      setUsernameStatus('same');
      return;
    }

    setUsernameStatus('checking');
    const delay = setTimeout(async () => {
      try {
        const res = await fetch(`${SOCKET_SERVER_URL}/api/users/check-username?username=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        setUsernameStatus(data.available ? 'available' : 'taken');
      } catch (err) {
        setUsernameStatus('');
      }
    }, 400);

    return () => clearTimeout(delay);
  }, [username]);

  const handlePfpSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Local instant preview while upload runs
    setPfpPreview(URL.createObjectURL(file));
    setUploading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('pfp', file);

      const res = await fetch(`${SOCKET_SERVER_URL}/api/users/upload-pfp`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) throw new Error("Upload failed");

      const data = await res.json();
      setPfpUrl(data.url);
    } catch (err) {
      console.error("Avatar upload error:", err);
      setError("Failed to upload profile picture. Try a smaller image (max 2MB).");
      setPfpPreview(pfpUrl); // revert preview on failure
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setError("Username cannot be empty.");
      return;
    }
    if (usernameStatus === 'taken') {
      setError("That username is already taken.");
      return;
    }

    setSaving(true);

    try {
      const email = session.user.email;

      // 1. Persist username + pfp (this route also handles initial account creation fields)
      const usernameRes = await fetch(`${SOCKET_SERVER_URL}/api/users/update-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          username: trimmedUsername,
          pfp: pfpUrl,
          bio: bio.trim()
        })
      });

      if (!usernameRes.ok) {
        const errData = await usernameRes.json();
        throw new Error(errData.error || "Failed to update username/avatar.");
      }

      // 2. Persist bio (also covered above, but kept for parity with your existing route split)
      await fetch(`${SOCKET_SERVER_URL}/api/users/update-profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, bio: bio.trim() })
      });

      // 3. Refresh the NextAuth JWT/session so the new username & avatar show immediately
      await update({ username: trimmedUsername, image: pfpUrl });

      originalUsernameRef.current = trimmedUsername;
      setSuccessMsg("Profile updated successfully!");

      setTimeout(() => {
        router.push(`/profile/${encodeURIComponent(trimmedUsername)}`);
      }, 700);

    } catch (err) {
      console.error("Save profile error:", err);
      setError(err.message || "Something went wrong while saving your profile.");
    } finally {
      setSaving(false);
    }
  };

  if (status === "loading") {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0A192F' }}>
        <span style={{ color: '#64FFDA', fontFamily: 'monospace', fontSize: '14px' }}>Loading editor...</span>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px 15px', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#F4F6FA', backgroundColor: '#0A192F', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>

      <div style={{ width: '100%', maxWidth: '480px', backgroundColor: '#172A45', border: '1px solid rgba(0, 102, 255, 0.25)', borderRadius: '16px', padding: '35px', boxShadow: '0 20px 40px rgba(2, 12, 27, 0.7)', position: 'relative', overflow: 'hidden' }}>

        <div style={{ position: 'absolute', top: '-80px', right: '-80px', width: '200px', height: '200px', background: 'radial-gradient(circle, rgba(100, 255, 218, 0.12) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {/* Back button */}
        <button
          onClick={() => router.push(`/profile/${encodeURIComponent(originalUsernameRef.current || 'me')}`)}
          onMouseEnter={() => setBackHovered(true)}
          onMouseLeave={() => setBackHovered(false)}
          style={{
            background: backHovered ? 'rgba(100, 255, 218, 0.1)' : 'transparent',
            border: backHovered ? '1px solid #64FFDA' : '1px solid rgba(136, 146, 176, 0.3)',
            color: backHovered ? '#64FFDA' : '#8892B0',
            padding: '8px 16px',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '500',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            transform: backHovered ? 'translateX(-4px)' : 'translateX(0)',
            marginBottom: '25px'
          }}
        >
          ← Back to Profile
        </button>

        <h2 style={{ margin: '0 0 25px 0', fontSize: '22px', fontWeight: '700' }}>
          Edit Profile
        </h2>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>

          {/* Avatar upload */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
            <div
              onClick={() => fileInputRef.current?.click()}
              onMouseEnter={() => setAvatarHovered(true)}
              onMouseLeave={() => setAvatarHovered(false)}
              style={{
                position: 'relative',
                cursor: 'pointer',
                transform: avatarHovered ? 'scale(1.05)' : 'scale(1)',
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)'
              }}
              title="Click to change profile picture"
            >
              <img
                src={pfpPreview || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(session?.user?.email || 'Me')}`}
                alt="Avatar preview"
                style={{
                  width: '100px',
                  height: '100px',
                  borderRadius: '50%',
                  border: avatarHovered ? '3px solid #64FFDA' : '3px solid #0066FF',
                  background: '#0A192F',
                  padding: '4px',
                  objectFit: 'cover',
                  opacity: uploading ? 0.5 : 1,
                  transition: 'all 0.3s ease'
                }}
              />
              {uploading && (
                <div style={{
                  position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <div style={{
                    width: '24px', height: '24px',
                    border: '3px solid rgba(100, 255, 218, 0.2)',
                    borderTop: '3px solid #64FFDA',
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite'
                  }} />
                </div>
              )}
              <span style={{
                position: 'absolute', bottom: '-2px', right: '-2px',
                backgroundColor: '#0066FF', color: '#fff',
                width: '28px', height: '28px', borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '13px', border: '2px solid #172A45'
              }}>
                ✎
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePfpSelect}
              style={{ display: 'none' }}
            />
            <span style={{ fontSize: '12px', color: '#8892B0' }}>Click avatar to upload (max 2MB)</span>
            <style dangerouslySetInnerHTML={{__html: `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}} />
          </div>

          {/* Username field */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', color: '#8892B0', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Choose a username"
              style={{
                border: `1px solid ${usernameStatus === 'taken' ? '#FF6B6B' : usernameStatus === 'available' ? '#64FFDA' : 'rgba(136, 146, 176, 0.3)'}`,
                borderRadius: '8px',
                padding: '12px',
                background: '#0A192F',
                color: '#F4F6FA',
                fontSize: '14px',
                outline: 'none'
              }}
            />
            {usernameStatus === 'checking' && <span style={{ fontSize: '12px', color: '#8892B0' }}>Checking availability...</span>}
            {usernameStatus === 'available' && <span style={{ fontSize: '12px', color: '#64FFDA' }}>✓ Username available</span>}
            {usernameStatus === 'taken' && <span style={{ fontSize: '12px', color: '#FF6B6B' }}>✕ Username already taken</span>}
          </div>

          {/* Bio field */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', color: '#8892B0', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Bio
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 160))}
              placeholder="Tell people a bit about yourself..."
              rows={4}
              style={{
                border: '1px solid rgba(136, 146, 176, 0.3)',
                borderRadius: '8px',
                padding: '12px',
                background: '#0A192F',
                color: '#F4F6FA',
                fontSize: '14px',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'inherit'
              }}
            />
            <span style={{ fontSize: '11px', color: '#8892B0', textAlign: 'right' }}>{bio.length}/160</span>
          </div>

          {error && (
            <div style={{ background: 'rgba(255, 107, 107, 0.1)', border: '1px solid #FF6B6B', borderRadius: '8px', padding: '10px 14px', color: '#FF6B6B', fontSize: '13px' }}>
              {error}
            </div>
          )}

          {successMsg && (
            <div style={{ background: 'rgba(100, 255, 218, 0.1)', border: '1px solid #64FFDA', borderRadius: '8px', padding: '10px 14px', color: '#64FFDA', fontSize: '13px' }}>
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || uploading || usernameStatus === 'taken'}
            onMouseEnter={() => setSaveHovered(true)}
            onMouseLeave={() => setSaveHovered(false)}
            style={{
              width: '100%',
              padding: '14px',
              backgroundColor: (saving || uploading || usernameStatus === 'taken') ? '#3A4F70' : (saveHovered ? '#64FFDA' : '#0066FF'),
              color: (saveHovered && !saving && !uploading) ? '#0A192F' : '#FFFFFF',
              border: 'none',
              borderRadius: '10px',
              fontSize: '15px',
              fontWeight: '600',
              cursor: (saving || uploading || usernameStatus === 'taken') ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>

        </form>
      </div>
    </div>
  );
}