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
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure the local uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir);
}

// Serve the uploaded image files statically
app.use('/uploads', express.static(uploadDir));

// Multer storage processing configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 } // 2MB image max limit
});
// Configuration Middleware setup
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json({limit : "10000mb"}));
app.use(express.urlencoded({limit:"10000mb", extended: true }));

// Establish Database Connectivity Stream
connectDb();

const httpServer = http.createServer(app);
const io = new Server(httpServer, { 
  cors: { origin: "http://localhost:3000" },
  pingTimeout: 60000, 
  pingInterval: 25000 
});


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


// GET ALL REGISTERED USERS
app.get('/api/Users', async (req, res) => {
  try {
    const { viewerEmail } = req.query;
    let viewerFriendIds = [];

    if (viewerEmail) {
      const viewer = await User.findOne({ email: viewerEmail.toLowerCase().trim() });
      if (viewer) viewerFriendIds = (viewer.friends || []).map(id => id.toString());
    }

    const users = await User.find({}).select('username email pfp');
    const formatted = users.map(user => ({
      _id: user._id,
      username: user.username,
      email: user.email,
      pfp: user.pfp || '',
      isOnline: onlineUsers.has(user.email.toLowerCase().trim()),
      isFriend: viewerFriendIds.includes(user._id.toString()),
    }));

    return res.status(200).json(formatted);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});


// Save last-read message for a chat


app.post('/api/users/last-read', async (req, res) => {
  const { userEmail, chatKey, messageId } = req.body;
  if (!userEmail || !chatKey || !messageId) {
    return res.status(400).json({ error: 'Missing fields' });
  }
  try {
    await User.findOneAndUpdate(
      { email: userEmail.toLowerCase().trim() },
      { $set: { [`lastReadMessages.${chatKey}`]: messageId } }
    );
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});


// POST: /api/users/upload-pfp
app.post('/api/users/upload-pfp', upload.single('pfp'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  // Creates lightweight reference string: http://localhost:5000/uploads/pfp-...
  const fileUrl = `http://localhost:5000/uploads/${req.file.filename}`;
  return res.status(200).json({ url: fileUrl });
});

// Express Backend: Toggle Follow/Unfollow Relationship
// Expects: req.body.currentUserEmail (or grabbed via your auth middleware)
// Express Backend: Fixed Toggle Follow/Unfollow Relationship
app.post('/api/users/profile/:username/follow', async (req, res) => {
  const targetUsername = req.params.username.trim();
  const { currentUserEmail } = req.body; 

  if (!currentUserEmail || !targetUsername) {
    return res.status(400).json({ error: "Missing identity credentials for transaction" });
  }

  try {
    // 1. Locate both participants in the database
    const me = await User.findOne({ email: currentUserEmail.toLowerCase().trim() });
    const targetUser = await User.findOne({ username: new RegExp(`^${targetUsername}$`, 'i') });

    if (!me || !targetUser) {
      return res.status(404).json({ error: "One or more nodes could not be discovered across network clusters" });
    }

    // 2. Prevent self-targeting relationships
    // Safe comparison using the BSON ObjectId .equals() method
    if (me._id.equals(targetUser._id)) {
      return res.status(400).json({ error: "Self-referencing relationships are restricted on this node" });
    }

    // Ensure the array references exist on the loaded documents
    if (!me.following) me.following = [];
    if (!targetUser.followers) targetUser.followers = [];

    // 3. Check relationship matrix using ObjectIds instead of strings
    // We check if targetUser._id exists inside my 'following' array
    const isAlreadyFollowing = me.following.some(id => id.toString() === targetUser._id.toString());

    if (isAlreadyFollowing) {
      // UNFOLLOW: Pull targetUser's _id from my following array; pull my _id from their followers array
      await User.updateOne({ _id: me._id }, { $pull: { following: targetUser._id } });
      await User.updateOne({ _id: targetUser._id }, { $pull: { followers: me._id } });
      
      return res.status(200).json({ isFollowing: false, message: "Successfully disconnected from node" });
    } else {
      // FOLLOW: Push targetUser's _id into my following array; push my _id into their followers array
      await User.updateOne({ _id: me._id }, { $addToSet: { following: targetUser._id } });
      await User.updateOne({ _id: targetUser._id }, { $addToSet: { followers: me._id } });
      
      return res.status(200).json({ isFollowing: true, message: "Successfully established link with node" });
    }

  } catch (error) {
    console.error("Error managing relationship pipeline:", error);
    return res.status(500).json({ error: "Internal Server Error", message: error.message });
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


// Send a friend request
app.post('/api/users/send-friend-request', async (req, res) => {
  const { senderEmail, targetUsername } = req.body;
  if (!senderEmail || !targetUsername) return res.status(400).json({ error: 'Missing fields' });

  try {
    const sender = await User.findOne({ email: senderEmail.toLowerCase().trim() });
    const target = await User.findOne({ username: new RegExp(`^${targetUsername}$`, 'i') });
    if (!sender || !target) return res.status(404).json({ error: 'User not found' });
    if (sender._id.equals(target._id)) return res.status(400).json({ error: 'Cannot add yourself' });

    const alreadyFriends = sender.friends.some(id => id.equals(target._id));
    if (alreadyFriends) return res.status(400).json({ error: 'Already friends' });

    const alreadySent = sender.sentRequests.some(id => id.equals(target._id));
    if (alreadySent) return res.status(400).json({ error: 'Request already sent' });

    // Check if target already sent a request to sender — auto-accept
    const theyAlreadySent = target.sentRequests.some(id => id.equals(sender._id));
    if (theyAlreadySent) {
      await User.updateOne({ _id: sender._id }, { $addToSet: { friends: target._id }, $pull: { friendRequests: target._id } });
      await User.updateOne({ _id: target._id }, { $addToSet: { friends: sender._id }, $pull: { sentRequests: sender._id } });
      return res.status(200).json({ status: 'friends', message: 'Auto-accepted — you are now friends' });
    }

    await User.updateOne({ _id: sender._id }, { $addToSet: { sentRequests: target._id } });
    await User.updateOne({ _id: target._id }, { $addToSet: { friendRequests: sender._id } });

    return res.status(200).json({ status: 'pending', message: 'Friend request sent' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Accept or decline a friend request
app.post('/api/users/handle-friend-request', async (req, res) => {
  const { userEmail, senderEmail, action } = req.body;
  if (!userEmail || !senderEmail || !action) return res.status(400).json({ error: 'Missing fields' });

  try {
    const user   = await User.findOne({ email: userEmail.toLowerCase().trim() });
    const sender = await User.findOne({ email: senderEmail.toLowerCase().trim() });
    if (!user || !sender) return res.status(404).json({ error: 'User not found' });

    // Remove from both pending arrays regardless of action
    await User.updateOne({ _id: user._id },   { $pull: { friendRequests: sender._id } });
    await User.updateOne({ _id: sender._id }, { $pull: { sentRequests:   user._id   } });

    if (action === 'accept') {
      await User.updateOne({ _id: user._id },   { $addToSet: { friends: sender._id } });
      await User.updateOne({ _id: sender._id }, { $addToSet: { friends: user._id   } });
      return res.status(200).json({ status: 'accepted' });
    }

    return res.status(200).json({ status: 'declined' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Get all pending incoming friend requests for a user (with full profile data)
app.get('/api/users/friend-requests/:email', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.params.email.toLowerCase().trim() })
      .populate('friendRequests', 'username email pfp');
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json(user.friendRequests || []);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/group-search?q=dev
app.get('/api/group-search/:id', async (req, res) => {
 try {
    const groupId = req.params.id;

    // 1. Find the group directly by its unique MongoDB ObjectId
    const group = await Group.findById(groupId);

    // 2. If the group doesn't exist, return a 404
    if (!group) {
      return res.status(404).json({ error: "Group not found." });
    }

    // 3. Return the full group object (which automatically includes the allowedUsers array)
    return res.status(200).json(group);

  } catch (error) {
    console.error("Error fetching group by ID:", error);

    // ⚡ Safely catch CastError if the frontend sends a malformed or corrupted ID string
    if (error.name === 'CastError') {
      return res.status(400).json({ error: "Invalid Group ID format structure." });
    }

    return res.status(500).json({ error: "Internal Server Error" });
  }
});

// 🏠 Fetch persistent pending requests for a specific group
app.get('/api/groups/:groupId/pending-requests', async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Standardize structure whether your schema uses plain strings or objects
    const requests = (group.pendingRequests || []).map(item => {
      if (typeof item === 'string') {
        return { email: item, username: item.split('@')[0] };
      }
      return item; 
    });


    console.log(requests);
    return res.status(200).json(requests);
  } catch (error) {
    console.error('Error fetching pending requests:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ⚔️ Approve or Reject a user's private group join request
app.post('/api/groups/:groupId/resolve-request', async (req, res) => {
  try {
    const { groupId } = req.params;
    const { email, action } = req.body; // action: 'approve' or 'reject'

    if (!email || !action) {
      return res.status(400).json({ error: 'Missing required fields: email and action' });
    }

    const targetEmail = email.toLowerCase().trim();

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Adapts automatically to pull correctly whether your DB array contains strings or objects
    const isStringArray = group.pendingRequests.length > 0 && typeof group.pendingRequests[0] === 'string';
    const pullCondition = isStringArray ? targetEmail : { email: targetEmail };

    if (action === 'approve') {
      await Group.findByIdAndUpdate(groupId, {
        $addToSet: { members: targetEmail },
        $pull: { pendingRequests: pullCondition }
      });
      return res.status(200).json({ message: 'Request approved successfully' });
    } 
    
    if (action === 'reject') {
      await Group.findByIdAndUpdate(groupId, {
        $pull: { pendingRequests: pullCondition }
      });
      return res.status(200).json({ message: 'Request declined successfully' });
    }

    return res.status(400).json({ error: 'Invalid action configuration type' });

  } catch (error) {
    console.error('Error processing group resolution request:', error);
    return res.status(500).json({ error: 'Internal server error' });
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

// Express Backend Route: GET /api/users/profile
// Express Backend: Unified dynamic profile lookup handler
app.get('/api/users/profile/:identifier', async (req, res) => {
  const { identifier } = req.params;
  const { viewerEmail } = req.query;

  if (!identifier) {
    return res.status(400).json({ error: "Missing identity look-up parameter" });
  }

  try {
    const cleanIdentifier = identifier.toLowerCase().trim();

    const user = await User.findOne({
      $or: [
        { email: cleanIdentifier },
        { username: cleanIdentifier }
      ]
    });

    if (!user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    const isOnline = onlineUsers.has(user.email.toLowerCase().trim());

    let isFollowing = false;
    let friendStatus = 'none';

    if (viewerEmail) {
      const viewer = await User.findOne({ email: viewerEmail.toLowerCase().trim() });
      if (viewer) {
        // isFollowing
        isFollowing = (user.followers || []).some(
          id => id.toString() === viewer._id.toString()
        );

        // friendStatus
        const isFriend = (user.friends || []).some(
          id => id.toString() === viewer._id.toString()
        );
        const sentByViewer = (user.friendRequests || []).some(
          id => id.toString() === viewer._id.toString()
        );
        const sentByThem = (viewer.friendRequests || []).some(
          id => id.toString() === user._id.toString()
        );

        if (isFriend)          friendStatus = 'friends';
        else if (sentByViewer) friendStatus = 'pending_sent';
        else if (sentByThem)   friendStatus = 'pending_received';
      }
    }

    return res.status(200).json({
      id:               user._id,
      username:         user.username,
      email:            user.email,
      image:            user.pfp || user.image,
      bio:              user.bio || "",
      rank:             user.rank || "Verified Client",
      unreadDms:        user.unreadDms || {},
      lastReadMessages: Object.fromEntries(user.lastReadMessages || new Map()),
      isOnline,
      isFollowing,
      friendStatus,
      followersCount:   user.followers?.length || 0,
      following:        user.following || [],
    });

  } catch (error) {
    console.error("Profile fetch error:", error);
    return res.status(500).json({ error: "Internal Server Error", message: error.message });
  }
});


// ── Send a friend request ──────────────────────────────────
app.post('/api/users/friend-request/send', async (req, res) => {
  const { senderEmail, targetUsername } = req.body;
  if (!senderEmail || !targetUsername) return res.status(400).json({ error: 'Missing fields' });

  try {
    const sender = await User.findOne({ email: senderEmail.toLowerCase().trim() });
    const target = await User.findOne({ username: new RegExp(`^${targetUsername}$`, 'i') });
    if (!sender || !target) return res.status(404).json({ error: 'User not found' });
    if (sender._id.equals(target._id)) return res.status(400).json({ error: 'Cannot add yourself' });

    // Already friends
    if (sender.friends.some(id => id.equals(target._id))) {
      return res.status(400).json({ error: 'Already friends' });
    }
    // Request already sent
    if (sender.sentRequests.some(id => id.equals(target._id))) {
      return res.status(400).json({ error: 'Request already sent' });
    }
    // They already sent me one — auto-accept
    if (sender.friendRequests.some(id => id.equals(target._id))) {
      await User.updateOne({ _id: sender._id }, {
        $pull: { friendRequests: target._id },
        $addToSet: { friends: target._id }
      });
      await User.updateOne({ _id: target._id }, {
        $pull: { sentRequests: sender._id },
        $addToSet: { friends: sender._id }
      });
      return res.status(200).json({ status: 'auto_accepted' });
    }

    await User.updateOne({ _id: sender._id }, { $addToSet: { sentRequests: target._id } });
    await User.updateOne({ _id: target._id }, { $addToSet: { friendRequests: sender._id } });

    return res.status(200).json({ status: 'sent' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Accept or decline a friend request ────────────────────
app.post('/api/users/friend-request/respond', async (req, res) => {
  const { userEmail, requesterEmail, action } = req.body;
  if (!userEmail || !requesterEmail || !action) return res.status(400).json({ error: 'Missing fields' });

  try {
    const user      = await User.findOne({ email: userEmail.toLowerCase().trim() });
    const requester = await User.findOne({ email: requesterEmail.toLowerCase().trim() });
    if (!user || !requester) return res.status(404).json({ error: 'User not found' });

    // Remove from pending regardless of action
    await User.updateOne({ _id: user._id },      { $pull: { friendRequests: requester._id } });
    await User.updateOne({ _id: requester._id },  { $pull: { sentRequests: user._id } });

    if (action === 'accept') {
      await User.updateOne({ _id: user._id },      { $addToSet: { friends: requester._id } });
      await User.updateOne({ _id: requester._id },  { $addToSet: { friends: user._id } });
    }

    return res.status(200).json({ status: action === 'accept' ? 'accepted' : 'declined' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Get incoming pending friend requests ───────────────────
app.get('/api/users/friend-requests/:email', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.params.email.toLowerCase().trim() })
      .populate('friendRequests', 'username email pfp');
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json(user.friendRequests || []);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Get friends list ───────────────────────────────────────
app.get('/api/users/friends/:email', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.params.email.toLowerCase().trim() })
      .populate('friends', 'username email pfp');
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json(user.friends || []);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});



    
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
      .populate("sender", "username email pfp ")
      .sort({ createdAt: 1 });

    return res.status(200).json(messages || []);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Express Backend: POST /api/users/update-profile
app.post('/api/users/update-profile', async (req, res) => {
  const { email, bio, customPics } = req.body;

  if (!email) {
    return res.status(400).json({ error: "User email is required" });
  }

  try {
    const updatedUser = await User.findOneAndUpdate(
      { email: email.toLowerCase().trim() },
      { 
        $set: { 
          ...(bio !== undefined && { bio }), 
          ...(customPics !== undefined && { customPics }) 
        } 
      },
      { new: true }
    );

    if (!updatedUser) return res.status(404).json({ error: "User not found" });

    return res.status(200).json({ 
      message: "Profile updated successfully!", 
      bio: updatedUser.bio,
      customPics: updatedUser.customPics
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Express Backend: POST /api/users/follow
app.post('/api/users/follow', async (req, res) => {
  const { myEmail, targetUserId } = req.body;

  if (!myEmail || !targetUserId) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    // Find my user account
    const me = await User.findOne({ email: myEmail.toLowerCase().trim() });
    if (!me) return res.status(404).json({ error: "Your user context was not found" });

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) return res.status(404).json({ error: "Target user not found" });

    // Prevent following yourself
    if (me._id.toString() === targetUserId) {
      return res.status(400).json({ error: "You cannot follow yourself" });
    }

    const isAlreadyFollowing = me.following.includes(targetUserId);

    if (isAlreadyFollowing) {
      // ❌ UNFOLLOW ACTION
      await User.findByIdAndUpdate(me._id, { $pull: { following: targetUserId } });
      await User.findByIdAndUpdate(targetUserId, { $pull: { followers: me._id } });
      return res.status(200).json({ followed: false, message: "Unfollowed successfully" });
    } else {
      //  FOLLOW ACTION
      await User.findByIdAndUpdate(me._id, { $addToSet: { following: targetUserId } });
      await User.findByIdAndUpdate(targetUserId, { $addToSet: { followers: me._id } });
      return res.status(200).json({ followed: true, message: "Followed successfully" });
    }
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Express Backend Route: /api/users/update-unread
app.post('/api/users/update-unread', async (req, res) => {
  const { userEmail, senderEmail, count } = req.body;
console.log('hey');
  // Basic validation check
  if (!userEmail || !senderEmail === undefined || count === undefined) {
    return res.status(400).json({ error: "Missing required fields (userId, senderId, or count)" });
  }

  try {
    // Directly update the key-value map within the user's document using $set

    const sanitizedSenderKey = senderEmail.toLowerCase().trim().replace(/\./g, '_');
    const email = userEmail.toLowerCase().trim();

    const updatedUser = await User.findOneAndUpdate(
      { email: email },
      { 
        // 2. Use the clean key here
        $set: { [`unreadDms.${sanitizedSenderKey}`]: count } 
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ error: "User account not found" });
    }

    return res.status(200).json({ 
      message: "Unread count synchronized successfully", 
      unreadDms: updatedUser.unreadDms 
    });
  } catch (error) {
    console.error("Error updating unread count in MongoDB:", error);
    return res.status(500).json({ error: error.message });
  }
});


app.post('/api/users/update-username', async (req, res) => {
  // 1. Destructure the custom 'pfp' field coming from your frontend body
  const { email, username, pfp , bio } = req.body;
  
  if (!email || !username) {
    return res.status(400).json({ error: "Identity fields missing parameters." });
  }
  
  try {
    
    const updatedUser = await User.findOneAndUpdate(
      { email: email.toLowerCase().trim() },
      { 
        username: username.trim(),
        pfp: pfp ,// ◄ Saves the avatar URL string directly to your schema field
        bio: bio || "Hey there! I am using Gapshap."
      },
      { new: true, upsert: true } 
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

    // Change this line in your app.get('/api/history') endpoint:
const messages = await Message.find({
  $or: [
    { sender: me._id, recipient: them._id },
    { sender: them._id, recipient: me._id }
  ]
})
// ⚡ Added 'pfp' to the selected fields here
.populate("sender", "username email pfp") 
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
   const { 
    senderEmail, 
    content, 
    type, 
    targetEmail, 
    groupId, 
    pfp,
    messageType, // ✨ Extracted from payload
    fileDetails  // ✨ Extracted from payload
  } = data;
    if (!senderEmail || !content || !type) return;

    try {
      const senderUser = await User.findOne({ email: senderEmail.toLowerCase().trim() });
      if (!senderUser) return;

      let messagePacket = {
        senderEmail: senderUser.email,
        senderName: senderUser.username,
        content: content.trim(),
        type: type,
        fileDetails,
        messageType,
        pfp,
        createdAt: new Date()
      };




      if (type === 'dm' && targetEmail) {
       const recipientUser = await User.findOne({ email: targetEmail.toLowerCase().trim() });
if (!recipientUser) return;

const cleanTargetEmail = recipientUser.email.toLowerCase().trim();
const cleanSenderEmail = senderUser.email.toLowerCase().trim();

// 1. Sanitize the sender's email to make it a safe MongoDB key (replaces '.' with '_')
const safeSenderKey = cleanSenderEmail.replace(/\./g, '_');

const isTargetOnline = onlineUsers.has(cleanTargetEmail);

// 2. If they are offline, increment their unread count in MongoDB immediately
if (!isTargetOnline) {
  await User.findOneAndUpdate(
    { email: cleanTargetEmail },
    // 3. Dynamically increment using the safe underscore-formatted key
    { $inc: { [`unreadDms.${safeSenderKey}`]: 1 } }, 
    { new: true }
  );
}
        const newMessage = await Message.create({
          sender: senderUser._id,
          recipient: recipientUser._id,
          content: content.trim(),
          fileDetails,
          messageType,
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
          content: content.trim(),
           fileDetails,
          messageType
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