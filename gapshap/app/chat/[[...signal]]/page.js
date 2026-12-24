'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useSocket } from '../../context/socketContext';
import { useParams } from 'next/navigation';
import EmojiPicker from 'emoji-picker-react'; // 💥 Import the picker
const SOCKET_SERVER_URL = "http://localhost:5000";

export default function RawChatDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { socket, isConnected, onlineUsers } = useSocket();
  const skipAutoScrollRef = useRef(false);
  // ── Search ──────────────────────────────────────────────
  const [allUsers, setAllUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');

const [previewData, setPreviewData] = useState(null); // Tracks { url, type, name, size }
const [captionVal, setCaptionVal] = useState('');     // Tracks temporary modal caption input

const params = useParams();
const signal = params?.signal?.[0] || null; // null when on plain /chat


  const fileInputRef = useRef(null);

const triggerFileSelect = () => {
  fileInputRef.current?.click();
};
  // ── Rooms ───────────────────────────────────────────────
  const [discoverableGroups, setDiscoverableGroups] = useState([]);
  const [newGroupNameInput, setNewGroupNameInput] = useState('');
  const [newGroupTypeInput, setNewGroupTypeInput] = useState('public');
const [inboxCount, setInboxCount] = useState(0);
  // ── Chat ────────────────────────────────────────────────
  const [activeChat, setActiveChat] = useState(null);
  const [logs, setLogs] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [joinRequests, setJoinRequests] = useState([]);
  const [dmUnreadCounts, setDmUnreadCounts] = useState({});

  // ── Scroll / unread popup ────────────────────────────────
  const [unreadCount, setUnreadCount] = useState(0);
  const [showUnreadPopup, setShowUnreadPopup] = useState(false);
  const messageBoxRef = useRef(null);

  const observerRef = useRef(null);
const visibleMsgIdsRef = useRef(new Set()); // track ALL currently visible msg ids

  const [scrollToMsgId, setScrollToMsgId] = useState(null);
const [lastReadMessages, setLastReadMessages] = useState({});   // chatKey → messageId

const [isUploading, setIsUploading] = useState(false);
const [showEmojiPicker, setShowEmojiPicker] = useState(false);
const emojiPickerRef = useRef(null);

const handleResolveRequest = async (groupId, targetEmail, action) => {
  try {
    const response = await fetch(`${SOCKET_SERVER_URL}/api/groups/${groupId}/resolve-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail, action }) // action: 'approve' or 'reject'
    });

    if (response.ok) {
      // Remove the interactive system banner log from the screen dynamically once resolved
      setLogs(prev => prev.filter(log => !(log.sender === 'system-request' && log.targetEmail === targetEmail)));
    } else {
      alert("Failed to update request status.");
    }
  } catch (err) {
    console.error("Error resolving join request:", err);
  }
};

const handleFileUpload = async (e) => {
  const file = e.target.files?.[0];
  if (!file || !activeChat || activeChat.isDeleted) return;

  // 1. Basic client-side size constraints (Cloudinary free tier caps raw files/images at 10MB)
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
  if (file.size > MAX_FILE_SIZE) {
    alert("File is too large. Please select a file smaller than 10MB.");
    return;
  }

  // 2. Automatically detect the message type based on the file's MIME type
  let messageType = 'file'; // Default fallback
  if (file.type.startsWith('image/')) messageType = 'image';
  if (file.type.startsWith('video/')) messageType = 'video';

  setIsUploading(true);

  // 3. Package the payload for Cloudinary's REST API
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET);

  try {
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) throw new Error('Cloudinary upload request failed');

    const data = await response.json();

    // 4. Pass the brand new, secure cloud link right into your socket engine
   if (data.secure_url) {
      // 💥 CRITICAL: Instead of sending instantly, open the caption preview stage!
      setPreviewData({
        url: data.secure_url,
        type: messageType,
        name: file.name,
        size: file.size
      });
    }
  } catch (error) {
    console.error('Upload error:', error);
    alert('Failed to process file.');
  } finally {
    setIsUploading(false);
    e.target.value = ''; // clear native slot
  }
};


const handleSendMediaWithCaption = (e) => {
  e.preventDefault();
  if (!previewData) return;

  executeSendMessage({
    content: previewData.url,
    messageType: previewData.type,
    fileDetails: {
      name: previewData.name,
      size: previewData.size,
      caption: captionVal.trim() || undefined // ✨ Attach the caption here!
    }
  });


  console.log(captionVal.trim());
  // Clean up and close modal layers
  setPreviewData(null);
  setCaptionVal('');
};

const buildChatKey = (type, id) => {
  const sanitized = id.replace(/@/g, '_at_').replace(/\./g, '_');
  return `${type}_${sanitized}`;
};
  // ── Misc ─────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
const [userFilter, setUserFilter] = useState('all'); // 'all' | 'friends'
const [mobileTab, setMobileTab] = useState('rooms'); // 'rooms' | 'people' (small screens)
  const activeChatRef = useRef(null);
  useEffect(() => { activeChatRef.current = activeChat; }, [activeChat]);

  const userEmailRef = useRef(null);



  useEffect(() => {
  const handleClickOutside = (event) => {
    if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
      setShowEmojiPicker(false);
    }
  };
  document.addEventListener('mousedown', handleClickOutside);
  return () => document.removeEventListener('mousedown', handleClickOutside);
}, []);

// 📝 Appends the selected emoji exactly where the user is typing
const handleEmojiClick = (emojiData) => {
  setInputVal(prev => prev + emojiData.emoji);
};



  useEffect(() => {
  // Only fires when: signal exists, socket is ready, session is loaded
  if (!signal || !session?.user?.email || !socket) return;

  const initiateDMFromRoute = async () => {
    try {
      // Fetch the target user's full profile by username
      const res = await fetch(
        `${SOCKET_SERVER_URL}/api/users/profile/${encodeURIComponent(signal)}`
      );

      if (!res.ok) {
        console.error(`User "${signal}" not found`);
        router.replace('/chat'); // clean up the URL
        return;
      }

      const targetUser = await res.json();

      // Guard: don't DM yourself
      if (targetUser.email?.toLowerCase().trim() === session.user.email.toLowerCase().trim()) {
        router.replace('/chat');
        return;
      }

      // Replace URL so refreshing doesn't re-trigger the DM open
      

      // Open the DM — reuses all your existing logic (history, unread clear, scroll restore)
      handleStartDM(targetUser.email, targetUser.username);

    } catch (err) {
      console.error('Failed to auto-open DM from route:', err);
      router.replace('/chat');
    }
  };

  initiateDMFromRoute();

  // socket in deps because handleStartDM needs it ready
}, [signal, session, socket]);


useEffect(() => {
  if (!scrollToMsgId || logs.length === 0) return;

  const timer = setTimeout(() => {
    const lastReadIndex = logs.findIndex(l => String(l._id) === String(scrollToMsgId));

    if (lastReadIndex === -1) {
      // ID not found in logs — just fall back to bottom
      skipAutoScrollRef.current = false;
      setScrollToMsgId(null);
      return;
    }

    const firstUnreadMsg = logs[lastReadIndex + 1];
    const targetId = firstUnreadMsg?._id
      ? String(firstUnreadMsg._id)
      : String(scrollToMsgId);

    const msgEl = document.getElementById(`msg-${targetId}`);
    const container = messageBoxRef.current;

    if (msgEl && container) {
      // Manual scroll within container — more reliable than scrollIntoView
      const containerRect = container.getBoundingClientRect();
      const msgRect = msgEl.getBoundingClientRect();
      container.scrollTop += msgRect.top - containerRect.top - 24; // 24px breathing room

      if (firstUnreadMsg?._id) {
        msgEl.style.transition = 'background .35s ease';
        msgEl.style.background = 'rgba(100,255,218,.09)';
        setTimeout(() => { msgEl.style.background = ''; }, 2200);
      }
    }

    skipAutoScrollRef.current = false; // re-enable auto-scroll after restore
    setScrollToMsgId(null);
  }, 120); // slightly longer — ensures DOM is fully painted

  return () => clearTimeout(timer);
}, [scrollToMsgId, logs]);


  useEffect(() => {
    if (session?.user?.email) {
      userEmailRef.current = session.user.email.toLowerCase().trim();
    }
    

    const myEmail = session?.user?.email;

     if (!myEmail) return;
  fetch(`${SOCKET_SERVER_URL}/api/users/friend-requests/${encodeURIComponent(myEmail)}`)
    .then(r => r.json())
    .then(data => { if (Array.isArray(data)) setInboxCount(data.length); })
    .catch(console.error);


  }, [session]);

  // ── 1. Fetch all users (for the users panel) ─────────────
  useEffect(() => {
    const loadUsers = async () => {
      try {
        const res = await fetch(`${SOCKET_SERVER_URL}/api/Users?viewerEmail=${encodeURIComponent(session?.user?.email || '')}`)
        const data = await res.json();
        if (Array.isArray(data)) setAllUsers(data);
      } catch (err) {
        console.error('Failed to load users:', err);
      }
    };
    loadUsers();
  }, []);

  // ── 2. Merge live online status into allUsers ─────────────
  
  // ── 3. Bootstrap: fetch groups + attach socket room events ─
  useEffect(() => {
    if (!socket) return;

    // Fetch existing groups from DB
    fetch(`${SOCKET_SERVER_URL}/api/groups`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setDiscoverableGroups(data); })
      .catch(err => console.error('Group fetch failed:', err));

    // New group created by anyone
    socket.off('group_created');
    socket.on('group_created', (newGroup) => {
      setDiscoverableGroups(prev => {
        if (prev.some(g => g._id === newGroup._id)) return prev;
        return [newGroup, ...prev];
      });
    });

    // Someone is requesting to join a private group I own
    socket.off('join_request_received');
    socket.on('join_request_received', (requestData) => {
      setJoinRequests(prev => {
        const isDuplicate = prev.some(
          r => r.groupId === requestData.groupId &&
               r.requestingUserEmail === requestData.requestingUserEmail
        );
        if (isDuplicate) return prev;
        return [...prev, requestData];
      });
    });

    // Owner approved or rejected my join request
    socket.off('join_request_resolved');
    socket.on('join_request_resolved', (decisionData) => {
      const active = activeChatRef.current;
      if (!active || active.id !== decisionData.groupId) return;

      if (decisionData.status === 'approve') {
        setActiveChat(prev => prev ? { ...prev, isWaiting: false } : null);
        socket.emit('join_group', { groupId: decisionData.groupId, userEmail: userEmailRef.current });

        setTimeout(async () => {
          try {
            const res = await fetch(
              `${SOCKET_SERVER_URL}/api/group-history?groupId=${decisionData.groupId}&email=${encodeURIComponent(userEmailRef.current)}`
            );
            const history = await res.json();
            console.log(history);

            if (Array.isArray(history)) {
              const structuredLogs = history.map(msg => {
                const isMe = msg.sender?.email?.toLowerCase() === userEmailRef.current;
                return {
                  sender: isMe ? 'Me' : (msg.sender?.username || 'Unknown'),
                  message: msg.content,
                  pfp: null,
                  _id : msg._id ,
                  filedetails : msg.fileDetails,
                  messageType : msg.messageType
                };
              });



              


              setLogs([
                { sender: 'system', message: `Connected to #${decisionData.groupName}` },
                ...structuredLogs,
                { sender: 'system', message: `Your request to join #${decisionData.groupName} was approved!` },
              ]);
            }
          } catch {
            setLogs(prev => [...prev, { sender: 'system', message: 'Approved — access granted.' }]);
          }
        }, 400);
      } else {
        setLogs([{ sender: 'system', message: `Your request to join #${decisionData.groupName} was denied.` }]);
        setActiveChat(prev => prev ? { ...prev, isDeleted: true } : null);
      }
    });

    // Group was deleted by its owner
    socket.off('group_deleted');
    socket.on('group_deleted', (deletedGroupId) => {
      setDiscoverableGroups(prev => prev.filter(g => g._id !== deletedGroupId));
      const active = activeChatRef.current;
      if (active && active.type === 'group' && active.id === deletedGroupId) {
        setLogs([{ sender: 'system', message: 'This room was permanently closed by its owner.' }]);
        setActiveChat(prev => prev ? { ...prev, isDeleted: true } : null);
      }
    });

    return () => {
      socket.off('group_created');
      socket.off('join_request_received');
      socket.off('join_request_resolved');
      socket.off('group_deleted');
    };
  }, [socket]);



  // ── 4. Hydrate persisted unread DM counts from DB ────────
  useEffect(() => {
    const myEmail = session?.user?.email?.toLowerCase().trim();
    if (!myEmail) return;

    const load = async () => {
      try {
        const res = await fetch(`${SOCKET_SERVER_URL}/api/users/profile/${myEmail}`);
        const data = await res.json();
        if (data?.unreadDms) {
          const restored = {};
          Object.entries(data.unreadDms).forEach(([key, count]) => {
            const email = key.replace(/_([^_]+)$/, '.$1');
            restored[email] = count;
          });
          setDmUnreadCounts(restored);

        }


      
        if (data?.lastReadMessages) {
  setLastReadMessages(data.lastReadMessages);
}

      } catch (err) {
        console.error('Failed to load persisted unread counts:', err);
      }
    };
    load();
  }, [session]);

  // ── 5. Sync unread counts back to DB whenever they change ─
 const prevUnreadRef = useRef({});

useEffect(() => {

 
  const myEmail = session?.user?.email?.toLowerCase().trim();
  if (!myEmail) return;

  const currentActiveEmail = activeChatRef.current?.targetEmail?.toLowerCase().trim();

  Object.entries(dmUnreadCounts).forEach(([targetEmail, count]) => {
    // Only sync if this specific entry actually changed from last render
    if (prevUnreadRef.current[targetEmail] === count) return;

    // Don't sync the currently open chat unless count is 0 (being cleared)
    if (count !== 0 && targetEmail.toLowerCase().trim() === currentActiveEmail) return;

    fetch(`${SOCKET_SERVER_URL}/api/users/update-unread`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userEmail: myEmail, senderEmail: targetEmail, count }),
    }).catch(err => console.error('Unread sync failed:', err));
  });

  // Update the ref AFTER iterating so next render has fresh previous values
  prevUnreadRef.current = { ...dmUnreadCounts };

}, [dmUnreadCounts, session]);

  // ── 6. Incoming real-time messages ───────────────────────
  useEffect(() => {
    if (!socket || !session?.user?.email) return;

    socket.off('receive_message');
    socket.on('receive_message', (data) => {
      const myEmail = session.user.email.toLowerCase().trim();
      const isMe = data.senderEmail.toLowerCase().trim() === myEmail;
      if (isMe) 
       {
         setLogs(prev => {
      const updated = [...prev];
      for (let i = updated.length - 1; i >= 0; i--) {
        if (updated[i].sender === 'Me' && !updated[i]._id && updated[i].message === data.content) {
          updated[i] = { ...updated[i], _id: String(data._id) };
          break;
        }
      }
      return updated;
    });
        return;
       }
        
      const sendEmail = data.senderEmail.toLowerCase().trim();
      const currentActive = activeChatRef.current;

      // Badge for background DMs
      if (data.type === 'dm' && (!currentActive || currentActive.targetEmail?.toLowerCase().trim() !== sendEmail)) {
        setDmUnreadCounts(prev => ({ ...prev, [sendEmail]: (prev[sendEmail] || 0) + 1 }));
      }

      if (!currentActive || currentActive.isDeleted || currentActive.isWaiting) return;

      let belongs = false;
      if (currentActive.type === 'dm' && data.type === 'dm') {
        belongs = sendEmail === currentActive.targetEmail?.toLowerCase().trim();
      } else if (currentActive.type === 'group' && data.type === 'group') {
        belongs = data.groupId === currentActive.id;
      }


      console.log('received message' , data);
      if (belongs) {
        setLogs(prev => [
          ...prev,
          {
             _id: data._id, 
            sender: data.senderName || data.senderEmail,
            message: data.content,
            pfp: data.pfp || `https://api.dicebear.com/7.x/bottts/svg?seed=${data.senderName}`,
            filedetails: data.fileDetails,
            messageType : data.messageType
          },
        ]);



      }
    });
  }, [socket, session]);

  // ── 7. Auto-scroll on new message ────────────────────────
  // Effect A — IntersectionObserver (tracks visible messages)
useEffect(() => {
  if (!messageBoxRef.current || logs.length === 0) return;

  observerRef.current?.disconnect();
  observerRef.current = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        const msgId = entry.target.getAttribute('data-msg-id');
        if (!msgId) return;
        if (entry.isIntersecting) {
          visibleMsgIdsRef.current.add(msgId);
        } else {
          visibleMsgIdsRef.current.delete(msgId);
        }
      });
    },
    { root: messageBoxRef.current, threshold: 0.1 }
  );
  messageBoxRef.current.querySelectorAll('[data-msg-id]').forEach(el => {
    observerRef.current.observe(el);
  });
  return () => observerRef.current?.disconnect();
}, [logs]);

// Effect B — Auto-scroll on new messages (separate from above)
useEffect(() => {
  if (!messageBoxRef.current || logs.length === 0) return;
  if (skipAutoScrollRef.current) return; // ← skip during position restore

  const el = messageBoxRef.current;
  const last = logs[logs.length - 1];
  const isMyMessage = last?.sender === 'Me';
  const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 50;

  if (isAtBottom || isMyMessage) {
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    setUnreadCount(0);
    setShowUnreadPopup(false);
  } else {
    setUnreadCount(prev => prev + 1);
    setShowUnreadPopup(true);
  }
}, [logs]);
  // ── Scroll handler ────────────────────────────────────────
  const handleScroll = () => {
    if (!messageBoxRef.current) return;
    const el = messageBoxRef.current;
    const isAtBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 10;
    if (isAtBottom) { setUnreadCount(0); setShowUnreadPopup(false); }
    else if (unreadCount > 0) setShowUnreadPopup(true);

  };

  const scrollToBottom = () => {
    messageBoxRef.current?.scrollTo({ top: messageBoxRef.current.scrollHeight, behavior: 'auto' });
  };

  // ── Actions ───────────────────────────────────────────────
  const handleStartDM = async (targetEmail, targetUsername) => {
    if (!session?.user?.email) return;

    saveLastRead(activeChat, logs);
    const cleanEmail = targetEmail.toLowerCase().trim();



    setActiveChat({ id: cleanEmail, name: targetUsername || cleanEmail, type: 'dm', targetEmail: cleanEmail, isDeleted: false, isWaiting: false });
    setLogs([{ sender: 'system', message: `Opening DM with ${targetUsername || cleanEmail}...` }]);
    setDmUnreadCounts(prev => ({ ...prev, [cleanEmail]: 0 }));

    try {
      const res = await fetch(
        `${SOCKET_SERVER_URL}/api/history?myEmail=${encodeURIComponent(session.user.email)}&targetEmail=${encodeURIComponent(cleanEmail)}`
      );
      const history = await res.json();

if (Array.isArray(history)) {
  const mapped = history.map(msg => {
    const isMe = msg.sender?.email?.toLowerCase().trim() === session.user.email.toLowerCase().trim();
    
    // Fallback avatar generation helper if pfp is null/undefined
    const nameSeed = msg.sender?.username || cleanEmail;
    const fallbackAvatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(nameSeed)}`;

    return {

      _id : msg._id,
      sender: isMe ? 'Me' : (msg.sender?.username || cleanEmail),
      message: msg.content,
      // ⚡ Grabs the populated pfp string, falls back to the dynamic robot seed
      pfp: msg.sender?.pfp || fallbackAvatar, 
      filedetails: msg.fileDetails,
      messageType : msg.messageType
    };
  });

  const chatKey = buildChatKey('dm', cleanEmail);



console.log(lastReadMessages);

const lastId = lastReadMessages[chatKey];
// In handleStartDM:
if (lastId) {
  skipAutoScrollRef.current = true; // ← suppress auto-scroll
  setScrollToMsgId(lastId);
}
setLogs([{ sender: 'system', message: `Chat with...` }, ...mapped]);

// Same in handleJoinGroup:


 // triggers scroll effect below

  setLogs([{ sender: 'system', message: `Chat with ${targetUsername || cleanEmail}` }, ...mapped]);
}


console.log(logs);
    } catch {
  setLogs([{ sender: 'system', message: 'Could not load message history.' }]);
    }




      
    }
  
const handleJoinGroup = async (group) => {
  if (!socket || !group._id || !session?.user?.email) return;
  const myEmail = session.user.email.toLowerCase().trim();
  const isOwner = group.createdBy?.toLowerCase().trim() === myEmail;
saveLastRead(activeChat, logs);
  if (group.type === 'private' && !isOwner) {
    try {
      const res = await fetch(`${SOCKET_SERVER_URL}/api/group-search/${group._id}`);
      const freshGroup = await res.json();

      const isAlreadyMember = freshGroup.members?.some(
        email => email.toLowerCase().trim() === myEmail
      );

      if (!isAlreadyMember) {
        // ✅ NOT a member — send request and stop here
        setActiveChat({ id: group._id, name: group.chatName, type: 'group', isWaiting: true, isDeleted: false });
        setLogs([{ sender: 'system', message: 'Access request sent. Waiting for owner approval...' }]);
        await fetch(`${SOCKET_SERVER_URL}/api/groups/${group._id}/request-join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: myEmail }),
        });
        return; // ✅ Hard stop — wait for owner resolution
      }

      // ✅ Already a member — fall through to direct join below
    } catch (err) {
      console.error('Failed to verify membership:', err);
      return;
    }
  }

  // ✅ Reaches here for: public groups, owners, already-approved members
  setActiveChat({ id: group._id, name: group.chatName, type: 'group', isWaiting: false, isDeleted: false });
  socket.emit('join_group', { groupId: group._id, userEmail: myEmail });

  try {
    const res = await fetch(`${SOCKET_SERVER_URL}/api/group-history?groupId=${group._id}&email=${encodeURIComponent(myEmail)}`);
    const history = await res.json();
    if (Array.isArray(history)) {
      const mapped = history.map(msg => {
        const isMe = msg.sender?.email?.toLowerCase().trim() === myEmail;
        return {
          _id : msg._id,
          sender: isMe ? 'Me' : (msg.sender?.username || 'Unknown'),
          message: msg.content,
          pfp: msg.sender?.pfp || null,
          messageType : msg.messageType,
          filedetails : msg.fileDetails
        };
      });

      

      let requestLogs = [];
    if (isOwner) {
      try {
        const reqRes = await fetch(`${SOCKET_SERVER_URL}/api/groups/${group._id}/pending-requests/`);
        if (reqRes.ok) {
          const pendingUsers = await reqRes.json(); // Expected: Array of user objects or objects containing emails
          alert("fetch successfull")
          if (Array.isArray(pendingUsers)) {
            requestLogs = pendingUsers.map(req => ({
              sender: 'system-request', // Specialized type to render actionable buttons
              message: `${req.username || req.email} has requested to join this private group.`,
              targetEmail: req.email,
              groupId: group._id
            }));
          }
        }
      } catch (err) {
        console.error('Failed to fetch offline pending requests:', err);
      }
    }

     const chatKey = buildChatKey('group', group._id);
      const lastId = lastReadMessages[chatKey];
     if (lastId) {
  skipAutoScrollRef.current = true;
  setScrollToMsgId(lastId);
}
setLogs([
      { sender: 'system', message: `Joined #${group.chatName}` }, 
      ...requestLogs, 
      ...mapped
    ]);

    }
  } catch {
    setLogs([{ sender: 'system', message: 'Could not load room history.' }]);
  }
};


  const handleProcessRequest = async (groupId, targetUserEmail, action) => {
    if (!session?.user?.email) return;
    const cleanEmail = targetUserEmail.toLowerCase().trim();
    try {
      const res = await fetch(`${SOCKET_SERVER_URL}/api/groups/${groupId}/handle-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerEmail: session.user.email, targetUserEmail: cleanEmail, action }),
      });
      if (res.ok) {
        setJoinRequests(prev =>
          prev.filter(r => !(r.groupId === groupId && r.requestingUserEmail.toLowerCase().trim() === cleanEmail))
        );
      }
    } catch (err) { console.error(err); }
  };


 const handleCloseChat = () => {
  saveLastRead(activeChat, logs);
  router.replace('/chat', { scroll: false });
  observerRef.current?.disconnect();
  visibleMsgIdsRef.current.clear();
  setActiveChat(null);
  setLogs([]);
  setUnreadCount(0);
  setShowUnreadPopup(false);
};


const formatFileSize = (bytes) => {
  if (!bytes || isNaN(bytes)) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};



  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const name = newGroupNameInput.trim();
    if (!name || !session?.user?.email) return;
    try {
      const res = await fetch(`${SOCKET_SERVER_URL}/api/groups/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatName: name, email: session.user.email, type: newGroupTypeInput }),
      });
      const data = await res.json();
      if (!res.ok) { alert(`⚠️ ${data.error}`); return; }
      setNewGroupNameInput('');
      setNewGroupTypeInput('public');
      setDiscoverableGroups(prev => prev.some(g => g._id === data._id) ? prev : [data, ...prev]);
      handleJoinGroup(data);
    } catch (err) { console.error(err); }
  };

  const handleDeleteGroup = async (groupId, e) => {
    e.stopPropagation();
    if (!confirm('Permanently delete this room and all its messages?')) return;
    try {
      await fetch(`${SOCKET_SERVER_URL}/api/groups/${groupId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: session?.user?.email }),
      });
    } catch (err) { console.error(err); }
  };



  const executeSendMessage = ({ content, messageType = 'text', fileDetails = null }) => {
  if (!socket || !activeChat || activeChat.isDeleted) return;

  const fallbackPfp = session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=Me`;

  // 1. Build the universal payload
  const payload = {
    senderEmail: session.user.email,
    senderName: session.user.username || session.user.name,
    content,
    type: activeChat.type,
    messageType, // ✨ Tracks if it's text, image, video, or file
    pfp: fallbackPfp,
    ...(activeChat.type === 'dm' ? { targetEmail: activeChat.targetEmail } : { groupId: activeChat.id }),
    ...(fileDetails && { fileDetails }), // ✨ Appends metadata object only if it exists
  };

  // 2. Emit down the wire to backend
  socket.emit('send_message', payload);

  // 3. Optimistic UI update (Appends to local screen immediately)

  console.log(fileDetails);
  setLogs(prev => [
    ...prev,
    { 
      sender: 'Me', 
      message: content, 
      pfp: fallbackPfp,
      messageType, // ⚡ Needed so your UI renders an image/file bubble right away
      filedetails : fileDetails,
    },
  ]);
};


  const handleSend = (e) => {
  e.preventDefault();
  
  // Guard clause for empty submissions
  if (!inputVal.trim()) return;

  // Execute using our core messenger function
  executeSendMessage({ 
    content: inputVal.trim(), 
    messageType: 'text' 
  });

  setInputVal('');
};

// Example callback after an image finishes uploading successfully to Cloudinary/S3:
const onUploadSuccess = (cloudUrl, fileObject) => {
  executeSendMessage({
    content: cloudUrl,
    messageType: 'image',
    fileDetails: {
      name: fileObject.name,
      size: fileObject.size
    }
  });
};


  // ── Derived lists ─────────────────────────────────────────
  

  const saveLastRead = (chatToClose, currentLogs) => {
  if (!chatToClose || currentLogs.length === 0) return;

  const visibleIds = visibleMsgIdsRef.current;
  
  // 🔍 Fix: Scan from right-to-left (newest to oldest) to find the bottom-most visible message
  const lastReadMsg = [...currentLogs].reverse().find(
    l => l._id && visibleIds.has(String(l._id))
  );

  if (lastReadMsg) {
    const chatKey = buildChatKey(
      chatToClose.type,
      chatToClose.type === 'dm' ? chatToClose.targetEmail : chatToClose.id
    );

    fetch(`${SOCKET_SERVER_URL}/api/users/last-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userEmail: session.user.email,
        chatKey,
        messageId: String(lastReadMsg._id),
      }),
    }).catch(console.error);
  }
};



  const filteredGroups = discoverableGroups.filter(g =>
    g.chatName.toLowerCase().startsWith(groupSearch.toLowerCase())
  );

  // ── Guards ────────────────────────────────────────────────
  if (status === 'loading') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0A192F' }}>
        <span style={{ color: '#64FFDA', fontFamily: 'monospace', fontSize: '14px' }}>Connecting...</span>
      </div>
    );
  }
  if (status === 'unauthenticated') {
     router.push('/');
  }


  // ── CSS helpers (injected once) ───────────────────────────
  const globalCss = `
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes pulse { 0%,100% { opacity: .4; } 50% { opacity: 1; } }
    .gs-panel { background: #112240; border: 1px solid rgba(0,102,255,.18); border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; }
    .gs-panel-head { padding: 14px 16px 10px; border-bottom: 1px solid rgba(255,255,255,.05); flex-shrink: 0; }
    .gs-search { width: 100%; box-sizing: border-box; padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(136,146,176,.2); background: #0A192F; color: #F4F6FA; font-size: 13px; outline: none; transition: border-color .2s; }
    .gs-search:focus { border-color: #0066FF; }
    .gs-scrollable { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
    .gs-scrollable::-webkit-scrollbar { width: 4px; }
    .gs-scrollable::-webkit-scrollbar-track { background: transparent; }
    .gs-scrollable::-webkit-scrollbar-thumb { background: rgba(100,255,218,.15); border-radius: 4px; }
    .gs-room-row { background: #0A192F; border: 1px solid rgba(136,146,176,.1); border-radius: 8px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; transition: border-color .2s; }
    .gs-room-row:hover { border-color: rgba(0,102,255,.4); }
    .gs-user-row { background: #0A192F; border: 1px solid rgba(136,146,176,.1); border-radius: 8px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; transition: border-color .2s, background .2s; }
    .gs-user-row:hover { border-color: rgba(100,255,218,.3); background: #0d2137; }
    .gs-btn-ghost { background: transparent; border: 1px solid rgba(136,146,176,.4); color: #CCD6F6; border-radius: 6px; padding: 5px 12px; font-size: 12px; cursor: pointer; transition: all .2s; }
    .gs-btn-ghost:hover { border-color: #64FFDA; color: #64FFDA; }
    .gs-btn-danger { background: transparent; border: 1px solid #FF6B6B; color: #FF6B6B; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; transition: all .2s; }
    .gs-btn-danger:hover { background: rgba(255,107,107,.1); }
    .gs-btn-primary { background: #0066FF; border: none; color: white; border-radius: 6px; padding: 6px 14px; font-size: 12px; font-weight: 600; cursor: pointer; transition: background .2s; }
    .gs-btn-primary:hover:not(:disabled) { background: #0055DD; }
    .gs-btn-primary:disabled { background: #2A4A7F; cursor: not-allowed; }
    .gs-tag { font-size: 10px; padding: 2px 7px; border-radius: 10px; font-weight: 600; }
    .gs-tag-public { background: rgba(100,255,218,.1); color: #64FFDA; }
    .gs-tag-private { background: rgba(255,165,0,.1); color: #FFA500; }
    .gs-input { border: 1px solid rgba(136,146,176,.25); border-radius: 8px; padding: 10px 12px; background: #0A192F; color: #F4F6FA; font-size: 13px; outline: none; transition: border-color .2s; width: 100%; box-sizing: border-box; }
    .gs-input:focus { border-color: #0066FF; }
    .msg-bubble { animation: fadeUp .15s ease; }

    /* ── Responsive layout ── */
    .gs-app, .gs-app * { box-sizing: border-box; }
    .gs-app { height: 100vh; height: 100dvh; width: 100%; display: flex; flex-direction: column; gap: 16px; overflow: hidden;
      padding: max(20px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left)); }
    .gs-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-shrink: 0; }
    .gs-username { font-size: 13px; color: #64FFDA; font-weight: 600; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .gs-main { display: flex; gap: 14px; flex: 1; min-height: 0; overflow: hidden; }
    .gs-sidebar { display: contents; }
    .gs-tabs { display: none; gap: 6px; flex-shrink: 0; }
    .gs-tab { flex: 1; min-height: 40px; border: 1px solid rgba(0,102,255,.25); border-radius: 8px; background: #112240; color: #8892B0; font-size: 13px; font-weight: 600; cursor: pointer; }
    .gs-tab[aria-pressed="true"] { background: #0066FF; color: #fff; }
    .gs-badge { display: inline-block; margin-left: 6px; background: #EF4444; color: #fff; font-size: 10px; padding: 1px 6px; border-radius: 10px; }
    .gs-col { width: 50%; min-width: 0; min-height: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
    .gs-main[data-chat="true"] .gs-col-rooms { width: 27%; max-width: 420px; }
    .gs-main[data-chat="true"] .gs-col-people { width: 23%; max-width: 380px; }
    .gs-chat { flex: 1; min-width: 0; min-height: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; background: #0D223F; border-radius: 12px; border: 1px solid rgba(255,255,255,.05); }
    .gs-back { display: none; }
    .gs-bubble-wrap { max-width: 65%; min-width: 0; }
    .gs-emoji { position: absolute; bottom: 65px; left: 14px; width: min(320px, calc(100% - 28px)); z-index: 50; }
    .gs-modal-overlay { position: fixed; inset: 0; display: flex; overflow-y: auto; padding: 20px; z-index: 100; background: rgba(10,17,30,.85); backdrop-filter: blur(8px); }
    .gs-modal { margin: auto; flex-shrink: 0; width: 100%; max-width: 550px; display: flex; flex-direction: column; overflow: hidden; background: #0B192C; border: 1px solid rgba(255,255,255,.06); border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,.5); }
    .gs-modal-media { display: flex; justify-content: center; align-items: center; padding: 20px; background: #07111E; min-height: min(220px, 30dvh); overflow: hidden; }
    .gs-modal-media img, .gs-modal-media video { max-width: 100%; max-height: min(340px, 45dvh); object-fit: contain; border-radius: 8px; }

    /* Tablet: one tabbed sidebar beside the open chat */
    @media (min-width: 768px) and (max-width: 1199px) {
      .gs-main[data-chat="true"] .gs-sidebar { display: flex; flex-direction: column; gap: 10px; width: clamp(260px, 34%, 340px); flex-shrink: 0; min-height: 0; }
      .gs-main[data-chat="true"] .gs-tabs { display: flex; }
      .gs-main[data-chat="true"] .gs-col { width: 100%; max-width: none; flex: 1; height: auto; }
      .gs-main[data-chat="true"][data-tab="rooms"] .gs-col-people,
      .gs-main[data-chat="true"][data-tab="people"] .gs-col-rooms { display: none; }
    }

    /* Phone: one screen at a time */
    @media (max-width: 767px) {
      .gs-app { gap: 10px; padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
      .gs-main { flex-direction: column; gap: 8px; }
      .gs-tabs { display: flex; }
      .gs-col, .gs-main[data-chat="true"] .gs-col { width: 100%; max-width: none; flex: 1; height: auto; }
      .gs-main[data-tab="rooms"] .gs-col-people, .gs-main[data-tab="people"] .gs-col-rooms { display: none; }
      .gs-main[data-chat="true"] .gs-tabs, .gs-main[data-chat="true"] .gs-col { display: none; }
      .gs-chat { width: 100%; }
      .gs-back { display: inline; }
      .gs-close { display: none; }
      .gs-bubble-wrap { max-width: 82%; }
    }

    @media (max-width: 420px) {
      .gs-userinfo { display: none; }
    }

    @media (max-width: 359px) {
      .gs-friend-tag { display: none; }
      .gs-user-row, .gs-room-row { padding: 8px; }
    }

    /* Short screens (landscape phones) */
    @media (max-height: 500px) {
      .gs-app { gap: 8px; padding-top: 8px; padding-bottom: 8px; }
      .gs-app:has(.gs-chat) .gs-header { display: none; }
      .gs-col { overflow-y: auto; }
      .gs-col > * { flex-shrink: 0; }
      .gs-col .gs-scrollable { flex: none; overflow: visible; }
      .gs-emoji { position: fixed; bottom: 70px; height: calc(100dvh - 82px); }
      .gs-emoji .EmojiPickerReact { height: 100% !important; }
    }

    /* Touch devices: larger targets, and 16px inputs so iOS does not zoom on focus */
    @media (pointer: coarse) {
      .gs-app input[type="text"], .gs-app input.gs-search { font-size: 16px !important; }
      .gs-btn-ghost, .gs-btn-danger, .gs-btn-primary { min-height: 38px; }
    }
  `;



  // --- Place this directly in your component body, right before the return JSX ---

// 1. Create a fast lookup set of online emails
const onlineEmailSet = new Set(
  onlineUsers.map(u => u.email.toLowerCase().trim())
);

// 2. Derive the final list with up-to-the-second online flags
let filteredUsers = allUsers.map(user => ({
  ...user,
  isOnline: onlineEmailSet.has(user.email.toLowerCase().trim())
}));

 filteredUsers = filteredUsers.filter(u => u.email?.toLowerCase().trim() !== session?.user?.email?.toLowerCase().trim())
  .filter(u => userFilter === 'friends' ? u.isFriend : true)
  .filter(u => (u.username || '').toLowerCase().startsWith(userSearch.toLowerCase()));

  return (
  <div className="gs-app" style={{ fontFamily: "'Inter', system-ui, sans-serif", color: '#CCD6F6', backgroundColor: '#0A192F' }}>
    <style dangerouslySetInnerHTML={{ __html: globalCss }} />

    {/* ── Loading overlay ── */}
    {loading && (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,13,26,.75)', backdropFilter: 'blur(8px)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid rgba(0,102,255,.2)', borderTop: '3px solid #64FFDA', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
        <span style={{ fontSize: '13px', color: '#64FFDA', letterSpacing: '.5px' }}>Loading...</span>
      </div>
    )}

    {/* ── Header ── */}
    <div className="gs-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: '#E6F1FF', letterSpacing: '-.4px' }}>Gapshap</h2>
        <span style={{ fontSize: '11px', padding: '3px 10px', borderRadius: '20px', fontWeight: '600', letterSpacing: '.5px', background: isConnected ? 'rgba(100,255,218,.1)' : 'rgba(255,107,107,.1)', color: isConnected ? '#64FFDA' : '#FF6B6B', border: `1px solid ${isConnected ? 'rgba(100,255,218,.3)' : 'rgba(255,107,107,.3)'}` }}>
          {isConnected ? '● LIVE' : '○ OFFLINE'}
        </span>
      </div>

      {/* Action Area: Inbox & Profile Chips combined cleanly into one row container */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Inbox Notification Hub */}
        <div
          onClick={() => router.push('/inbox')}
          style={{ position: 'relative', cursor: 'pointer', padding: '8px', borderRadius: '8px', background: '#112240', border: '1px solid rgba(0,102,255,.18)', transition: 'all .2s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onMouseEnter={e => e.currentTarget.style.borderColor = '#0066FF'}
          onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(0,102,255,.18)'}
          title="Friend Requests"
        >
          <span style={{ fontSize: '18px' }}>📬</span>
          {inboxCount > 0 && (
            <span style={{ position: 'absolute', top: '-4px', right: '-4px', background: '#EF4444', color: '#fff', fontSize: '10px', fontWeight: '700', padding: '1px 5px', borderRadius: '10px', minWidth: '16px', textAlign: 'center' }}>
              {inboxCount}
            </span>
          )}
        </div>

        {/* User Account Profile Action Target */}
        <div
          onClick={() => router.push(`/profile/${session?.user?.username}`)}
          style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', padding: '7px 12px', borderRadius: '10px', background: '#112240', border: '1px solid rgba(0,102,255,.2)', transition: 'all .2s' }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = '#0066FF'; e.currentTarget.style.background = '#172A45'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(0,102,255,.2)'; e.currentTarget.style.background = '#112240'; }}
        >
          <div className="gs-userinfo" style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: '#8892B0' }}>Signed in as</div>
            <div className="gs-username">@{session?.user?.username || 'user'}</div>
          </div>
          <img
            src={session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${session?.user?.email}`}
            alt="avatar"
            style={{ width: '36px', height: '36px', borderRadius: '50%', border: '2px solid #0066FF', objectFit: 'cover' }}
          />
        </div>
      </div>
    </div>

    {/* ── Main grid ── */}
    <div className="gs-main" data-chat={!!activeChat} data-tab={mobileTab}>
      <div className="gs-sidebar">
      <div className="gs-tabs">
        {['rooms', 'people'].map(t => {
          const unreadTotal = t === 'people' ? Object.values(dmUnreadCounts).reduce((sum, n) => sum + (Number(n) || 0), 0) : 0;
          return (
            <button key={t} type="button" className="gs-tab" aria-pressed={mobileTab === t} onClick={() => setMobileTab(t)}>
              {t === 'rooms' ? 'Rooms' : 'People'}
              {unreadTotal > 0 && <span className="gs-badge">{unreadTotal}</span>}
            </button>
          );
        })}
      </div>

      {/* ── Panel 1: Rooms ── */}
      <div className="gs-col gs-col-rooms">
        <div className="gs-panel-head" style={{ flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#E6F1FF', textTransform: 'uppercase', letterSpacing: '.8px' }}>Rooms</span>
            <span style={{ fontSize: '11px', color: '#8892B0' }}>{discoverableGroups.length} total</span>
          </div>
          <input className="gs-search" placeholder="Search rooms..." value={groupSearch} onChange={e => setGroupSearch(e.target.value)} />
        </div>

        {/* Create room form */}
        <div style={{ padding: '10px 10px 4px', borderBottom: '1px solid rgba(255,255,255,.05)', flexShrink: 0 }}>
          <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <input
              className="gs-input"
              type="text"
              placeholder="New room name..."
              value={newGroupNameInput}
              onChange={e => setNewGroupNameInput(e.target.value)}
              disabled={!isConnected}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {['public', 'private'].map(t => (
                <label key={t} style={{ fontSize: '12px', color: '#8892B0', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input type="radio" name="groupType" value={t} checked={newGroupTypeInput === t} onChange={() => setNewGroupTypeInput(t)} disabled={!isConnected} />
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </label>
              ))}
              <button type="submit" className="gs-btn-primary" disabled={!isConnected || !newGroupNameInput.trim()} style={{ marginLeft: 'auto' }}>
                + Create
              </button>
            </div>
          </form>
        </div>

        {/* Scrollable room list */}
        <div className="gs-scrollable no-scrollbar">
          {filteredGroups.length === 0 && (
            <div style={{ textAlign: 'center', color: '#4A5568', fontSize: '13px', padding: '20px 0' }}>No rooms found</div>
          )}
          {filteredGroups.map(group => {
            const isOwner = group.createdBy?.toLowerCase().trim() === session?.user?.email?.toLowerCase().trim();
            return (
              <div key={group._id} className="gs-room-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: '#CCD6F6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    #{group.chatName}
                  </div>
                  <span className={`gs-tag gs-tag-${group.type}`}>{group.type}</span>
                </div>
                <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                  <button className="gs-btn-ghost" onClick={() => handleJoinGroup(group)} disabled={!isConnected}>Enter</button>
                  {isOwner && <button className="gs-btn-danger" onClick={e => handleDeleteGroup(group._id, e)}>Delete</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Panel 2: Users ── */}
      <div className="gs-col gs-col-people">
        <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
          {['all', 'friends'].map(f => (
            <button
              key={f}
              onClick={() => setUserFilter(f)}
              style={{
                flex: 1, padding: '5px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', border: 'none',
                background: userFilter === f ? '#0066FF' : 'rgba(136,146,176,.1)',
                color: userFilter === f ? '#fff' : '#8892B0',
                transition: 'all .18s'
              }}
            >
              {f === 'all' ? 'All Users' : 'Friends'}
            </button>
          ))}
        </div>

        <div className="gs-panel-head" style={{ flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#E6F1FF', textTransform: 'uppercase', letterSpacing: '.8px' }}>People</span>
            <span style={{ fontSize: '11px', color: '#64FFDA' }}>● {onlineUsers.filter(u => u.email?.toLowerCase() !== session?.user?.email?.toLowerCase()).length} online</span>
          </div>
          <input className="gs-search" placeholder="Search people..." value={userSearch} onChange={e => setUserSearch(e.target.value)} />
        </div>

        {/* Scrollable user list */}
        <div className="gs-scrollable no-scrollbar">
          {filteredUsers.length === 0 && (
            <div style={{ textAlign: 'center', color: '#4A5568', fontSize: '13px', padding: '20px 0' }}>No users found</div>
          )}
          {filteredUsers.map(userObj => {
            const unread = dmUnreadCounts[userObj.email] || 0;

            if (userObj.email === session?.user?.email) {
              return null;
            }
            return (
              <div key={userObj.email} className="gs-user-row">
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1, minWidth: 0 }}
                  onClick={() => router.push(`/profile/${userObj.username}`)}
                >
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <img
                      src={userObj.pfp || `https://api.dicebear.com/7.x/bottts/svg?seed=${userObj.username}`}
                      alt={userObj.username}
                      style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover', border: userObj.isOnline ? '2px solid rgba(100,255,218,.5)' : '2px solid rgba(136,146,176,.2)' }}
                    />
                    <span style={{ position: 'absolute', bottom: '1px', right: '1px', width: '9px', height: '9px', borderRadius: '50%', background: userObj.isOnline ? '#64FFDA' : '#4A5568', border: '2px solid #0A192F' }} />
                  </div>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: '#CCD6F6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {userObj.username}
                      </span>
                      {unread > 0 && (
                        <span style={{ background: '#EF4444', color: '#fff', fontSize: '10px', fontWeight: '700', padding: '1px 6px', borderRadius: '10px', flexShrink: 0 }}>
                          {unread}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '11px', color: userObj.isOnline ? '#64FFDA' : '#4A5568', marginTop: '1px' }}>
                      {userObj.isOnline ? 'Online' : 'Offline'}
                    </div>
                  </div>
                </div>

                {userObj.isFriend && (
                  <span className="gs-friend-tag" style={{ fontSize: '9px', fontWeight: '700', padding: '2px 6px', borderRadius: '8px', background: 'rgba(100,255,218,.12)', color: '#64FFDA', border: '1px solid rgba(100,255,218,.25)', letterSpacing: '.3px', flexShrink: 0, marginRight: '6px' }}>
                    FRIEND
                  </span>
                )}

                <button className="gs-btn-ghost" onClick={() => handleStartDM(userObj.email, userObj.username)} style={{ flexShrink: 0 }}>
                  Chat
                </button>
              </div>
            );
          })}
        </div>
      </div>

      </div>

      {/* ── Panel 3: Active chat ── */}
      {activeChat && (
        <div className="gs-chat">
          {/* Chat header */}
          <div style={{ padding: '13px 16px', borderBottom: '1px solid rgba(255,255,255,.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: '700', color: '#E6F1FF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeChat.type === 'dm' ? `💬 ${activeChat.name}` : `# ${activeChat.name}`}
              </div>
              <div style={{ fontSize: '11px', color: '#8892B0', marginTop: '1px' }}>
                {activeChat.type === 'dm' ? 'Direct message' : activeChat.isWaiting ? 'Awaiting approval...Keep refreshing to see changes' : 'Group room'}
              </div>
            </div>
            <button
              onClick={() => { handleCloseChat() }}
              style={{ background: 'transparent', border: 'none', color: '#8892B0', fontSize: '18px', cursor: 'pointer', padding: '4px 8px', borderRadius: '6px', transition: 'all .2s', lineHeight: 1 }}
              onMouseEnter={e => { e.currentTarget.style.color = '#FF6B6B'; e.currentTarget.style.background = 'rgba(255,107,107,.1)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = '#8892B0'; e.currentTarget.style.background = 'transparent'; }}
             aria-label="Close chat"><span className="gs-close">✕</span><span className="gs-back">← Back</span></button>
          </div>

          {/* Join requests */}
          {joinRequests.length > 0 && (
            <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(0,102,255,.2)', display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0, maxHeight: '120px', overflowY: 'auto' }}>
              {joinRequests.map((req, i) => (
                <div key={i} style={{ background: 'rgba(0,102,255,.08)', border: '1px solid rgba(0,102,255,.25)', borderRadius: '8px', padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: '#CCD6F6', minWidth: 0, overflowWrap: 'anywhere' }}>
                    🔑 <b>{req.requestingUserEmail}</b> wants to join <b>#{req.groupName}</b>
                  </span>
                  <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                    <button className="gs-btn-primary" style={{ padding: '4px 10px', fontSize: '11px' }} onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'approve')}>Allow</button>
                    <button className="gs-btn-danger" style={{ padding: '4px 10px', fontSize: '11px' }} onClick={() => handleProcessRequest(req.groupId, req.requestingUserEmail, 'reject')}>Deny</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Messages area container */}
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
            <div
              ref={messageBoxRef}
              onScroll={handleScroll}
              className="no-scrollbar"
              style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              {logs.map((log, i) => {
                if (log.sender === 'system') {
                  return (
                    <div key={i} style={{ textAlign: 'center' }} id={log._id ? `msg-${log._id}` : undefined}>
                      <span style={{ fontSize: '11px', color: '#4A5568', background: 'rgba(255,255,255,.03)', padding: '3px 12px', borderRadius: '10px' }}>
                        {log.message}
                      </span>
                    </div>
                  );
                }

                if (log.sender === 'system-request') {
                  return (
                    <div key={i} style={{ background: 'rgba(23, 42, 69, 0.4)', border: '1px solid rgba(100, 255, 218, 0.1)', padding: '12px 16px', borderRadius: '12px', margin: '10px auto', maxWidth: '85%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '13px', color: '#CCD6F6', textAlign: 'center' }}>{log.message}</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => handleResolveRequest(log.groupId, log.targetEmail, 'approve')} style={{ background: '#00B4D8', border: 'none', color: '#0A192F', padding: '4px 14px', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}>
                          Approve
                        </button>
                        <button onClick={() => handleResolveRequest(log.groupId, log.targetEmail, 'reject')} style={{ background: 'transparent', border: '1px solid #FF4A4A', color: '#FF4A4A', padding: '4px 14px', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}>
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                }

                const isString = typeof log === 'string';
                const text = isString ? log : log.message;
                const senderRaw = isString ? (log.startsWith('Me:') ? 'Me' : log.split(':')[0]) : log.sender;
                const isMe = senderRaw === 'Me';
                const cleanText = text.startsWith(`${senderRaw}:`) ? text.slice(senderRaw.length + 1).trim() : text;

                const avatarSrc = isMe
                  ? (session?.user?.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${session?.user?.email}`)
                  : (log.pfp || `https://api.dicebear.com/7.x/bottts/svg?seed=${senderRaw}`);

                const formatFileSize = (bytes) => {
                  if (!bytes || isNaN(bytes)) return '0 Bytes';
                  const k = 1024;
                  const sizes = ['Bytes', 'KB', 'MB'];
                  const index = Math.floor(Math.log(bytes) / Math.log(k));
                  return parseFloat((bytes / Math.pow(k, index)).toFixed(2)) + ' ' + sizes[index];
                };

                // Normalized to use camelCase "fileDetails" explicitly down the line
                const hasCaption = log.fileDetails?.caption;

                return (
                  <div
                    key={i}
                    data-msg-id={log._id ? String(log._id) : undefined}
                    id={log._id ? `msg-${log._id}` : undefined}
                    className="msg-bubble"
                    style={{ display: 'flex', flexDirection: isMe ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: '8px', margin: '12px 0' }}
                  >
                    <img
                      src={avatarSrc}
                      alt=""
                      onClick={() => router.push(isMe ? `/profile/${session?.user?.username}` : `/profile/${encodeURIComponent(senderRaw)}`)}
                      style={{ width: '32px', height: '32px', borderRadius: '50%', border: isMe ? '1.5px solid #0066FF' : '1.5px solid rgba(100,255,218,.4)', objectFit: 'cover', cursor: 'pointer', flexShrink: 0, transition: 'transform .15s' }}
                      onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                      onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                    />

                    <div className="gs-bubble-wrap" style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start', gap: '3px' }}>
                      <span style={{ fontSize: '10px', color: '#4A5568', padding: '0 4px' }}>{isMe ? 'You' : senderRaw}</span>

                      <div style={{
                        padding: log.messageType === 'image' && !hasCaption ? '4px' : '9px 14px',
                        borderRadius: isMe ? '14px 2px 14px 14px' : '2px 14px 14px 14px',
                        fontSize: '13px',
                        lineHeight: '1.45',
                        wordBreak: 'break-word',
                        background: isMe ? '#0066FF' : '#172A45',
                        color: '#E6F1FF',
                        border: isMe ? 'none' : '1px solid rgba(255,255,255,.07)',
                        boxShadow: '0 2px 8px rgba(0,0,0,.25)',
                        overflow: 'hidden'
                      }}>

                        {/* 📝 Case 1: Plain Text Message Format */}
                        {(!log.messageType || log.messageType === 'text') && (
                          <div style={{ whiteSpace: 'pre-wrap' }}>{cleanText}</div>
                        )}

                        {/* 🖼️ Case 2: Shared Image Media Card */}
                        {log.messageType === 'image' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <img
                              src={text}
                              alt="Uploaded payload content"
                              style={{ maxWidth: '100%', maxHeight: '260px', display: 'block', borderRadius: '10px', objectFit: 'cover', cursor: 'pointer' }}
                              loading="lazy"
                              onClick={() => window.open(text, '_blank')}
                            />
                            {hasCaption && (
                              <div style={{ whiteSpace: 'pre-wrap', padding: '2px 4px 4px 4px', color: '#E6F1FF' }}>
                                {log.fileDetails.caption}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 🎥 Case 3: Shared Video Embed Layer */}
                        {log.messageType === 'video' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <video controls style={{ maxWidth: '100%', maxHeight: '260px', display: 'block', borderRadius: '10px' }}>
                              <source src={text} />
                              Your browser does not support playing this format.
                            </video>
                            {hasCaption && (
                              <div style={{ whiteSpace: 'pre-wrap', padding: '2px 2px 2px 2px', color: '#E6F1FF' }}>
                                {log.fileDetails.caption}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 📁 Case 4: File Attachment Block Component */}
                        {log.messageType === 'file' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <a
                              href={text}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', color: '#E6F1FF' }}
                            >
                              <div style={{ background: 'rgba(255,255,255,0.1)', width: '36px', height: '36px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0 }}>
                                📄
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: '0' }}>
                                <span style={{ fontWeight: '500', fontSize: '12px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                  {log.fileDetails?.name || 'Attachment File'}
                                </span>
                                <span style={{ fontSize: '10px', color: 'rgba(230,241,255,0.6)' }}>
                                  {formatFileSize(log.fileDetails?.size)}
                                </span>
                              </div>
                              <span style={{ fontSize: '12px', opacity: 0.6, marginLeft: '6px' }}>⬇️</span>
                            </a>
                            {hasCaption && (
                              <div style={{ whiteSpace: 'pre-wrap', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '8px', color: '#E6F1FF' }}>
                                {log.fileDetails.caption}
                              </div>
                            )}
                          </div>
                        )}

                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Message input area */}
          {!activeChat.isDeleted && !activeChat.isWaiting && (
            <>
              <form
                onSubmit={handleSend}
                style={{
                  padding: '12px 14px',
                  borderTop: '1px solid rgba(255,255,255,.05)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexShrink: 0,
                  position: 'relative'
                }}
              >
                {/* Floating Emoji Picker */}
                {showEmojiPicker && (
                  <div ref={emojiPickerRef} className="gs-emoji">
                    <EmojiPicker
                      theme="dark"
                      onEmojiClick={handleEmojiClick}
                      searchPlaceholder="Search emojis..."
                      width="100%"
                      height="min(400px, 50dvh)"
                      skinTonesDisabled
                    />
                  </div>
                )}

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                  accept="image/*,video/*,application/pdf,.doc,.docx,.zip"
                />

                <button
                  type="button"
                  disabled={isUploading || !activeChat || activeChat.isDeleted}
                  onClick={triggerFileSelect}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#9CA3AF',
                    fontSize: '18px',
                    cursor: (isUploading || !activeChat || activeChat.isDeleted) ? 'not-allowed' : 'pointer',
                    opacity: (isUploading || !activeChat || activeChat.isDeleted) ? 0.4 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justify: 'center',
                    padding: '0 4px',
                    transition: 'color 0.2s'
                  }}
                  className="hover:text-teal-400"
                >
                  {isUploading ? (
                    <span className="animate-spin inline-block w-5 h-5 border-2 border-teal-400 border-t-transparent rounded-full" />
                  ) : (
                    "📎"
                  )}
                </button>

                <button
                  type="button"
                  disabled={!activeChat || activeChat.isDeleted}
                  onClick={() => setShowEmojiPicker(prev => !prev)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    fontSize: '18px',
                    cursor: (!activeChat || activeChat.isDeleted) ? 'not-allowed' : 'pointer',
                    opacity: (!activeChat || activeChat.isDeleted) ? 0.4 : 1,
                    padding: '0 4px',
                    transition: 'transform 0.1s'
                  }}
                  onMouseEnter={e => !e.currentTarget.disabled && (e.currentTarget.style.transform = 'scale(1.15)')}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                >
                  😊
                </button>

                <input
                  className="gs-input"
                  type="text"
                  value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  disabled={!activeChat || activeChat.isDeleted}
                  placeholder={
                    activeChat?.isDeleted
                      ? "This chat is archived"
                      : `Message ${activeChat.type === 'dm' ? activeChat.name : '#' + activeChat.name}...`
                  }
                  style={{ flex: 1, minWidth: 0 }}
                />

                <button
                  type="submit"
                  disabled={!inputVal.trim() || !activeChat || activeChat.isDeleted}
                  style={{
                    background: '#0066FF',
                    border: 'none',
                    color: '#fff',
                    borderRadius: '8px',
                    padding: '0 clamp(12px, 3vw, 20px)',
                    fontWeight: '600',
                    fontSize: '13px',
                    alignSelf: 'stretch',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: (inputVal.trim() && activeChat && !activeChat.isDeleted) ? 'pointer' : 'not-allowed',
                    opacity: (inputVal.trim() && activeChat && !activeChat.isDeleted) ? 1 : 0.5,
                    transition: 'all .2s',
                    flexShrink: 0
                  }}
                >
                  Send
                </button>
              </form>

              {/* 🖼️ Media Caption Preview Overlay */}
              {previewData && (
                <div className="gs-modal-overlay">
                  <div className="gs-modal">
                    
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#E6F1FF', fontWeight: '600', fontSize: '14px' }}>Preview Attachment</span>
                      <button type="button" onClick={() => { setPreviewData(null); setCaptionVal(''); }} style={{ background: 'transparent', border: 'none', color: '#8892B0', cursor: 'pointer', fontSize: '16px' }}>✕</button>
                    </div>

                    <div className="gs-modal-media">
                      {previewData.type === 'image' && (
                        <img src={previewData.url} alt="Upload preview" />
                      )}
                      {previewData.type === 'video' && (
                        <video src={previewData.url} controls />
                      )}
                      {previewData.type === 'file' && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', color: '#E6F1FF' }}>
                          <span style={{ fontSize: '48px' }}>📄</span>
                          <span style={{ fontSize: '13px', textAlign: 'center', opacity: 0.8, maxWidth: '80%', wordBreak: 'break-all' }}>{previewData.name}</span>
                        </div>
                      )}
                    </div>

                    <form onSubmit={handleSendMediaWithCaption} style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                      <input
                        type="text"
                        value={captionVal}
                        onChange={(e) => setCaptionVal(e.target.value)}
                        placeholder="Add a caption..."
                        autoFocus
                        style={{ background: '#172A45', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px 14px', color: '#E6F1FF', fontSize: '13px', outline: 'none', width: '100%', boxSizing: 'border-box' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                        <button type="button" onClick={() => { setPreviewData(null); setCaptionVal(''); }} style={{ background: 'transparent', border: 'none', color: '#8892B0', fontSize: '13px', padding: '8px 16px', cursor: 'pointer' }}>
                          Cancel
                        </button>
                        <button type="submit" style={{ background: '#0066FF', border: 'none', color: '#fff', borderRadius: '8px', padding: '8px 24px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>
                          Send
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}

          {activeChat.isWaiting && (
            <div style={{ padding: '14px', borderTop: '1px solid rgba(255,255,255,.05)', textAlign: 'center', color: '#FFA500', fontSize: '13px', flexShrink: 0 }}>
              ⏳ Waiting for the room owner to approve your request...
            </div>
          )}
        </div>
      )}
    </div>
  </div>
);
}