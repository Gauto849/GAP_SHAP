const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config({ path: '../../.env.local' });

const connectDb = require('../db');
const Message = require('../models/Message');
const User = require('../models/User');
const Group = require('../models/Group');

const app = express();

// Configuration Middleware setup
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Establish Database Connectivity Stream
connectDb();

const httpServer = http.createServer(app);
const io = new Server(httpServer, { 
  cors: { origin: "http://localhost:3000" },
  pingTimeout: 60000, 
  pingInterval: 25000 
});

// Dynamic Node Allocation Cache Map
const onlineUsers = new Map();

function broadcastOnlineUsers() {
  const usersList = [];
  onlineUsers.forEach((data, email) => {
    usersList.push({
      email: email,
      username: data.username,
      activeTabs: data.socketIds.length 
    });
  });
  io.emit("update_users_list", usersList);
}

// ==========================================
//          HTTP API ROUTE ROUTERS
// ==========================================

// Pull all room records sorted by latest creation timestamps
app.get('/api/groups', async (req, res) => {
  try {
    const groups = await Group.find({}).sort({ createdAt: -1 });
    return res.status(200).json(groups || []);
  } catch (error) {
    console.error("Fetch Groups Error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// Submit an access request validation flag to a private room channel
app.post('/api/groups/:id/request-join', async (req, res) => {
  const { id } = req.params;
  const { email } = req.body; 
  if (!email) return res.status(400).json({ error: "User identity tracking parameter required." });

  try {
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ error: "Group channel matching ID not found." });

    const userEmailClean = email.toLowerCase().trim();
    
    // Scan standard array entries cleanly using pre-casted maps
    const currentPending = (group.pendingRequests || []).map(p => p.toLowerCase().trim());
    if (!currentPending.includes(userEmailClean)) {
      group.pendingRequests.push(userEmailClean);
      group.markModified('pendingRequests');
      await group.save();
    }

    // Ping the owner over WebSockets immediately if they are online
    const ownerData = onlineUsers.get(group.createdBy.toLowerCase().trim());
    if (ownerData && Array.isArray(ownerData.socketIds)) {
      ownerData.socketIds.forEach(socketId => {
        io.to(socketId).emit('join_request_received', {
          groupId: id,
          groupName: group.chatName,
          requestingUserEmail: userEmailClean
        });
      });
    }

    return res.status(200).json({ message: "Request placed on queue processing sequence.", group });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Authorize or Deny pending room membership processing channels
app.post('/api/groups/:id/handle-request', async (req, res) => {
  const { id } = req.params;
  const { ownerEmail, targetUserEmail, action } = req.body; 

  if (!ownerEmail || !targetUserEmail || !action) {
    return res.status(400).json({ error: "Missing identity processing parameters." });
  }

  try {
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ error: "Group identity mapping missing." });

    const cleanOwnerEmail = ownerEmail.toLowerCase().trim();
    const cleanTargetEmail = targetUserEmail.toLowerCase().trim();

    if (group.createdBy.toLowerCase().trim() !== cleanOwnerEmail) {
      return res.status(403).json({ error: "Forbidden: Administrative access required." });
    }

    // Slice targets from the collection arrays seamlessly
    let updatedPending = (group.pendingRequests || [])
      .map(e => e.toLowerCase().trim())
      .filter(e => e !== cleanTargetEmail);
    
    group.pendingRequests = updatedPending;

    if (action === 'approve') {
      const currentMembers = (group.members || []).map(m => m.toLowerCase().trim());
      if (!currentMembers.includes(cleanTargetEmail)) {
        group.members.push(cleanTargetEmail);
      }
    }
    
    group.markModified('pendingRequests');
    group.markModified('members');
    await group.save();

    // Broadcast the processing resolution to the targeted client socket mapping
    const targetUserData = onlineUsers.get(cleanTargetEmail);
    if (targetUserData && Array.isArray(targetUserData.socketIds)) {
      targetUserData.socketIds.forEach(socketId => {
        io.to(socketId).emit('join_request_resolved', {
          groupId: id,
          groupName: group.chatName,
          status: action 
        });
      });
    }

    return res.status(200).json({ message: `Successfully executed: ${action}`, group });
  } catch (error) {
    console.error("Error running request transaction handle:", error);
    return res.status(500).json({ error: error.message });
  }
});

// Spawn a new distinct chat room document instance boundary
app.post('/api/groups/new', async (req, res) => {
  const { chatName, email, type } = req.body; 
  if (!chatName || !chatName.trim()) return res.status(400).json({ error: "Group room name key required." });
  if (!email) return res.status(400).json({ error: "Owner identity parameter missing." });

  try {
    const cleanName = chatName.trim();
    const existingGroup = await Group.findOne({ chatName: { $regex: new RegExp(`^${cleanName}$`, 'i') } });
    if (existingGroup) return res.status(400).json({ error: "Group room name already declared." });

    const newGroup = await Group.create({ 
      chatName: cleanName,
      createdBy: email.toLowerCase().trim(),
      type: type || 'public',
      pendingRequests: [],
      members: [email.toLowerCase().trim()] 
    });
    
    io.emit('group_created', newGroup);
    return res.status(201).json(newGroup);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Drop an explicit chat room namespace cleanly along with historical logs
app.delete('/api/groups/:id', async (req, res) => {
  const { id } = req.params;
  const { email } = req.body; 
  if (!email) return res.status(400).json({ error: "Unauthorized endpoint validation intercept." });

  try {
    const targetGroup = await Group.findById(id);
    if (!targetGroup) return res.status(404).json({ error: "Target group not found." });

    if (targetGroup.createdBy.toLowerCase().trim() !== email.toLowerCase().trim()) {
      return res.status(403).json({ error: "Forbidden: Resource deletion denied." });
    }

    await Group.findByIdAndDelete(id);
    await Message.deleteMany({ groupId: id });

    io.emit('group_deleted', id);
    return res.status(200).json({ message: "Group storage records dropped.", groupId: id });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Pull historical messaging logs for a targeted room
app.get('/api/group-history', async (req, res) => {
  const { groupId, email } = req.query; 
  if (!groupId || !email) return res.status(400).json({ error: "Query strings missing parsing properties." });

  try {
    const group = await Group.findById(groupId).lean();
    if (!group) return res.status(404).json({ error: "Target group room space missing." });

    const clientEmail = email.toLowerCase().trim();
    const isOwner = group.createdBy.toLowerCase().trim() === clientEmail;
    const isMember = group.members && group.members.some(m => m.toLowerCase().trim() === clientEmail);

    if (group.type === 'private' && !isOwner && !isMember) {
      return res.status(403).json({ error: "Forbidden: Private channel access authorization check failed." });
    }

    const messages = await Message.find({ groupId: groupId })
      .populate("sender", "username email")
      .sort({ createdAt: 1 });

    return res.status(200).json(messages || []);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Update profile usernames securely without altering immutable _id fields
app.post('/api/users/update-username', async (req, res) => {
  const { email, username } = req.body;
  if (!email || !username) return res.status(400).json({ error: "Identity fields missing parameters." });
  try {
    const updatedUser = await User.findOneAndUpdate(
      { email: email.toLowerCase().trim() },
      { username: username.trim() },
      { new: true, upsert: true } // Creates user row automatically if not yet tracked
    );
    return res.status(200).json({ message: "Success", user: updatedUser });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Availability tracking pipeline logic checker
app.get('/api/users/check-username', async (req, res) => {
  const { username } = req.query;
  if (!username) return res.status(400).json({ error: "Username query string missing parameters." });
  try {
    const existingUser = await User.findOne({ username: username.trim() });
    return res.status(200).json({ available: !existingUser });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Fetch private DM history logs
app.get('/api/history', async (req, res) => {
  const { myEmail, targetEmail } = req.query;
  if (!myEmail || !targetEmail) return res.status(400).json({ error: "Routing tokens missing parsing fields." });
  try {
    const me = await User.findOne({ email: myEmail.toLowerCase().trim() });
    const them = await User.findOne({ email: targetEmail.toLowerCase().trim() });
    if (!me || !them) return res.status(404).json({ error: "User documents mismatch bounds." });

    const messages = await Message.find({
      $or: [
        { sender: me._id, recipient: them._id },
        { sender: them._id, recipient: me._id }
      ]
    })
    .populate("sender", "username email")
    .sort({ createdAt: 1 });

    return res.status(200).json(messages || []);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
//          SOCKET.IO CORE CORE ENGINE
// ==========================================

io.on("connection", (socket) => {
  console.log(`⚡ Active tracking connection initialized: ${socket.id}`);
  
  socket.on("setup_presence", async (userEmail) => {
    if (!userEmail) return;
    const emailKey = userEmail.toLowerCase().trim();

    let dbUsername = "Anonymous";
    try {
      const userDoc = await User.findOne({ email: emailKey });
      if (userDoc && userDoc.username) dbUsername = userDoc.username;
    } catch (err) {
      console.error(err);
    }
    
    if (onlineUsers.has(emailKey)) {
      const existingData = onlineUsers.get(emailKey);
      if (!existingData.socketIds.includes(socket.id)) existingData.socketIds.push(socket.id);
      existingData.username = dbUsername; 
      onlineUsers.set(emailKey, existingData);
    } else {
      onlineUsers.set(emailKey, { socketIds: [socket.id], username: dbUsername });
    }
    broadcastOnlineUsers();
  });

  socket.on("join_group", async (data) => {
    const { groupId, userEmail } = typeof data === 'object' ? data : { groupId: data, userEmail: null };
    if (!groupId) return;

    try {
      const group = await Group.findById(groupId);
      if (!group) return;

      if (group.type === 'private' && userEmail) {
        const emailClean = userEmail.toLowerCase().trim();
        const isOwner = group.createdBy.toLowerCase().trim() === emailClean;
        const isMember = group.members && group.members.some(m => m.toLowerCase().trim() === emailClean);
        if (!isOwner && !isMember) return; // Drop intercept silently if unauthorized
      }

      socket.join(groupId);
    } catch (err) {
      console.error(err);
    }
  });

  socket.on("send_message", async (data) => {
    const { senderEmail, type, targetEmail, groupId, content } = data;
    if (!senderEmail || !content || !type) return;

    try {
      const senderUser = await User.findOne({ email: senderEmail.toLowerCase().trim() });
      if (!senderUser) return;

      let messagePacket = {
        senderEmail: senderUser.email,
        senderName: senderUser.username,
        content: content.trim(),
        type: type,
        createdAt: new Date()
      };

      if (type === 'dm' && targetEmail) {
        const recipientUser = await User.findOne({ email: targetEmail.toLowerCase().trim() });
        if (!recipientUser) return;

        const newMessage = await Message.create({
          sender: senderUser._id,
          recipient: recipientUser._id,
          content: content.trim()
        });
        messagePacket._id = newMessage._id;

        // Propagate down to all target channels of recipient tabs
        const targetData = onlineUsers.get(targetEmail.toLowerCase().trim());
        if (targetData && Array.isArray(targetData.socketIds)) {
          targetData.socketIds.forEach(socketId => {
            io.to(socketId).emit("receive_message", messagePacket);
          });
        }
        
        // Reflect parameters down to sender instances as well
        const senderData = onlineUsers.get(senderEmail.toLowerCase().trim());
        if (senderData && Array.isArray(senderData.socketIds)) {
          senderData.socketIds.forEach(socketId => {
            io.to(socketId).emit("receive_message", messagePacket);
          });
        }
      }
      else if (type === 'group' && groupId) {
        const newMessage = await Message.create({
          sender: senderUser._id,
          groupId: groupId,
          content: content.trim()
        });

        messagePacket._id = newMessage._id;
        messagePacket.groupId = groupId;
        io.to(groupId).emit("receive_message", messagePacket);
      }
    } catch (error) {
      console.error("❌ Message routing deployment processing drop:", error);
    }
  });

  socket.on("disconnect", () => {
    for (let [emailKey, data] of onlineUsers.entries()) {
      if (data.socketIds.includes(socket.id)) {
        data.socketIds = data.socketIds.filter(id => id !== socket.id);
        if (data.socketIds.length === 0) {
          onlineUsers.delete(emailKey);
        } else {
          onlineUsers.set(emailKey, data);
        }
        break; 
      }
    }
    broadcastOnlineUsers();
  });
});

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => console.log(`Gapshap Core Engine running on port ${PORT}`));