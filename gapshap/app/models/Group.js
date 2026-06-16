const mongoose = require('mongoose');

const GroupSchema = new mongoose.Schema({
  chatName: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  createdBy: {
    type: String, 
    required: true,
    toLowerCase: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['public', 'private'],
    default: 'public'
  },
  // Explicit string arrays for clean, reliable email comparison maps
  pendingRequests: [{
    type: String,
    toLowerCase: true,
    trim: true
  }],
  members: [{
    type: String,
    toLowerCase: true,
    trim: true
  }]
}, { 
  timestamps: true 
});

module.exports = mongoose.models.Group || mongoose.model('Group', GroupSchema);