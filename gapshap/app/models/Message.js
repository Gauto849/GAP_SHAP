const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Used strictly for Direct Messaging channels (DMs)
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  // Used strictly for Group Chat channels
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group',
    required: false,
    index: true // Speeds up historical retro-catchup queries
  },
  content: {
    type: String,
    required: true,
    trim: true
  } ,

  messageType: { 
    type: String, 
    enum: ['text', 'image', 'video', 'file'], 
    default: 'text' 
  }  ,

  fileDetails: {
    name: { type: String },
    caption : {type : String},
    size: { type: Number } // stored in bytes
  },

}, { 
  timestamps: true 
});

module.exports = mongoose.models.Message || mongoose.model('Message', MessageSchema);