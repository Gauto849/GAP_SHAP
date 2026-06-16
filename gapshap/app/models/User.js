const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    toLowerCase: true,
    trim: true,
    index: true // Speeds up real-time socket lookups
  },
  username: {
    type: String,
    required: true,
    trim: true,
    minlength: [2, 'Username must be at least 2 characters long']
  }
}, { 
  timestamps: true // Automatically injects createdAt and updatedAt
});

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);