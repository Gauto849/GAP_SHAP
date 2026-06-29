'use client';

import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

import { useSession, signOut } from 'next-auth/react';

const SOCKET_SERVER_URL = "http://localhost:5000";



// Effect to detect when new logs arrive


export default function RawChatDashboard() {
  const { data: session, status } = useSession();
  
  // UI Inputs State Controls

  const [unreadCount, setUnreadCount] = React.useState(0);
const [showUnreadPopup, setShowUnreadPopup] = React.useState(false);
const messageBoxRef = React.useRef(null);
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

  // Tracks background unread counts like: { "john@gmail.com": 3, "alex@gmail.com": 1 }
const [dmUnreadCounts, setDmUnreadCounts] = useState({});
 
  React.useEffect(() => {
  if (!messageBoxRef.current || logs.length === 0) return;

  const el = messageBoxRef.current;
  const lastMessage = logs[logs.length - 1];
  
  // 1. Check if the message was sent by ME
  // Adjust 'Me' or 'senderName' to match the exact key you use in your payload!
  const isMyOwnMessage = lastMessage.sender == 'Me' || lastMessage.isMe;
console.log(session?.user.username)
  // Check if user is near the bottom (within a 50px threshold)
  const isAtBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 50;


  // 2. Force scroll if already at bottom OR if it's our own message
  if (isAtBottom || isMyOwnMessage) {
    // Wrap in requestAnimationFrame or setTimeout so the DOM updates its height first
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    setUnreadCount(0);
    setShowUnreadPopup(false);
  } else {
    // Only increment and show popup if someone else sent it while we are scrolled up
    setUnreadCount(prev => prev + 1);
    setShowUnreadPopup(true);
  }
}, [logs]); // Re-runs every time a new message drops into the array


// Inside chatpage.js
React.useEffect(() => {
 
  const myEmail = session?.user?.email?.toLowerCase().trim();
  if (!myEmail) return;

  const loadPersistedUnreadCounts = async () => {
    try {
      const response = await fetch(`http://localhost:5000/api/users/profile?email=${myEmail}`);
      const data = await response.json();

      if (data?.unreadDms) {
        // 1. Create a clean object with restored dots
        const restoredUnreadCounts = {};
        
        Object.entries(data.unreadDms).forEach(([dbKey, count]) => {
          // Convert "gautamsun07@gmail_com" back to "gautamsun07@gmail.com"
          // Assuming your emails only swap the last dot for standard domain endings
          const originalEmail = dbKey.replace(/_([^_]+)$/, '.$1'); 
          restoredUnreadCounts[originalEmail] = count;
        });

        // 2. Set your state with the pristine, normal emails
        setDmUnreadCounts(restoredUnreadCounts);
        
        console.log("💾 Hydrated and restored unread counts from DB:", restoredUnreadCounts);
      }
    } catch (err) {
      console.error("❌ Failed to load initial unread counts:", err);
    }
  };

  loadPersistedUnreadCounts();

 

}, [session] );// Runs as soon as NextAuth verifies who is logged in

React.useEffect(() => {
  const myEmail = session?.user?.email?.toLowerCase().trim();
  if (!myEmail) return;

  const unreadEntries = Object.entries(dmUnreadCounts);
  if (unreadEntries.length === 0) return;

  const [targetEmail, count] = unreadEntries[unreadEntries.length - 1];
  const currentActiveEmail = activeChatRef.current?.targetEmail?.toLowerCase().trim();

  // 1. Create a separate async function inside the effect block
  const syncUnreadToDatabase = async () => {
    try {
      console.log(`🚀 Awaiting network transmission to Express...`);
      
      const response = await fetch("http://localhost:5000/api/users/update-unread", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          userEmail: myEmail,       
          senderEmail: targetEmail,  
          count: count               
        }),
      });

      const data = await response.json();
      console.log("✅ Express response successfully awaited:", data);
    } catch (err) {
      console.error("❌ Network execution error inside await thread:", err);
    }
  };

  // 2. Trigger the sync if conditions are met
  if (count === 0 || targetEmail.toLowerCase().trim() !== currentActiveEmail) {
    syncUnreadToDatabase(); // Run the async block cleanly
  }
}, [dmUnreadCounts, session]);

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
  socketInstance.connect();
  setIsConnected(true);
  
    // Bootstrap Sync: Load all group spaces
    fetch(`${SOCKET_SERVER_URL}/api/groups`)
      .then(res => res.json())
      .then(data => { 
        if (Array.isArray(data)) setDiscoverableGroups(data); 
      })
      .catch(err => console.error("Database connection bootstrap dropped:", err));

  
    socketInstance.on('group_created', (newGroup) => {
      setDiscoverableGroups(prev => {
        if (prev.some(g => g._id === newGroup._id)) return prev;
        return [newGroup, ...prev];
      });
    });

   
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



  
const handleScroll = () => {
  if (!messageBoxRef.current) return;
  const el = messageBoxRef.current;
  
  // If the user scrolls all the way down, clear everything
  const isAtBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 10;
  if (isAtBottom) {
    setUnreadCount(0);
    setShowUnreadPopup(false);
  } else if (unreadCount > 0) {
    // If they scroll back up and there are unread messages, bring back the popup
    setShowUnreadPopup(true);
  }
};

const scrollToBottom = () => {
  if (messageBoxRef.current) {
    messageBoxRef.current.scrollTo({
      top: messageBoxRef.current.scrollHeight,
      behavior: 'smooth'
    });
  }
};

  useEffect(() => {
    if (!socket || !session?.user?.email) return;
    
    socket.off('receive_message');
 socket.on('receive_message', (data) => {

  
  const myEmail = session?.user?.email?.toLowerCase().trim();
  if (!myEmail) return;

  const isMe = data.senderEmail.toLowerCase().trim() === myEmail;
  const send_email = data.senderEmail.toLowerCase().trim();
  const currentActive = activeChatRef.current;


  if(isMe) {
    return;
  }
  // 1. Handle Background Unread Message Badges safely using functional updates
  // Only increment if the message didn't come from you, and isn't for the open active chat
  if (!isMe && (data.type === 'dm' ) && (!currentActive || currentActive.targetEmail?.toLowerCase().trim() !== send_email)) {
    
    setDmUnreadCounts(prev => ({ 
      ...prev, 
      [send_email]: (prev[send_email] || 0) + 1 
    }));
  }

  // 2. Safeguard drop-out if active chat is inactive
  if (!currentActive || currentActive.isDeleted || currentActive.isWaiting) return;

  // 3. Determine if the incoming payload belongs in the current view viewport
  let belongsToCurrentChat = false;
  if (currentActive.type === 'dm' && data.type === 'dm') {
    belongsToCurrentChat = (send_email === currentActive.targetEmail?.toLowerCase().trim() || isMe);
  } else if (currentActive.type === 'group' && data.type === 'group') {
    belongsToCurrentChat = (data.groupId === currentActive.id);
  }

  // 4. Push the structured message object to match the updated UI layout
  if (belongsToCurrentChat) {
    const displayLabel = isMe ? 'Me' : (data.senderName || data.senderEmail);
    
    setLogs(prev => [
      ...prev, 
      {
        sender: displayLabel,
        message: data.content,
        pfp: data.pfp || `https://api.dicebear.com/7.x/bottts/svg?seed=${displayLabel}`
      }
    ]);
  }
})}); 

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


    setDmUnreadCounts(prev => ({
    ...prev,
    [targetEmail]: 0
  }));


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

  const currentMessageContent = inputVal.trim();
  const myEmail = session?.user?.email;
  const myName = session?.user?.name || "Me";

  // 1. Build the network socket payload
  let payload = {
    senderEmail: myEmail,
    senderName: myName, // Pass your name along so receivers can render it cleanly
    content: currentMessageContent,
    type: activeChat.type,
    pfp: session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${session?.user?.username || 'Me'}`
  };

  if (activeChat.type === 'dm') {
    payload.targetEmail = activeChat.targetEmail;
  } else if (activeChat.type === 'group') {
    payload.groupId = activeChat.id;
  }

  // 2. Emit to backend server
  socket.emit('send_message', payload);

  // 3. FIX: Instantly update your local UI logs state so your message bubble pops up!
  setLogs(prev => [
    ...prev,
    {
      sender: 'Me',
      message: currentMessageContent,
      pfp: session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=Me`
    }
  ]);
  
  // 4. Reset field input viewport
  setInputVal('');

  // 5. Fire smooth layout auto-scroll
  setTimeout(() => {
    if (messageBoxRef.current) {
      messageBoxRef.current.scrollTo({
        top: messageBoxRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, 50);
};

  if (status === "loading") return <div style={{ padding: '20px', fontFamily: 'monospace' }}>Syncing Auth Session Data...</div>;
  if (status === "unauthenticated") return <div style={{ padding: '20px', fontFamily: 'monospace', color: 'red' }}>Access Denied. Log in first.</div>
  
  
return (
  <div style={{ 
    padding: '30px', 
    fontFamily: 'sans-serif', 
    color: '#F4F6FA', 
    backgroundColor: '#0A192F', 
    minHeight: '100vh'
  }}>
    {/* HEADER BAR */}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
      <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '600', letterSpacing: '-0.3px' }}>
        Gapshap <span style={{ fontSize: '14px', marginLeft: '10px', padding: '4px 8px', borderRadius: '4px', background: isConnected ? 'rgba(100, 255, 218, 0.1)' : 'rgba(255, 100, 100, 0.1)', color: isConnected ? '#64FFDA' : '#FF6B6B' }}>
          {isConnected ? '● ONLINE' : '○ OFFLINE'}
        </span>
      </h2>
      <h4 style={{ margin: 0, color: '#8892B0', fontWeight: '400', fontSize: '14px' }}>
        Signed in as: <span style={{ color: '#64FFDA' }}>{session?.user?.name || session?.user?.email}</span>
      </h4>
    </div>
    
    {/* DYNAMIC GRID LAYOUT PANEL */}
    <div style={{ display: 'flex', gap: '20px', height: '72vh' }}>
      
      {/* PANEL 1: CHANNELS & ROOMS */}
      <div style={{ 
        width: activeChat ? '28%' : '50%', 
        backgroundColor: '#172A45', 
        border: '1px solid rgba(0, 102, 255, 0.2)', 
        borderRadius: '8px', 
        padding: '15px', 
        display: 'flex', 
        flexDirection: 'column',
        transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
      }}>
        <h3 style={{ margin: '0 0 15px 0', fontSize: '16px', color: '#F4F6FA', fontWeight: '600' }}>Rooms</h3>
        
        <form onSubmit={handleCreateGroup} style={{ marginBottom: '15px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <input 
            type="text" 
            placeholder="New room name..." 
            value={newGroupNameInput} 
            onChange={e => setNewGroupNameInput(e.target.value)} 
            disabled={!isConnected} 
            style={{ border: '1px solid rgba(136, 146, 176, 0.3)', borderRadius: '6px', padding: '8px', fontSize: '13px', background: '#0A192F', color: '#F4F6FA', outline: 'none' }} 
          />
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <label style={{ fontSize: '13px', color: '#8892B0', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input type="radio" name="groupType" value="public" checked={newGroupTypeInput === 'public'} onChange={() => setNewGroupTypeInput('public')} disabled={!isConnected} /> Public
            </label>
            <label style={{ fontSize: '13px', color: '#8892B0', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input type="radio" name="groupType" value="private" checked={newGroupTypeInput === 'private'} onChange={() => setNewGroupTypeInput('private')} disabled={!isConnected} /> Private
            </label>
            <button type="submit" disabled={!isConnected} style={{ border: 'none', borderRadius: '4px', padding: '6px 12px', cursor: isConnected ? 'pointer' : 'not-allowed', fontSize: '12px', fontWeight: '600', marginLeft: 'auto', background: '#0066FF', color: 'white' }}>
              + Create
            </button>
          </div>
        </form>

        <div className="no-scrollbar" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {discoverableGroups.map(group => {
            const isOwner = group.createdBy && session?.user?.email && (group.createdBy.toLowerCase().trim() === session.user.email.toLowerCase().trim());
            return (
              <div key={group._id} style={{ backgroundColor: '#0A192F', border: '1px solid rgba(136, 146, 176, 0.1)', borderRadius: '6px', padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: '500', color: '#F4F6FA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '5px' }}>
                  #{group.chatName} <span style={{ fontSize: '11px', fontWeight: 'normal', color: '#8892B0' }}>({group.type})</span>
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button onClick={() => handleJoinGroup(group)} disabled={!isConnected} style={{ background: 'transparent', border: '1px solid #0066FF', color: '#64FFDA', borderRadius: '4px', padding: '4px 10px', fontSize: '12px', cursor: 'pointer' }}>Enter</button>
                  {isOwner && (
                    <button onClick={(e) => handleDeleteGroup(group._id, e)} style={{ background: 'transparent', border: '1px solid #FF6B6B', color: '#FF6B6B', borderRadius: '4px', padding: '4px 8px', cursor: 'pointer', fontSize: '12px' }}>Drop</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PANEL 2: ONLINE USERS WITH UNREAD BADGES */}
      <div style={{ 
        width: activeChat ? '24%' : '50%', 
        backgroundColor: '#172A45', 
        border: '1px solid rgba(0, 102, 255, 0.2)', 
        borderRadius: '8px', 
        padding: '15px', 
        display: 'flex', 
        flexDirection: 'column',
        transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
      }}>
        <h3 style={{ margin: '0 0 15px 0', fontSize: '16px', color: '#F4F6FA', fontWeight: '600' }}>Online ({Math.max(0, onlineUsers.length - 1)})</h3>
        <div className="no-scrollbar" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {onlineUsers
            .filter(u => u.email && session?.user?.email && u.email.toLowerCase().trim() !== session.user.email.toLowerCase().trim()) 
            .map(userObj => {

              const unreadCountForUser = dmUnreadCounts[userObj.email] || 0;
              return (
                <div key={userObj.email} style={{ backgroundColor: '#0A192F', border: '1px solid rgba(136, 146, 176, 0.1)', borderRadius: '6px', padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
                    <span style={{ color: '#64FFDA', flexShrink: 0 }}>●</span>
                    <span style={{ fontSize: '13px', color: '#F4F6FA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {userObj.username || userObj.email} {userObj.activeTabs > 1 && `(x${userObj.activeTabs})`}
                    </span>
                    {unreadCountForUser > 0 && (
                      <span style={{ backgroundColor: '#EF4444', color: 'white', fontSize: '10px', fontWeight: 'bold', padding: '2px 6px', borderRadius: '10px', marginLeft: '4px', flexShrink: 0 }}>
                        {unreadCountForUser}
                      </span>
                    )}
                  </div>
                  <button onClick={() => handleStartDM(userObj.email, userObj.username)} style={{ background: 'transparent', border: '1px solid #8892B0', color: '#F4F6FA', borderRadius: '4px', padding: '4px 8px', fontSize: '12px', cursor: 'pointer', flexShrink: 0 }}>Chat</button>
                </div>
              );
            })}
        </div>
      </div>

      {/* PANEL 3: ACTIVE CHAT CONTAINER */}
      {activeChat && (
        <div style={{ 
          flex: 1, 
          backgroundColor: '#172A45', 
          border: '1px solid rgba(0, 102, 255, 0.2)', 
          borderRadius: '8px', 
          padding: '15px', 
          display: 'flex', 
          flexDirection: 'column',
          position: 'relative'
        }}>
          {/* TOP BAR WITH CLOSE ACTIONS LINK */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', paddingRight: '30px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', color: '#F4F6FA', fontWeight: '600' }}>
              Room: <span style={{ color: '#64FFDA' }}>{activeChat.name}</span>
            </h3>
            
            <button 
              onClick={() => {
                setActiveChat(null);
                setUnreadCount(0);
                setShowUnreadPopup(false);
              }} 
              style={{
                position: 'absolute',
                top: '15px',
                right: '15px',
                background: 'transparent',
                border: 'none',
                color: '#8892B0',
                fontSize: '18px',
                fontWeight: 'bold',
                cursor: 'pointer',
                padding: '0 5px',
                lineHeight: '1',
                transition: 'color 0.2s'
              }}
              onMouseEnter={(e) => { e.target.style.color = '#FF6B6B'; }}
              onMouseLeave={(e) => { e.target.style.color = '#8892B0'; }}
              title="Close Chat"
            >
              ✕
            </button>
          </div>
          
          {/* Real-time Join Room Approvals Area */}
          {joinRequests.length > 0 && (
            <div style={{ maxHeight: '120px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
              {joinRequests.map((req, idx) => (
                <div key={idx} style={{ background: '#0A192F', border: '1px solid #0066FF', borderRadius: '6px', padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: '#F4F6FA' }}>
                    🔑 <b>{req.requestingUserEmail}</b> requests entry to <b>#{req.groupName}</b>
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'approve')} style={{ background: '#0066FF', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}>Grant</button>
                    <button onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'reject')} style={{ background: 'transparent', color: '#FF6B6B', border: '1px solid #FF6B6B', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer', fontSize: '11px' }}>Deny</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CONTAINER STACK FOR MESSAGES BOX AND OVERLAY POPUP */}
          <div style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            
            {/* MESSAGES DISPLAY CORE BOX */}
            <div 
              ref={messageBoxRef}
              onScroll={handleScroll}
              className="no-scrollbar"
              style={{ 
                flex: 1, 
                borderRadius: '6px', 
                padding: '15px', 
                overflowY: 'auto', 
                background: '#0A192F', 
                border: '1px solid rgba(136, 146, 176, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
            >
              {logs.map((logObj, index) => {
              const isObject = (typeof logObj === 'object') && (logObj !== null);
const messageText = isObject ? logObj.message : logObj;

// Updated dynamic fallback logic
let senderName = 'Them';
if (isObject && logObj.sender) {
  senderName = logObj.sender;
} else if (!isObject && messageText.startsWith('Me:')) {
  senderName = 'Me';
} else if (!isObject && messageText.includes(':')) {
  // If your server sends strings like "username: message content"
  senderName = messageText.split(':')[0].trim();
}

const isMe = senderName === 'Me' || messageText.startsWith('Me:');
const cleanMessage = messageText.startsWith(`${senderName}:`) 
  ? messageText.replace(`${senderName}:`, '').trim() 
  : messageText.startsWith('Me:') ? messageText.replace('Me:', '').trim() : messageText;

console.log(session?.user.image);

const avatarUrl = isMe 
  ? (session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${session?.user?.email || 'Me'}`)
  : (isObject && logObj.pfp ? logObj.pfp : `https://api.dicebear.com/7.x/bottts/svg?seed=${senderName}`);

                return (
                  <div 
                    key={index} 
                    style={{ 
                      display: 'flex',
                      flexDirection: isMe ? 'row-reverse' : 'row',
                      alignItems: 'flex-start',
                      gap: '10px',
                      width: '100%'
                    }}
                  >
                    <img 
                      src={avatarUrl} 
                      alt=""
                      style={{
                        width: '35px',
                        height: '35px',
                        borderRadius: '50%',
                        border: isMe ? '1.5px solid #0066FF' : '1.5px solid #64FFDA',
                        background: '#172A45',
                        padding: '2px',
                        flexShrink: 0
                      }}
                    />

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start', maxWidth: '70%' }}>
                      <span style={{ fontSize: '11px', color: '#8892B0', marginBottom: '3px', padding: '0 4px' }}>
                        {senderName}
                      </span>
                      <div style={{ 
                        padding: '10px 14px', 
                        borderRadius: isMe ? '12px 0px 12px 12px' : '0px 12px 12px 12px',
                        fontSize: '14px', 
                        lineHeight: '1.4', 
                        wordBreak: 'break-word',
                        background: isMe ? '#0066FF' : '#172A45',
                        color: '#F4F6FA',
                        border: isMe ? 'none' : '1px solid rgba(136, 146, 176, 0.2)',
                        boxShadow: '0 2px 5px rgba(0,0,0,0.2)'
                      }}>
                        {cleanMessage}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* MINI RED FLOATING UNREAD POPUP BADGE */}
            {showUnreadPopup && unreadCount > 0 && (
              <div 
                onClick={scrollToBottom}
                style={{
                  position: 'absolute',
                  bottom: '15px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  padding: '8px 16px',
                  borderRadius: '20px',
                  fontSize: '12px',
                  fontWeight: '600',
                  boxShadow: '0 4px 12px rgba(239, 68, 68, 0.4)',
                  cursor: 'pointer',
                  userSelect: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  zIndex: 10,
                  transition: 'transform 0.1s ease'
                }}
              >
                ⬇ {unreadCount} unread {unreadCount === 1 ? 'message' : 'messages'}
              </div>
            )}
          </div>
          
          {/* MESSAGE COMPOSER INPUT */}
          {!activeChat.isDeleted && !activeChat.isWaiting && (
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)} placeholder="Type a message..." style={{ flex: 1, border: '1px solid rgba(136, 146, 176, 0.3)', borderRadius: '6px', padding: '12px', background: '#0A192F', color: '#F4F6FA', fontSize: '14px', outline: 'none' }} />
              <button type="submit" style={{ border: 'none', borderRadius: '6px', padding: '0 25px', fontWeight: '600', fontSize: '14px', cursor: 'pointer', background: '#0066FF', color: 'white' }}>Send</button>
            </form>
          )}
        </div>
      )}

    </div>
  </div>
);
}