const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  pfp: { type: String, default: "" },
  unreadDms: { type: Map, of: Number, default: {} },

  // ✅ 1. Profile bio
  bio: { type: String, default: "Hey there! I am using Gapshap.", maxLength: 160 },

  // ✅ 2. Custom Gallery Pictures (Array of image URLs)
  customPics: [{ type: String }],

  // ✅ 3. Follow System (Storing arrays of User ObjectIds)
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  // In app/models/User.js, add inside the schema:
friends: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
friendRequests: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // incoming
sentRequests:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // outgoing

// After lastReadMessages in User.js
lastReadMessages: { type: Map, of: String, default: {} },
}, { timestamps: true });


module.exports = mongoose.models.User || mongoose.model('User', UserSchema);