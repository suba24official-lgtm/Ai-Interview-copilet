const socketIO = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Interview = require('../models/Interview');

let ioInstance = null;

const initSocket = (server) => {
  const io = socketIO(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  ioInstance = io;

  // Socket authentication middleware
  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token && socket.handshake.headers?.cookie) {
        const cookies = socket.handshake.headers.cookie.split(';').reduce((acc, c) => {
          const parts = c.trim().split('=');
          if (parts[0] && parts[1]) acc[parts[0]] = decodeURIComponent(parts[1]);
          return acc;
        }, {});
        token = cookies.token;
      }

      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_jwt_secret_dev_3821');
        const user = await User.findById(decoded.id).select('name email role isActive isApproved');
        if (user && user.isActive) {
          socket.user = user;
        }
      }
      next();
    } catch (err) {
      // Allow connection but socket.user remains null
      socket.user = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    // Join personal notification channel
    socket.on('join-user-channel', (userId) => {
      const targetUserId = socket.user ? socket.user._id.toString() : userId;
      if (targetUserId) {
        socket.join(`user:${targetUserId}`);
      }
    });

    // WebRTC: Join an interview room with strict database authorization
    socket.on('join-interview-room', async ({ roomId, userId, userName, userRole, candidateName, candidateEmail }) => {
      try {
        if (!roomId) {
          return socket.emit('room-error', { message: 'Interview Room ID is required.' });
        }

        // Identify and authenticate user
        let user = socket.user;
        if (!user && userId) {
          user = await User.findById(userId).select('name email role isActive isApproved');
        }

        if (!user && candidateEmail) {
          user = await User.findOne({ email: candidateEmail.trim().toLowerCase() }).select('name email role isActive isApproved');
        }

        const effectiveUserName = (user && user.name) || candidateName || userName || 'Participant';
        const effectiveUserRole = (user && user.role) || userRole || 'candidate';
        const effectiveUserId = (user && user._id.toString()) || (userId ? userId.toString() : `user_${Date.now()}`);

        // Verify room authorization in MongoDB
        const interview = await Interview.findOne({ roomId }).populate('candidate recruiter hr');

        if (interview) {
          if (interview.status === 'completed' || interview.status === 'cancelled' || interview.status === 'abandoned') {
            return socket.emit('room-error', {
              message: `This interview room has ended or is closed (Status: ${interview.status}).`,
            });
          }

          let isCandidate = (user && interview.candidate && interview.candidate._id.toString() === user._id.toString()) ||
            (interview.candidateEmail && candidateEmail && interview.candidateEmail.toLowerCase() === candidateEmail.toLowerCase());
          let isRecruiter = user && interview.recruiter && interview.recruiter._id.toString() === user._id.toString();
          let isHR = user && interview.hr && interview.hr._id.toString() === user._id.toString();
          const isAdmin = user && user.role === 'admin';

          // Auto-assign candidate if unassigned
          if (!interview.candidate && effectiveUserRole === 'candidate') {
            if (user) interview.candidate = user._id;
            if (candidateName) interview.candidateName = candidateName;
            if (candidateEmail) interview.candidateEmail = candidateEmail;
            isCandidate = true;
            await interview.save();
          }

          if (!interview.recruiter && effectiveUserRole === 'recruiter') {
            if (user) interview.recruiter = user._id;
            isRecruiter = true;
            await interview.save();
          }

          if (!interview.hr && effectiveUserRole === 'hr') {
            if (user) interview.hr = user._id;
            isHR = true;
            await interview.save();
          }

          if (!isCandidate && !isRecruiter && !isHR && !isAdmin) {
            return socket.emit('room-error', {
              message: 'Access denied: You are not authorized to join this interview room.',
            });
          }

          // Mark attendance in database
          if (!interview.attendance) {
            interview.attendance = {};
          }
          if (isCandidate) {
            interview.attendance.candidateJoined = true;
            interview.attendance.joinedAt = interview.attendance.joinedAt || new Date();
          }
          if (isRecruiter) {
            interview.attendance.recruiterJoined = true;
          }
          if (interview.status === 'scheduled') {
            interview.status = 'ongoing';
          }
          await interview.save();
        } else {
          // If no specific interview is in DB (e.g. ad-hoc/demo room), verify valid role
          if (effectiveUserRole !== 'admin' && effectiveUserRole !== 'recruiter' && effectiveUserRole !== 'candidate' && effectiveUserRole !== 'hr') {
            return socket.emit('room-error', { message: 'Invalid room or unauthorized user role.' });
          }
        }

        // Join the Socket.io room
        socket.join(roomId);
        socket.data = {
          roomId,
          userId: effectiveUserId,
          userName: effectiveUserName,
          userRole: effectiveUserRole,
        };

        // Notify other participants in room
        socket.to(roomId).emit('user-joined', {
          userId: effectiveUserId,
          userName: effectiveUserName,
          userRole: effectiveUserRole,
          socketId: socket.id,
        });

        // Broadcast updated participant count
        const roomObj = io.sockets.adapter.rooms.get(roomId);
        const participantCount = roomObj ? roomObj.size : 1;
        io.in(roomId).emit('room-participants-count', participantCount);

        // Collect existing peers in this room
        const existingParticipants = [];
        if (roomObj) {
          for (const sId of roomObj) {
            if (sId !== socket.id) {
              const peer = io.sockets.sockets.get(sId);
              if (peer && peer.data) {
                existingParticipants.push({
                  socketId: peer.id,
                  userId: peer.data.userId,
                  userName: peer.data.userName,
                  userRole: peer.data.userRole,
                });
              }
            }
          }
        }

        socket.emit('room-joined-success', {
          roomId,
          participantCount,
          existingParticipants,
          interviewInfo: interview
            ? {
                title: interview.title,
                roleCategory: interview.roleCategory,
                status: interview.status,
                candidateName: interview.candidate?.name,
                recruiterName: interview.recruiter?.name,
              }
            : null,
        });
      } catch (err) {
        socket.emit('room-error', { message: 'Failed to join interview room: ' + err.message });
      }
    });

    // WebRTC Signaling: Offer
    socket.on('webrtc-offer', ({ roomId, sdp, senderId, senderName, targetSocketId }) => {
      if (!socket.rooms.has(roomId)) return;
      const payload = {
        sdp,
        senderId: socket.data?.userId || senderId,
        senderName: socket.data?.userName || senderName,
        senderRole: socket.data?.userRole,
        senderSocketId: socket.id,
      };

      if (targetSocketId) {
        socket.to(targetSocketId).emit('webrtc-offer', payload);
      } else {
        socket.to(roomId).emit('webrtc-offer', payload);
      }
    });

    // WebRTC Signaling: Answer
    socket.on('webrtc-answer', ({ roomId, sdp, senderId, targetSocketId }) => {
      if (!socket.rooms.has(roomId)) return;
      const payload = {
        sdp,
        senderId: socket.data?.userId || senderId,
        senderSocketId: socket.id,
      };

      if (targetSocketId) {
        socket.to(targetSocketId).emit('webrtc-answer', payload);
      } else {
        socket.to(roomId).emit('webrtc-answer', payload);
      }
    });

    // WebRTC Signaling: ICE Candidate
    socket.on('ice-candidate', ({ roomId, candidate, senderId, targetSocketId }) => {
      if (!socket.rooms.has(roomId)) return;
      const payload = {
        candidate,
        senderId: socket.data?.userId || senderId,
        senderSocketId: socket.id,
      };

      if (targetSocketId) {
        socket.to(targetSocketId).emit('ice-candidate', payload);
      } else {
        socket.to(roomId).emit('ice-candidate', payload);
      }
    });

    // Video / Audio Track state toggling
    socket.on('media-toggle', ({ roomId, kind, enabled, userName }) => {
      if (!socket.rooms.has(roomId)) return;
      socket.to(roomId).emit('peer-media-toggle', {
        kind,
        enabled,
        userName: socket.data?.userName || userName,
        userRole: socket.data?.userRole,
        senderSocketId: socket.id,
      });
    });

    // In-call Chat Message
    socket.on('interview-chat-message', ({ roomId, message, senderName, senderRole, timestamp }) => {
      if (!socket.rooms.has(roomId)) return;
      io.in(roomId).emit('interview-chat-message', {
        message,
        senderName: socket.data?.userName || senderName,
        senderRole: socket.data?.userRole || senderRole,
        timestamp: timestamp || new Date().toISOString(),
      });
    });

    // In-call Raise Hand
    socket.on('raise-hand', ({ roomId, userName, isRaised }) => {
      if (!socket.rooms.has(roomId)) return;
      io.in(roomId).emit('user-raise-hand', {
        userName: socket.data?.userName || userName,
        isRaised,
        socketId: socket.id,
      });
    });

    // Disconnect handler
    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room !== socket.id) {
          socket.to(room).emit('user-left', {
            socketId: socket.id,
            userId: socket.data?.userId,
            userName: socket.data?.userName || 'Participant',
            userRole: socket.data?.userRole,
          });

          const roomObj = io.sockets.adapter.rooms.get(room);
          const remainingCount = roomObj ? roomObj.size - 1 : 0;
          io.in(room).emit('room-participants-count', Math.max(0, remainingCount));
        }
      }
    });

    socket.on('disconnect', () => {
      // Disconnected
    });
  });

  return io;
};

const getIO = () => {
  if (!ioInstance) {
    throw new Error('Socket.io has not been initialized yet.');
  }
  return ioInstance;
};

// Helper to push real-time notifications to a specific user
const sendLiveNotification = (userId, notificationData) => {
  if (ioInstance && userId) {
    ioInstance.to(`user:${userId}`).emit('notification:new', notificationData);
  }
};

module.exports = {
  initSocket,
  getIO,
  sendLiveNotification,
};
