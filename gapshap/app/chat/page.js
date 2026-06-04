'use client';

import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

// Points directly to your Express server port
const SOCKET_SERVER_URL = "http://localhost:5000";

export default function RawChatDashboard() {
  // Core Socket Instance State
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  // Functional Core States
  const [currentUserId, setCurrentUserId] = useState('');
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [discoverableGroups, setDiscoverableGroups] = useState([
    { _id: 'g1', chatName: 'Next.js Devs public' },
    { _id: 'g2', chatName: 'Competitive Programming Guild' }
  ]);
  const [activeChat, setActiveChat] = useState(null); // Holds { id, name, type: 'dm' | 'group' }
  const [logs, setLogs] = useState([]);
  const [inputVal, setInputVal] = useState('');

  // 1. Manage Socket Connection Lifecycle
  useEffect(() => {
    // Initialize socket client connection
    const socketInstance = io(SOCKET_SERVER_URL, {
      autoConnect: false // We will connect manually once the user sets their ID
    });

    setSocket(socketInstance);

    // Global Event Listeners
    socketInstance.on('connect', () => {
      setIsConnected(true);
      setLogs(prev => [...prev, 'System: Connected to real-time engine matrix.']);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
      setLogs(prev => [...prev, 'System: Connection severed.']);
    });

    // Listen for incoming live online user directory updates from server
    socketInstance.on('online_users_list', (users) => {
      setOnlineUsers(users);
    });

    // Listen for targeted direct messages incoming
    socketInstance.on('receive_dm', (data) => {
      setLogs(prev => [...prev, `${data.senderId}: ${data.message}`]);
    });

    // Cleanup on component unmount
    return () => {
      socketInstance.disconnect();
    };
  }, []);

  // 2. Client Actions Handler Functions
  const handleRegisterPresence = (e) => {
    e.preventDefault();
    if (!currentUserId.trim() || !socket) return;

    // Fire manual connection channel opening
    socket.connect();
    // Register unique identity tag with backend memory map
    socket.emit('setup_presence', currentUserId);
  };

  const handleStartDM = (userId) => {
    setActiveChat({ id: userId, name: userId, type: 'dm' });
    setLogs([`System: Opened pipeline channel targeting user: ${userId}`]);
  };

  const handleJoinGroup = (groupId, groupName) => {
    setActiveChat({ id: groupId, name: groupName, type: 'group' });
    setLogs([`System: Loaded local structural log for public group room: ${groupName}`]);
  };

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputVal.trim() || !socket || !activeChat) return;

    if (activeChat.type === 'dm') {
      // Package up metadata packet to transmit via engine routing map
      const messagePayload = {
        targetUserId: activeChat.id,
        message: inputVal,
        senderId: currentUserId
      };

      socket.emit('send_dm', messagePayload);
      setLogs(prev => [...prev, `Me: ${inputVal}`]);
    } else {
      setLogs(prev => [...prev, `System Notification: Group WebSocket broadcasting pending room logic setup.`]);
    }

    setInputVal('');
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'monospace', color: 'black' }}>
      <h2>Gapshap Active Socket Gateway Status: {isConnected ? '🟢 ONLINE' : '🔴 OFFLINE'}</h2>
      
      {/* INITIAL IDENTITY INPUT SKELETON */}
      {!isConnected && (
        <form onSubmit={handleRegisterPresence} style={{ marginBottom: '20px', border: '1px solid black', padding: '10px', maxWidth: '400px' }}>
          <h3>Enter Mock Username to Initialize Stream:</h3>
          <input 
            type="text" 
            value={currentUserId} 
            onChange={e => setCurrentUserId(e.target.value)} 
            placeholder="e.g. User_Gautam" 
            style={{ border: '1px solid black', padding: '5px', marginRight: '10px' }}
          />
          <button type="submit" style={{ border: '1px solid black', padding: '5px 10px', cursor: 'pointer' }}>Connect Socket</button>
        </form>
      )}

      {/* THREE COLUMN GRID INTERFACE */}
      <div style={{ display: 'flex', gap: '20px', height: '70vh' }}>
        
        {/* COLUMN 1: PUBLIC DISCOVERY SKELETON */}
        <div style={{ width: '30%', border: '2px solid black', padding: '10px' }}>
          <h3>1. Discover Groups</h3>
          <hr style={{ borderColor: 'black' }} />
          {discoverableGroups.map(group => (
            <div key={group._id} style={{ border: '1px dashed black', padding: '5px', margin: '5px 0', display: 'flex', justifyContent: 'space-between' }}>
              <span>{group.chatName}</span>
              <button onClick={() => handleJoinGroup(group._id, group.chatName)} disabled={!isConnected}>View</button>
            </div>
          ))}
        </div>

        {/* COLUMN 2: ACTIVE LIVE USERS DIRECT FROM BACKEND SOCKET MAP */}
        <div style={{ width: '30%', border: '2px solid black', padding: '10px' }}>
          <h3>2. Users Online ({onlineUsers.length})</h3>
          <hr style={{ borderColor: 'black' }} />
          {onlineUsers.filter(u => u !== currentUserId).map(user => (
            <div key={user} style={{ border: '1px solid black', padding: '5px', margin: '5px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>👤 {user}</span>
              <button onClick={() => handleStartDM(user)}>DM</button>
            </div>
          ))}
        </div>

        {/* COLUMN 3: LIVE MESSAGE DATA STREAM TERMINAL BOX */}
        <div style={{ flex: 1, border: '2px solid black', padding: '10px', display: 'flex', flexDirection: 'column' }}>
          <h3>3. Pipeline: {activeChat ? activeChat.name : 'Awaiting Selection'}</h3>
          <hr style={{ borderColor: 'black' }} />
          
          <div style={{ flex: 1, border: '1px solid gray', margin: '10px 0', padding: '10px', overflowY: 'scroll', background: '#fcfcfc' }}>
            {logs.map((log, index) => (
              <div key={index} style={{ marginBottom: '4px' }}>{log}</div>
            ))}
          </div>

          {activeChat && (
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '10px' }}>
              <input 
                type="text" 
                value={inputVal} 
                onChange={e => setInputVal(e.target.value)} 
                placeholder="Type real-time frame packet data..." 
                style={{ flex: 1, border: '1px solid black', padding: '5px' }} 
              />
              <button type="submit" style={{ border: '1px solid black', padding: '5px 15px', cursor: 'pointer' }}>Send</button>
            </form>
          )}
        </div>

      </div>
    </div>
  );
}