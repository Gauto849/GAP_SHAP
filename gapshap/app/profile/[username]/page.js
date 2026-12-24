"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';

export default function UserProfilePage({ params }) {
  const router = useRouter();
  
  // 1. Core Data & Async Lifecycle States
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const { data: session, status } = useSession();
  const [hoveredCard, setHoveredCard] = useState(null);
  const [backHovered, setBackHovered] = useState(false);
  const [avatarHovered, setAvatarHovered] = useState(false);
  const [btnHovered, setBtnHovered] = useState(false);
  const [followBtnHovered, setFollowBtnHovered] = useState(false);

  // Safely unwrapping dynamic path parameters
  const unwrappedParams = React.use ? React.use(params) : params;
  const usernameParam = unwrappedParams?.username;
  
  const isOwnProfile = !usernameParam || usernameParam.toLowerCase() === (session?.user?.username);

 useEffect(() => {
    // Wait for the session to resolve before fetching, so viewerEmail isn't empty on first load
    if (status === "loading") return;

    async function fetchUserProfile() {
      try {
        setLoading(true);
        setError(null);

        const viewerEmail = session?.user?.email || '';
        const endpoint = `http://localhost:5000/api/users/profile/${encodeURIComponent(usernameParam)}?viewerEmail=${encodeURIComponent(viewerEmail)}`;
        
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch profile node data (Status: ${response.status})`);
        }

        const data = await response.json();
        setProfileData(data);
        setFollowerCount(data.followers?.length || data.followersCount || 0);
        setIsFollowing(data.isFollowing || false);
      } catch (err) {
        console.error("Profile Fetch Error:", err);
        setError(err.message || "An unresolved exception occurred while syncing profile data.");
      } finally {
        setLoading(false);
      }
    }

    fetchUserProfile();
  }, [usernameParam, isOwnProfile, status, session]);

  // Toggle dynamic network relation pipeline locally
  const handleFollowToggle = async () => {
  try {
    const response = await fetch(`http://localhost:5000/api/users/profile/${encodeURIComponent(usernameParam)}/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentUserEmail: session?.user?.email })
    });

    if (!response.ok) throw new Error("Network relationship adjustment failed");
    
    const data = await response.json();
    
    // Smoothly apply state directly returned by our database source engine
    setIsFollowing(data.isFollowing);
    setFollowerCount(prev => data.isFollowing ? prev + 1 : prev - 1);
  } catch (err) {
    console.error("Relation adjustment exception:", err);
  }
};
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0A192F', gap: '15px' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid rgba(0, 102, 255, 0.2)', borderTop: '3px solid #64FFDA', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ fontSize: '14px', color: '#64FFDA', fontFamily: 'monospace' }}>Syncing Node profile...</span>
        <style dangerouslySetInnerHTML={{__html: `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}} />
      </div>
    );
  }

  if (error || !profileData) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0A192F', padding: '20px', textAlign: 'center' }}>
        <div style={{ backgroundColor: '#172A45', border: '1px solid #FF6B6B', borderRadius: '12px', padding: '30px', maxWidth: '400px', width: '100%' }}>
          <h3 style={{ color: '#FF6B6B', margin: '0 0 10px 0' }}>Data Core Fault</h3>
          <p style={{ color: '#8892B0', fontSize: '14px', lineHeight: '1.5', marginBottom: '20px' }}>{error || "Profile data packet could not be verified."}</p>
          <button onClick={() => router.push('/chat')} style={{ background: 'transparent', border: '1px solid #0066FF', color: '#F4F6FA', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}>Return to Feed</button>
        </div>
      </div>
    );
  }

  const displayName = profileData.username || usernameParam || "Unknown Client";
  const displayEmail = profileData.email || "Hidden Protocol";
  const displayBio = profileData.bio || (isOwnProfile ? "No bio configuration compiled yet. Click edit to append user parameters." : "This node has chosen to keep their profile bio classified.");
  const nodeRank = profileData.rank || (isOwnProfile ? "Alpha Core" : "Verified Node");
  const connectionStatus = profileData.isOnline ? "ONLINE" : "OFFLINE";

  return (
    <div style={{ padding: '20px 15px', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#F4F6FA', backgroundColor: '#0A192F', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      
      {/* GLOBAL RESPONSIBILITY CSS MEDIA QUERY BLOCK */}
      <style dangerouslySetInnerHTML={{__html: `
        .responsive-card { width: 100%; max-width: 520px; transition: all 0.3s ease; }
        .responsive-metrics-grid { display: flex; flex-direction: row; gap: 16px; margin-bottom: 35px; width: 100%; }
        .metric-box { flex: 1; min-width: 140px; }
        @media (max-width: 480px) {
          .responsive-metrics-grid { flex-direction: column; gap: 12px; }
          .responsive-card { padding: 20px !important; }
        }
      `}} />

      {/* COMPONENT WRAPPER PANELS */}
      <div className="responsive-card" style={{ backgroundColor: '#172A45', border: '1px solid rgba(0, 102, 255, 0.25)', borderRadius: '16px', padding: '35px', boxShadow: '0 20px 40px rgba(2, 12, 27, 0.7)', position: 'relative', overflow: 'hidden' }}>
        
        <div style={{ position: 'absolute', top: '-80px', right: '-80px', width: '200px', height: '200px', background: 'radial-gradient(circle, rgba(100, 255, 218, 0.12) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {/* 🔙 BACK CONTROL -> FORWARDS TO BASE CHAT STREAM */}
        <button
          onClick={() => router.push('/chat')}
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
            marginBottom: '30px'
          }}
        >
          ← Return to Chat
        </button>

        {/* PROFILE CARD IDENTIFICATION HEADER */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '30px' }}>
          
          <div
            onMouseEnter={() => setAvatarHovered(true)}
            onMouseLeave={() => setAvatarHovered(false)}
            style={{
              position: 'relative',
              cursor: 'pointer',
              transform: avatarHovered ? 'scale(1.06) rotate(2deg)' : 'scale(1) rotate(0deg)',
              transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
              marginBottom: '20px'
            }}
          >
            <img
              src={profileData.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`}
              alt="User Avatar"
              style={{
                width: '110px',
                height: '110px',
                borderRadius: '50%',
                border: avatarHovered ? '3px solid #64FFDA' : '3px solid #0066FF',
                background: '#0A192F',
                padding: '4px',
                objectFit: 'cover',
                boxShadow: avatarHovered 
                  ? '0 0 25px rgba(100, 255, 218, 0.45), 0 0 50px rgba(0, 102, 255, 0.2)' 
                  : '0 8px 20px rgba(0,0,0,0.3)',
                transition: 'all 0.3s ease'
              }}
            />
            {isOwnProfile && (
              <span style={{ position: 'absolute', bottom: '2px', right: '2px', backgroundColor: '#0066FF', color: '#FFFFFF', fontSize: '10px', fontWeight: 'bold', padding: '3px 8px', borderRadius: '10px', border: '2px solid #172A45' }}>
                OWNER
              </span>
            )}
          </div>

          <h2 style={{ margin: '0 0 6px 0', fontSize: '26px', fontWeight: '700', letterSpacing: '-0.5px' }}>
            {displayName}
          </h2>
          <p style={{ margin: 0, color: '#64FFDA', fontSize: '14px', fontFamily: 'monospace' }}>
            {displayEmail}
          </p>
          
          {/* FOLLOWERS METRICS CHIP */}
          <div style={{ display: 'flex', gap: '15px', marginTop: '12px', padding: '6px 14px', borderRadius: '20px', background: 'rgba(10, 25, 47, 0.6)', border: '1px solid rgba(136, 146, 176, 0.15)' }}>
            <span style={{ fontSize: '13px', color: '#8892B0' }}>
              <b style={{ color: '#F4F6FA' }}>{followerCount}</b> Followers
            </span>
            <span style={{ fontSize: '13px', color: '#8892B0' }}>
              <b style={{ color: '#F4F6FA' }}>{profileData.following?.length || 0}</b> Following
            </span>
          </div>

          <p style={{ margin: '20px 0 0 0', color: '#8892B0', fontSize: '14px', maxWidth: '380px', lineHeight: '1.5' }}>
            {displayBio}
          </p>
        </div>

        {/* 📊 GRID STATS MATRIX */}
        <div className="responsive-metrics-grid">
          
          <div
            className="metric-box"
            onMouseEnter={() => setHoveredCard('metrics')}
            onMouseLeave={() => setHoveredCard(null)}
            style={{
              backgroundColor: '#0A192F',
              padding: '18px',
              borderRadius: '12px',
              border: hoveredCard === 'metrics' ? '1px solid #0066FF' : '1px solid rgba(136, 146, 176, 0.1)',
              boxShadow: hoveredCard === 'metrics' ? '0 10px 20px rgba(0, 102, 255, 0.15)' : 'none',
              transform: hoveredCard === 'metrics' ? 'translateY(-4px)' : 'translateY(0)',
              transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              cursor: 'default'
            }}
          >
            <span style={{ color: '#8892B0', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Node Authority
            </span>
            <div style={{ fontSize: '18px', fontWeight: '700', color: '#F4F6FA', marginTop: '6px' }}>
              {nodeRank}
            </div>
          </div>

          <div
            className="metric-box"
            onMouseEnter={() => setHoveredCard('status')}
            onMouseLeave={() => setHoveredCard(null)}
            style={{
              backgroundColor: '#0A192F',
              padding: '18px',
              borderRadius: '12px',
              border: hoveredCard === 'status' ? '1px solid #64FFDA' : '1px solid rgba(136, 146, 176, 0.1)',
              boxShadow: hoveredCard === 'status' ? '0 10px 20px rgba(100, 255, 218, 0.1)' : 'none',
              transform: hoveredCard === 'status' ? 'translateY(-4px)' : 'translateY(0)',
              transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              cursor: 'default'
            }}
          >
            <span style={{ color: '#8892B0', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Interface Connection
            </span>
            <div style={{ fontSize: '16px', fontWeight: '700', color: connectionStatus === 'ONLINE' ? '#64FFDA' : '#FF6B6B', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {connectionStatus === 'ONLINE' && (
                <span style={{ animation: 'pulse 2s infinite', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#64FFDA', display: 'inline-block' }} />
              )}
              {connectionStatus}
            </div>
            <style dangerouslySetInnerHTML={{__html: `@keyframes pulse { 0% { opacity: 0.4; } 50% { opacity: 1; } 100% { opacity: 0.4; } }`}} />
          </div>

        </div>

        {/* BOTTOM ACTION BUTTON INTERFACES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          
          {/* Conditional follow pipeline rendered only when auditing external accounts */}
   
{!isOwnProfile && (
  <button
    onClick={async () => {
      if (profileData.friendStatus === 'friends') return;
      if (profileData.friendStatus === 'pending_received') {
        // Accept the request they sent
        await fetch('http://localhost:5000/api/users/handle-friend-request', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userEmail: session.user.email, senderEmail: profileData.email, action: 'accept' })
        });
        setProfileData(prev => ({ ...prev, friendStatus: 'friends' }));
        return;
      }
      const res = await fetch('http://localhost:5000/api/users/send-friend-request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail: session.user.email, targetUsername: profileData.username })
      });
      const data = await res.json();
      if (data.status === 'friends') setProfileData(prev => ({ ...prev, friendStatus: 'friends' }));
      else if (data.status === 'pending') setProfileData(prev => ({ ...prev, friendStatus: 'pending_sent' }));
    }}
    style={{
      width: '100%', padding: '12px', borderRadius: '10px', fontSize: '14px', fontWeight: '600', cursor: profileData.friendStatus === 'friends' ? 'default' : 'pointer',
      border: '1px solid',
      borderColor: profileData.friendStatus === 'friends' ? '#64FFDA' : profileData.friendStatus?.startsWith('pending') ? 'rgba(136,146,176,.4)' : '#64FFDA',
      background: profileData.friendStatus === 'friends' ? 'rgba(100,255,218,.1)' : 'transparent',
      color: profileData.friendStatus === 'friends' ? '#64FFDA' : profileData.friendStatus?.startsWith('pending') ? '#8892B0' : '#64FFDA',
      transition: 'all .2s'
    }}
  >
    {profileData.friendStatus === 'friends'         && '✓ Friends'}
    {profileData.friendStatus === 'pending_sent'    && '⏳ Request Sent'}
    {profileData.friendStatus === 'pending_received'&& '+ Accept Request'}
    {profileData.friendStatus === 'none'            && '+ Add Friend'}
    {!profileData.friendStatus                      && '+ Add Friend'}
  </button>
)}
     
     
          {!isOwnProfile && (
            <button
              onMouseEnter={() => setFollowBtnHovered(true)}
              onMouseLeave={() => setFollowBtnHovered(false)}
              onClick={handleFollowToggle}
              style={{
                width: '100%',
                padding: '12px',
                backgroundColor: isFollowing ? 'transparent' : 'rgba(100, 255, 218, 0.1)',
                color: '#64FFDA',
                border: '1px solid #64FFDA',
                borderRadius: '10px',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: followBtnHovered ? '0 2px 10px rgba(100, 255, 218, 0.2)' : 'none',
                transform: followBtnHovered ? 'translateY(-1px)' : 'translateY(0)'
              }}
            >
              {isFollowing ? '✓ Connected (Unfollow)' : '+ Follow Node'}
            </button>
          )}

          <button
            onMouseEnter={() => setBtnHovered(true)}
            onMouseLeave={() => setBtnHovered(false)}
            onClick={() => {
              if (isOwnProfile) {
                router.push(`/edit_profile/${session.user.username}`);
              } else {
               router.push(`/chat/${encodeURIComponent(displayName)}`)
              }
            }}
            style={{
              width: '100%',
              padding: '14px',
              backgroundColor: btnHovered ? '#64FFDA' : '#0066FF',
              color: btnHovered ? '#0A192F' : '#FFFFFF',
              border: 'none',
              borderRadius: '10px',
              fontSize: '15px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: btnHovered ? '0 4px 15px rgba(100, 255, 218, 0.4)' : 'none',
              transform: btnHovered ? 'translateY(-1px)' : 'translateY(0)'
            }}
          >
            {isOwnProfile ? 'Edit Profile' : 'Message'}
          </button>



      {isOwnProfile && (
  <button 
    className="bg-red-950 text-white px-4 py-2 rounded-md hover:bg-red-900 transition-colors" 
    onClick={() => signOut({ callbackUrl: "/" })}
  >
    Sign Out
  </button>
)}
        </div>

      </div>
    </div>
  );
}