const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors()); // Allows our frontend (port 3000) and backend (port 5000) to talk to each other safely

const server = http.createServer(app);

// Initialize Socket.io connection pipeline
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000", 
    methods: ["GET", "POST"]
  }
});

//(Temporary storage for room chat histories)
const channelArchiveStorage = {
  "1st Years": [],
  "2nd Years": [],
  "3rd Years": [],
  "4th Years": []
};

// --- CORE PIPELINE ROUTING ENGINE ---
io.on("connection", function (socketObject) {
  console.log(`🔌 New device connected to server socket ID: ${socketObject.id}`);

  // 1. Handles a user entering or switching to a group channel
  socketObject.on("joingrp", function (roomTitle) {
    Array.from(socketObject.rooms).forEach(function (activeRoomNode) {
      if (activeRoomNode !== socketObject.id) {
        socketObject.leave(activeRoomNode);
      }
    });
    
    socketObject.join(roomTitle); 
    console.log(`📂 Client [${socketObject.id}] switched to group: #${roomTitle}`);

    if (!channelArchiveStorage[roomTitle]) {
      channelArchiveStorage[roomTitle] = [];
    }

    socketObject.emit("history", channelArchiveStorage[roomTitle]);
  });

  //Handles receiving and distributing text message envelopes
  socketObject.on("sendmsg", function (envelopePayload) {
    const targetPath = envelopePayload.grp; // Extracts which group channel this text belongs to
    console.log(`✉️ Message received for group [#${targetPath}] from user: ${envelopePayload.sender}`);
    
    if (!channelArchiveStorage[targetPath]) {
      channelArchiveStorage[targetPath] = [];
    }
    channelArchiveStorage[targetPath].push(envelopePayload);

    // Broadcast the message instantly to everyone else who is currently sitting inside that exact room path
    socketObject.to(targetPath).emit("receivemsg", envelopePayload);
  });

  //Handles synchronizing newly created channels across everyone's screen sidebars
  socketObject.on("create_room", function (newRoomLabel) {
    console.log(`📣 Custom channel created globally: ${newRoomLabel}`);
    
    if (!channelArchiveStorage[newRoomLabel]) {
      channelArchiveStorage[newRoomLabel] = [];
    }
    
    socketObject.broadcast.emit("grpcreated", newRoomLabel);
  });

  //Handles removing channels globally
  socketObject.on("delete_room", function (targetRoomLabel) {
    console.log(`🗑️ Wiping memory logs and terminating room: ${targetRoomLabel}`);
    
    delete channelArchiveStorage[targetRoomLabel]; // Completely wipe out the chat array history for this room
    
   
    socketObject.broadcast.emit("grpdeleted", targetRoomLabel);
  });

  socketObject.on("disconnect", function () {
    console.log(`❌ Connection dropped for handle ID: ${socketObject.id}`);
  });
});


const PORT = process.env.PORT || 5000;
server.listen(PORT, function () {
  console.log(` Real-time communication backend listening on gateway port ${PORT}`);
});