const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:3000"
  }
});

// Memory map: tracks active users. Key = userId, Value = socketId
const onlineUsers = new Map();

io.on("connection", (socket) => {
  
  // When user logs in, they register their ID with this connection pipeline
  socket.on("setup_presence", (userId) => {
    onlineUsers.set(userId, socket.id);
    
    // Broadcast globally to everyone that the online directory has changed
    io.emit("online_users_list", Array.from(onlineUsers.keys()));
    console.log(`User connected: ${userId}`);
  });

  // Direct Messaging targeting mechanism
  socket.on("send_dm", (data) => {
    const targetSocketId = onlineUsers.get(data.targetUserId);
    if (targetSocketId) {
      // Pipe data exclusively to the recipient's active socket
      io.to(targetSocketId).emit("receive_dm", data);
    }
  });

  // Cleanup map when connection severs
  socket.on("disconnect", () => {
    for (let [userId, socketId] of onlineUsers.entries()) {
      if (socketId === socket.id) {
        onlineUsers.delete(userId);
        console.log(`User disconnected: ${userId}`);
        break;
      }
    }
    // Update everyone's live screen instantly
    io.emit("online_users_list", Array.from(onlineUsers.keys()));
  });
});

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => console.log(`Gapshap Engine active on port ${PORT}`));