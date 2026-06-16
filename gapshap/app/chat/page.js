'use client';

import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useSession, signOut } from 'next-auth/react';

const SOCKET_SERVER_URL = "http://localhost:5000";

export default function RawChatDashboard() {
  const { data: session, status } = useSession();
  
  // UI Inputs State Controls
  const [newGroupTypeInput, setNewGroupTypeInput] = useState('public'); 
  const [newGroupNameInput, setNewGroupNameInput] = useState('');
  const [inputVal, setInputVal] = useState('');
  const [currentUserId, setCurrentUserId] = useState(''); 
  const [usernameStatus, setUsernameStatus] = useState(''); 
  const [isButtonDisabled, setIsButtonDisabled] = useState(true);

  // Synchronized Engine Lists States
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);     
  const [discoverableGroups, setDiscoverableGroups] = useState([]); 
  const [activeChat, setActiveChat] = useState(null);     
  const [logs, setLogs] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]); 

  // ==========================================
  //     STALE REFERENCE ENGINE PROTECTION
  // ==========================================
  const activeChatRef = useRef(null);
  useEffect(() => {
    activeChatRef.current = activeChat;
  }, [activeChat]);

  const userEmailRef = useRef(null);
  useEffect(() => {
    if (session?.user?.email) {
      userEmailRef.current = session.user.email.toLowerCase().trim();
    }
  }, [session]);

  // ==========================================
  //        CORE REAL-TIME SUBSCRIPTION
  // ==========================================
  useEffect(() => {
    if (status === "loading" || status === "unauthenticated") return;

    // Initialize clean standalone web-socket connection instance
    const socketInstance = io(SOCKET_SERVER_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity, 
      reconnectionDelay: 1000,       
    });

    setSocket(socketInstance);

    // Bootstrap Sync: Load all group spaces
    fetch(`${SOCKET_SERVER_URL}/api/groups`)
      .then(res => res.json())
      .then(data => { 
        if (Array.isArray(data)) setDiscoverableGroups(data); 
      })
      .catch(err => console.error("Database connection bootstrap dropped:", err));

    // Event Hook: Global real-time space registration broadcast
    socketInstance.on('group_created', (newGroup) => {
      setDiscoverableGroups(prev => {
        if (prev.some(g => g._id === newGroup._id)) return prev;
        return [newGroup, ...prev];
      });
    });

    // Event Hook: Private channel permission requests
    socketInstance.on('join_request_received', (requestData) => {
      setJoinRequests(prev => {
        const isDuplicate = prev.some(r => r.groupId === requestData.groupId && r.requestingUserEmail === requestData.requestingUserEmail);
        if (isDuplicate) return prev;
        return [...prev, requestData];
      });
    });

    // Event Hook: Resolution evaluation listener for requests
    socketInstance.on('join_request_resolved', (decisionData) => {
      const active = activeChatRef.current;
      if (active && active.id === decisionData.groupId) {
        if (decisionData.status === 'approve') {
          setActiveChat(prev => prev ? { ...prev, isWaiting: false } : null);
          socketInstance.emit('join_group', { groupId: decisionData.groupId, userEmail: userEmailRef.current });

          // Synchronize catch-up buffer timeout to allow database commits to finish
          setTimeout(async () => {
            try {
              const response = await fetch(
                `${SOCKET_SERVER_URL}/api/group-history?groupId=${decisionData.groupId}&email=${encodeURIComponent(userEmailRef.current)}`
              );
              if (!response.ok) throw new Error("Database validation flag block.");
              
              const historyPackets = await response.json();
              if (Array.isArray(historyPackets)) {
                const structuralLogs = historyPackets.map(msg => {
                  const isMe = msg.sender?.email?.toLowerCase() === userEmailRef.current;
                  const displayLabel = isMe ? 'Me' : (msg.sender?.username || 'Anonymous User');
                  return `${displayLabel}: ${msg.content}`;
                });

                setLogs([
                  `[System]: Connected to room channel: ${decisionData.groupName}`,
                  ...structuralLogs,
                  `SYSTEM: Your request to join #${decisionData.groupName} was APPROVED!`
                ]);
              }
            } catch (error) {
              console.error("Failed retro catch-up sync:", error);
              setLogs(prev => [...prev, `SYSTEM: Approved. Access granted.`]);
            }
          }, 400); 

        } else {
          setLogs([`SYSTEM NOTICE: Your request to join #${decisionData.groupName} was rejected.`]);
          setActiveChat(prev => prev ? { ...prev, name: 'Access Denied', isDeleted: true } : null);
        }
      }
    });

    // Event Hook: Space deletion synchronizer
    socketInstance.on('group_deleted', (deletedGroupId) => {
      setDiscoverableGroups(prev => prev.filter(g => g._id !== deletedGroupId));
      const active = activeChatRef.current;
      if (active && active.type === 'group' && active.id === deletedGroupId) {
        setLogs([`SYSTEM NOTICE: This group has been permanently closed by its administrator.`]);
        setActiveChat(prev => prev ? { ...prev, isDeleted: true } : null);
      }
    });

    socketInstance.on('connect', () => {
      setIsConnected(true);
      setLogs(prev => [...prev, 'System: Connected to real-time engine matrix.']);
      if (userEmailRef.current) {
        socketInstance.emit('setup_presence', userEmailRef.current);
      }
    });

    socketInstance.on('disconnect', (reason) => {
      setIsConnected(false);
      setLogs(prev => [...prev, `System: Connection severed (${reason}).`]);
    });

    socketInstance.on('update_users_list', (users) => {
      setOnlineUsers(users);
    });

    return () => {
      socketInstance.disconnect();
    };
  }, [status]);

  // ==========================================
  //    REAL-TIME DYNAMIC MESSAGING MONITOR
  // ==========================================
  useEffect(() => {
    if (!socket || !session?.user?.email) return;
    
    socket.off('receive_message');
    socket.on('receive_message', (data) => {
      const myEmail = session.user.email.toLowerCase().trim();
      const isMe = data.senderEmail.toLowerCase().trim() === myEmail;
      
      const currentActive = activeChatRef.current;
      if (!currentActive || currentActive.isDeleted || currentActive.isWaiting) return;

      let belongsToCurrentChat = false;
      if (currentActive.type === 'dm' && data.type === 'dm') {
        belongsToCurrentChat = (data.senderEmail.toLowerCase().trim() === currentActive.targetEmail.toLowerCase().trim() || isMe);
      } else if (currentActive.type === 'group' && data.type === 'group') {
        belongsToCurrentChat = (data.groupId === currentActive.id);
      }

      if (belongsToCurrentChat) {
        const displayLabel = isMe ? 'Me' : (data.senderName || data.senderEmail);
        setLogs(prev => [...prev, `${displayLabel}: ${data.content}`]);
      }
    });
    
    return () => { socket.off('receive_message'); };
  }, [socket, session]);

  // ==========================================
  //      DEBOUNCED IDENTITY SPECTRUM CHECK
  // ==========================================
  useEffect(() => {
    const trimmedName = currentUserId.trim();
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
      }
    }, 400);
    
    return () => clearTimeout(delayDebounceFn);
  }, [currentUserId]);

  // ==========================================
  //            INTERFACE INTERACTIONS
  // ==========================================
  const handleRegisterPresence = async (e) => {
    e.preventDefault();
    if (!currentUserId.trim() || !socket || !session?.user?.email) return;
    const trimmedUsername = currentUserId.trim();

    try {
      const response = await fetch(`${SOCKET_SERVER_URL}/api/users/update-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: session.user.email, username: trimmedUsername }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Profile check synch failed.");

      socket.connect();
      setLogs([`System: Welcome! Registered as: ${trimmedUsername}`]);
    } catch (error) {
      console.error(error);
      setLogs([`System Error: Database link registry dropped.`]);
    }
  };

  const handleStartDM = async (targetEmail, targetUsername) => {
    if (!session?.user?.email) return;
    const cleanTargetEmail = targetEmail.toLowerCase().trim();

    setLogs([`[System]: Initializing private tunnel channel pipeline...`]);
    setActiveChat({ 
      id: cleanTargetEmail, 
      name: `DM with ${targetUsername || cleanTargetEmail}`, 
      type: 'dm',
      targetEmail: cleanTargetEmail,
      isDeleted: false,
      isWaiting: false
    });

    try {
      const response = await fetch(
        `${SOCKET_SERVER_URL}/api/history?myEmail=${encodeURIComponent(session.user.email)}&targetEmail=${encodeURIComponent(cleanTargetEmail)}`
      );
      const messageHistory = await response.json();

      if (Array.isArray(messageHistory)) {
        const historicalLogs = messageHistory.map(msg => {
          const isMe = msg.sender?.email?.toLowerCase().trim() === session.user.email.toLowerCase().trim();
          const displayLabel = isMe ? 'Me' : (msg.sender?.username || cleanTargetEmail);
          return `${displayLabel}: ${msg.content}`;
        });

        setLogs([`[System]: Loaded chat history with ${targetUsername || cleanTargetEmail}`, ...historicalLogs]);
      }
    } catch (error) {
      console.error(error);
      setLogs([`System: Error pulling private messaging archives.`]);
    }
  };

  const handleJoinGroup = async (group) => {
    if (!socket || !group._id || !session?.user?.email) return;

    const currentEmailClean = session.user.email.toLowerCase().trim();
    const isOwner = group.createdBy && (group.createdBy.toLowerCase().trim() === currentEmailClean);
    setLogs([`[System]: Fetching synchronization data mapping...`]);

    if (group.type === 'private' && !isOwner) {
      // Optimistically push space to waiting layout frame
      setActiveChat({ id: group._id, name: group.chatName, type: 'group', isWaiting: true, isDeleted: false });
      setLogs([`SYSTEM NOTICE: Private gate verification requested. Waiting for owner approval...`]);

      try {
        await fetch(`${SOCKET_SERVER_URL}/api/groups/${group._id}/request-join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: currentEmailClean })
        });
      } catch (err) {
        console.error("Error submitting dynamic access entry flag:", err);
      }
      return;
    }

    setActiveChat({ id: group._id, name: group.chatName, type: 'group', isWaiting: false, isDeleted: false });
    socket.emit('join_group', { groupId: group._id, userEmail: currentEmailClean });

    try {
      const response = await fetch(`${SOCKET_SERVER_URL}/api/group-history?groupId=${group._id}&email=${encodeURIComponent(currentEmailClean)}`);
      const historyPackets = await response.json();

      if (Array.isArray(historyPackets)) {
        const structuralLogs = historyPackets.map(msg => {
          const isMe = msg.sender?.email?.toLowerCase().trim() === currentEmailClean;
          const displayLabel = isMe ? 'Me' : (msg.sender?.username || 'Anonymous User');
          return `${displayLabel}: ${msg.content}`;
        });

        setLogs([`[System]: Connected to room channel: ${group.chatName}`, ...structuralLogs]);
      }
    } catch (error) {
      console.error(error);
      setLogs([`System: Error retrieving group room archives.`]);
    }
  };

  const handleProcessRequest = async (groupId, targetUserEmail, action) => {
    if (!session?.user?.email) return;
    const cleanTargetEmail = targetUserEmail.toLowerCase().trim();

    try {
      const response = await fetch(`${SOCKET_SERVER_URL}/api/groups/${groupId}/handle-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerEmail: session.user.email,
          targetUserEmail: cleanTargetEmail,
          action: action 
        })
      });

      if (response.ok) {
        setJoinRequests(prev => prev.filter(req => !(req.groupId === groupId && req.requestingUserEmail.toLowerCase().trim() === cleanTargetEmail)));
        setLogs(prev => [...prev, `System: Admittance pipeline evaluated [${action}] for ${cleanTargetEmail}.`]);
      }
    } catch (err) {
      console.error("Failed to handle channel validation flag:", err);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const targetName = newGroupNameInput.trim();
    if (!targetName || !session?.user?.email) return;

    try {
      const response = await fetch(`${SOCKET_SERVER_URL}/api/groups/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatName: targetName, email: session.user.email, type: newGroupTypeInput })
      });
      const data = await response.json();
      
      if (!response.ok) { 
        alert(`⚠️ ${data.error}`); 
        return; 
      }

      setNewGroupNameInput(''); 
      setNewGroupTypeInput('public'); 

      setDiscoverableGroups(prev => {
        if (prev.some(g => g._id === data._id)) return prev;
        return [data, ...prev];
      });

      handleJoinGroup(data); 
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteGroup = async (groupId, e) => {
    e.stopPropagation(); 
    if (!confirm("Are you sure you want to permanently drop this channel space?")) return;

    try {
      await fetch(`${SOCKET_SERVER_URL}/api/groups/${groupId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: session?.user?.email })
      });
    } catch (err) {
      console.error("Failed to execute deletion pipeline transaction:", err);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputVal.trim() || !socket || !activeChat || activeChat.isDeleted) return;

    let payload = {
      senderEmail: session?.user?.email,
      content: inputVal.trim(),
      type: activeChat.type
    };

    if (activeChat.type === 'dm') {
      payload.targetEmail = activeChat.targetEmail;
    } else if (activeChat.type === 'group') {
      payload.groupId = activeChat.id;
    }

    socket.emit('send_message', payload);
    setInputVal('');
  };

  if (status === "loading") return <div style={{ padding: '20px', fontFamily: 'monospace' }}>Syncing Auth Session Data...</div>;
  if (status === "unauthenticated") return <div style={{ padding: '20px', fontFamily: 'monospace', color: 'red' }}>Access Denied. Log in first.</div>;

  return (
    <div style={{ padding: '20px', fontFamily: 'monospace', color: 'black' }}>
      <h2>Gapshap Gateway Status: {isConnected ? '🟢 ONLINE' : '🔴 OFFLINE'}</h2>
      <h3 style={{ color: '#4a0e17' }}>Identity context: {session?.user?.name} ({session?.user?.email})</h3>
      
      {!isConnected && (
        <form onSubmit={handleRegisterPresence} style={{ marginBottom: '20px', border: '1px solid black', padding: '10px', maxWidth: '400px' }}>
          <h3>Enter Profile Handle to Join Core Matrix:</h3>
          <input type="text" value={currentUserId} onChange={e => setCurrentUserId(e.target.value)} placeholder="e.g. gautam_dev" style={{ border: '1px solid black', padding: '5px', marginRight: '10px', width: '70%', background: 'white', color: 'black' }} />
          <div style={{ marginTop: '5px', fontSize: '12px', fontWeight: 'bold' }}>
            {usernameStatus === 'checking' && <span style={{ color: 'gray' }}>Scanning unique handles database...</span>}
            {usernameStatus === 'available' && <span style={{ color: 'green' }}>🟢 Handle available</span>}
            {usernameStatus === 'taken' && <span style={{ color: 'red' }}>🔴 Handle already claimed</span>}
          </div>
          <button type="submit" disabled={isButtonDisabled} style={{ marginTop: '10px', border: '1px solid black', padding: '5px 10px', cursor: isButtonDisabled ? 'not-allowed' : 'pointer', background: isButtonDisabled ? '#e0e0e0' : '#ffffff', color: 'black' }}>
            Initialize Stream Link
          </button>
        </form>
      )}

      <div style={{ display: 'flex', gap: '20px', height: '70vh' }}>
        {/* PANEL 1: CHANNELS */}
        <div style={{ width: '30%', border: '2px solid black', padding: '10px', display: 'flex', flexDirection: 'column' }}>
          <h3>1. Rooms</h3>
          <hr style={{ borderColor: 'black' }} />
          
          <form onSubmit={handleCreateGroup} style={{ marginBottom: '15px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <input 
              type="text" 
              placeholder="Room Channel Key..." 
              value={newGroupNameInput} 
              onChange={e => setNewGroupNameInput(e.target.value)} 
              disabled={!isConnected} 
              style={{ border: '1px solid black', padding: '4px', fontSize: '12px', background: 'white', color: 'black' }} 
            />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <label style={{ fontSize: '11px', cursor: 'pointer' }}>
                <input type="radio" name="groupType" value="public" checked={newGroupTypeInput === 'public'} onChange={() => setNewGroupTypeInput('public')} disabled={!isConnected} /> Public
              </label>
              <label style={{ fontSize: '11px', cursor: 'pointer' }}>
                <input type="radio" name="groupType" value="private" checked={newGroupTypeInput === 'private'} onChange={() => setNewGroupTypeInput('private')} disabled={!isConnected} /> Private
              </label>
              <button type="submit" disabled={!isConnected} style={{ border: '1px solid black', padding: '2px 8px', cursor: isConnected ? 'pointer' : 'not-allowed', fontSize: '12px', marginLeft: 'auto', background: 'white', color: 'black' }}>
                + Build Space
              </button>
            </div>
          </form>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {discoverableGroups.map(group => {
              const isOwner = group.createdBy && session?.user?.email && (group.createdBy.toLowerCase().trim() === session.user.email.toLowerCase().trim());
              return (
                <div key={group._id} style={{ border: '1px dashed black', padding: '5px', margin: '5px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 'bold' }}>
                    #{group.chatName} <span style={{ fontSize: '10px', fontWeight: 'normal', color: 'gray' }}>({group.type})</span>
                  </span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                   {(activeChat.name != group.chatName) && <button onClick={() => handleJoinGroup(group)} disabled={!isConnected} style={{ background: 'white', border: '1px solid black', color: 'black', cursor: 'pointer' }}>Enter</button>}
                    {isOwner && (
                      <button onClick={(e) => handleDeleteGroup(group._id, e)} style={{ background: '#ffcccc', color: 'red', border: '1px solid red', cursor: 'pointer', fontSize: '11px' }}>Drop</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* PANEL 2: ONLINE SPECTRUM */}
        <div style={{ width: '30%', border: '2px solid black', padding: '10px' }}>
          <h3>2. Node Presence ({Math.max(0, onlineUsers.length - 1)})</h3>
          <hr style={{ borderColor: 'black' }} />
          {onlineUsers
            .filter(u => u.email && session?.user?.email && u.email.toLowerCase().trim() !== session.user.email.toLowerCase().trim()) 
            .map(userObj => (
              <div key={userObj.email} style={{ border: '1px solid black', padding: '5px', margin: '5px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  🟢 {userObj.username || userObj.email} {userObj.activeTabs > 1 && `(x${userObj.activeTabs})`}
                </span>
                <button onClick={() => handleStartDM(userObj.email, userObj.username)} style={{ background: 'white', border: '1px solid black', color: 'black', cursor: 'pointer' }}>Tunnel</button>
              </div>
            ))}
        </div>

        {/* PANEL 3: TELEMETRY STREAM LOGS */}
        <div style={{ flex: 1, border: '2px solid black', padding: '10px', display: 'flex', flexDirection: 'column' }}>
          <h3>3. Processing Pipe: {activeChat ? activeChat.name : 'Standby Mode'}</h3>
          <hr style={{ borderColor: 'black' }} />
          
          {/* Access Requests Real-time Display Console */}
          <div style={{ maxHeight: '120px', overflowY: 'auto' }}>
            {joinRequests.map((req, idx) => (
              <div key={idx} style={{ background: '#ffffcc', border: '1px solid black', padding: '8px', marginBottom: '5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px' }}>
                  🔑 <b>{req.requestingUserEmail}</b> requests entry to <b>#{req.groupName}</b>
                </span>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'approve')} style={{ background: 'green', color: 'white', border: '1px solid black', padding: '2px 6px', cursor: 'pointer', fontSize: '11px' }}>Grant</button>
                  <button onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'reject')} style={{ background: 'red', color: 'white', border: '1px solid black', padding: '2px 6px', cursor: 'pointer', fontSize: '11px' }}>Deny</button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ flex: 1, border: '1px solid gray', margin: '10px 0', padding: '10px', overflowY: 'scroll', background: '#fcfcfc', color: 'black' }}>
            {logs.map((log, index) => (
              <div key={index} style={{ marginBottom: '4px', wordBreak: 'break-word' }}>{log}</div>
            ))}
          </div>
          
          {activeChat && !activeChat.isDeleted && !activeChat.isWaiting && (
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '10px' }}>
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)} placeholder="Transmit content parameters over room packet..." style={{ flex: 1, border: '1px solid black', padding: '5px', background: 'white', color: 'black' }} />
              <button type="submit" style={{ border: '1px solid black', padding: '5px 15px', cursor: 'pointer', background: 'white', color: 'black' }}>Transmit</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}