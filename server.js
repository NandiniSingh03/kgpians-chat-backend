const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*", // Allows production queries from Vercel deployments
    methods: ["GET", "POST"]
  }
});

// Primary server database simulation registers
const roomHistoryRegistry = {
  "1st Years": [],
  "2nd Years": [],
  "3rd Years": [],
  "4th Years": []
};

io.on("connection", (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Handle joining room channels cleanly
  socket.on("joingrp", (roomName) => {
    // Leave any previous rooms to maintain air-tight message isolation
    Array.from(socket.rooms).forEach((room) => {
      if (room !== socket.id) socket.leave(room);
    });

    socket.join(roomName);
    
    // Initialize history container array if it doesn't exist yet
    if (!roomHistoryRegistry[roomName]) {
      roomHistoryRegistry[roomName] = [];
    }

    // Flush out historical data exclusively to the socket worker who just requested it
    socket.emit("history", roomHistoryRegistry[roomName]);
  });

  // FIXES MESSAGE CROSSOVER: Broadcasts messages to ALL sockets joined inside that specific room container
  socket.on("sendmsg", (envelope) => {
    if (!roomHistoryRegistry[envelope.grp]) {
      roomHistoryRegistry[envelope.grp] = [];
    }
    
    // Append to server message logs cache pool
    roomHistoryRegistry[envelope.grp].push(envelope);

    // Send packet globally to everyone in the channel
    io.to(envelope.grp).emit("receivemsg", envelope);
  });

  // FIXES GLOBAL CHANNEL CREATION SYNC: Broadcasts fresh channels to all online users
  socket.on("create_room", (freshRoom) => {
    if (!roomHistoryRegistry[freshRoom]) {
      roomHistoryRegistry[freshRoom] = [];
      // Broadcast creation alert to everyone connected globally
      socket.broadcast.emit("grpcreated", freshRoom);
    }
  });

  // Handle global channel erasure events
  socket.on("delete_room", (purgedSpace) => {
    if (roomHistoryRegistry[purgedSpace]) {
      delete roomHistoryRegistry[purgedSpace];
      socket.broadcast.emit("grpdeleted", purgedSpace);
    }
  });

  socket.on("disconnect", () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 10000;
server.listen(PORT, () => {
  console.log(`Real-time communication backend listening on gateway port ${PORT}`);
});