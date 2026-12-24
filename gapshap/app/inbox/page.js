'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';

const SOCKET_SERVER_URL = 'http://localhost:5000';

export default function InboxPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState({}); // { [email]: 'accepting' | 'declining' | 'done_accept' | 'done_decline' }
  const [backHovered, setBackHovered] = useState(false);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'unauthenticated') { router.push('/'); return; }

    const myEmail = session?.user?.email;
    if (!myEmail) return;

    fetch(`${SOCKET_SERVER_URL}/api/users/friend-requests/${encodeURIComponent(myEmail)}`)
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setRequests(data); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [status, session, router]);

  const handleRespond = async (requesterEmail, action) => {
    setActing(prev => ({ ...prev, [requesterEmail]: action === 'accept' ? 'accepting' : 'declining' }));

    try {
      await fetch(`${SOCKET_SERVER_URL}/api/users/friend-request/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: session.user.email,
          requesterEmail,
          action,
        }),
      });

      setActing(prev => ({
        ...prev,
        [requesterEmail]: action === 'accept' ? 'done_accept' : 'done_decline',
      }));

      // Remove card after brief "done" display
      setTimeout(() => {
        setRequests(prev => prev.filter(r => r.email.toLowerCase() !== requesterEmail.toLowerCase()));
        setActing(prev => { const n = { ...prev }; delete n[requesterEmail]; return n; });
      }, 1200);
    } catch (err) {
      console.error(err);
      setActing(prev => { const n = { ...prev }; delete n[requesterEmail]; return n; });
    }
  };

  const css = `
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes fadeUp { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
    @keyframes slideOut { to { opacity:0; transform:translateX(20px); max-height:0; margin:0; padding:0; } }

    .req-card {
      background: #0A192F;
      border: 1px solid rgba(136,146,176,.12);
      border-radius: 12px;
      padding: 16px 18px;
      display: flex;
      align-items: center;
      gap: 14px;
      animation: fadeUp .3s ease forwards;
      transition: border-color .2s, background .2s;
      overflow: hidden;
    }
    .req-card:hover { border-color: rgba(100,255,218,.2); background: #0c1f38; }
    .req-card.done-accept  { border-color: rgba(100,255,218,.4) !important; background: rgba(100,255,218,.04) !important; }
    .req-card.done-decline { border-color: rgba(255,107,107,.3) !important; animation: slideOut .5s ease forwards; }

    .btn-accept {
      background: rgba(100,255,218,.1);
      border: 1px solid rgba(100,255,218,.35);
      color: #64FFDA;
      border-radius: 8px;
      padding: 7px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all .18s;
      white-space: nowrap;
    }
    .btn-accept:hover:not(:disabled) { background: rgba(100,255,218,.2); border-color: #64FFDA; }
    .btn-accept:disabled { opacity: .5; cursor: default; }

    .btn-decline {
      background: transparent;
      border: 1px solid rgba(255,107,107,.3);
      color: #FF6B6B;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all .18s;
      white-space: nowrap;
    }
    .btn-decline:hover:not(:disabled) { background: rgba(255,107,107,.1); border-color: #FF6B6B; }
    .btn-decline:disabled { opacity: .5; cursor: default; }
  `;

  const pendingCount = requests.length;

  if (status === 'loading' || loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#0A192F' }}>
        <style dangerouslySetInnerHTML={{ __html: `@keyframes spin { to { transform: rotate(360deg); } }` }} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '36px', height: '36px', border: '3px solid rgba(0,102,255,.15)', borderTop: '3px solid #64FFDA', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
          <span style={{ color: '#4A5568', fontSize: '13px', fontFamily: 'system-ui' }}>Loading inbox...</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0A192F', fontFamily: "'Inter', system-ui, sans-serif", color: '#CCD6F6', display: 'flex', justifyContent: 'center', padding: '40px 20px' }}>
      <style dangerouslySetInnerHTML={{ __html: css }} />

      <div style={{ width: '100%', maxWidth: '560px' }}>

        {/* Back button */}
        <button
          onClick={() => router.push('/chat')}
          onMouseEnter={() => setBackHovered(true)}
          onMouseLeave={() => setBackHovered(false)}
          style={{
            background: backHovered ? 'rgba(100,255,218,.08)' : 'transparent',
            border: backHovered ? '1px solid #64FFDA' : '1px solid rgba(136,146,176,.2)',
            color: backHovered ? '#64FFDA' : '#8892B0',
            padding: '7px 15px',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '500',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            transition: 'all .2s',
            transform: backHovered ? 'translateX(-3px)' : 'translateX(0)',
            marginBottom: '32px',
          }}
        >
          ← Back to Chat
        </button>

        {/* Header */}
        <div style={{ marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(0,102,255,.1)', border: '1px solid rgba(0,102,255,.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#0066FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                <polyline points="22,6 12,13 2,6"/>
              </svg>
            </div>

            <div>
              <h1 style={{ margin: 0, fontSize: '22px', fontWeight: '700', color: '#E6F1FF', letterSpacing: '-.4px' }}>
                Friend Requests
              </h1>
              <p style={{ margin: 0, fontSize: '13px', color: '#4A5568', marginTop: '2px' }}>
                {pendingCount === 0
                  ? 'No pending requests'
                  : `${pendingCount} pending ${pendingCount === 1 ? 'request' : 'requests'}`}
              </p>
            </div>

            {pendingCount > 0 && (
              <span style={{ marginLeft: 'auto', background: '#0066FF', color: '#fff', fontSize: '13px', fontWeight: '700', padding: '3px 12px', borderRadius: '20px' }}>
                {pendingCount}
              </span>
            )}
          </div>

          <div style={{ height: '1px', background: 'rgba(255,255,255,.05)', marginTop: '20px' }} />
        </div>

        {/* Empty state */}
        {pendingCount === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 20px', gap: '14px' }}>
            <div style={{ width: '66px', height: '66px', borderRadius: '50%', background: 'rgba(136,146,176,.05)', border: '1px solid rgba(136,146,176,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2d3d4f" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: '600', color: '#3a4a5c', marginBottom: '5px' }}>All caught up</div>
              <div style={{ fontSize: '13px', color: '#2d3748' }}>New friend requests will appear here</div>
            </div>
          </div>
        )}

        {/* Request cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {requests.map((requester, i) => {
            const state = acting[requester.email];
            const isDoneAccept  = state === 'done_accept';
            const isDoneDecline = state === 'done_decline';
            const isActing      = state === 'accepting' || state === 'declining';

            const avatarSrc = requester.pfp ||
              `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(requester.username || requester.email)}`;

            return (
              <div
                key={requester.email}
                className={`req-card${isDoneAccept ? ' done-accept' : ''}${isDoneDecline ? ' done-decline' : ''}`}
                style={{ animationDelay: `${i * 55}ms`, animationFillMode: 'both' }}
              >
                {/* Avatar */}
                <img
                  src={avatarSrc}
                  alt={requester.username}
                  onClick={() => router.push(`/profile/${requester.username}`)}
                  style={{ width: '46px', height: '46px', borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(0,102,255,.2)', cursor: 'pointer', flexShrink: 0, transition: 'transform .15s, border-color .15s' }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.07)'; e.currentTarget.style.borderColor = 'rgba(100,255,218,.5)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = 'rgba(0,102,255,.2)'; }}
                />

                {/* Name + email */}
                <div
                  style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => router.push(`/profile/${requester.username}`)}
                >
                  <div style={{ fontSize: '14px', fontWeight: '600', color: '#CCD6F6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {requester.username || 'Unknown'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#4A5568', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {requester.email}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
                  {isDoneAccept && (
                    <span style={{ fontSize: '13px', color: '#64FFDA', fontWeight: '600' }}>✓ Accepted</span>
                  )}
                  {isDoneDecline && (
                    <span style={{ fontSize: '13px', color: '#FF6B6B', fontWeight: '600' }}>Declined</span>
                  )}
                  {!isDoneAccept && !isDoneDecline && (
                    <>
                      <button
                        className="btn-accept"
                        disabled={isActing}
                        onClick={() => handleRespond(requester.email, 'accept')}
                      >
                        {state === 'accepting' ? '...' : 'Accept'}
                      </button>
                      <button
                        className="btn-decline"
                        disabled={isActing}
                        onClick={() => handleRespond(requester.email, 'decline')}
                      >
                        {state === 'declining' ? '...' : 'Decline'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
}