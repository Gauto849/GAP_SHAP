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
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });


module.exports = mongoose.models.User || mongoose.model('User', UserSchema);