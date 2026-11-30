import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import Appointment from '../modules/appointment/appointment.model.js';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  // Best-effort auth: verifies the access token the same way the HTTP `authenticate`
  // middleware does (see middlewares/authenticate.js) and attaches the verified
  // userId to the socket. Connections without a valid token are still allowed
  // through — anonymous visitors browsing doctor availability only need the public
  // slots:{doctorId}:{isoDate} rooms. Only the personal user:{userId} room (used
  // for WebRTC signaling) requires an authenticated socket.userId.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET);
        socket.userId = decoded._id;
      } catch {
        // Invalid/expired token — proceed unauthenticated rather than reject the
        // whole connection; join-user-room simply won't work for this socket.
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    // ── Slot availability ──────────────────────────────────────────────
    socket.on('join-slots', ({ doctorId, date }) => {
      if (doctorId && date) socket.join(`slots:${doctorId}:${date}`);
    });

    socket.on('leave-slots', ({ doctorId, date }) => {
      if (doctorId && date) socket.leave(`slots:${doctorId}:${date}`);
    });

    // ── Personal user room (for targeted DMs and call signals) ────────
    // Room is derived from the server-verified socket.userId, never from a
    // client-supplied userId — otherwise any socket could join another user's
    // room and intercept their WebRTC signaling (incoming calls, SDP offers/
    // answers, ICE candidates).
    socket.on('join-user-room', () => {
      if (socket.userId) socket.join(`user:${socket.userId}`);
    });

    // ── WebRTC Video Call Signaling ───────────────────────────────────

    // Doctor → server: initiate a call
    socket.on('video:call-request', async ({ appointmentId }) => {
      try {
        const appt = await Appointment.findById(appointmentId)
          .populate('doctorId', 'name avatar')
          .populate('patientId', '_id');
        if (!appt || appt.type !== 'video') return;

        io.to(`user:${appt.patientId._id}`).emit('video:incoming-call', {
          appointmentId,
          caller: {
            name: appt.doctorId.name,
            avatar: appt.doctorId.avatar?.url ?? '',
          },
        });
      } catch (_) {
        // silently ignore DB errors during signaling
      }
    });

    // Patient → server: accepted call — notify doctor
    socket.on('video:call-accepted', ({ appointmentId, to }) => {
      io.to(`user:${to}`).emit('video:call-accepted', { appointmentId });
    });

    // Either party → server: declined or ended call
    socket.on('video:call-declined', ({ appointmentId, to }) => {
      io.to(`user:${to}`).emit('video:call-declined', { appointmentId });
    });

    socket.on('video:call-ended', ({ appointmentId, to }) => {
      io.to(`user:${to}`).emit('video:call-ended', { appointmentId });
    });

    // WebRTC offer (caller → callee)
    socket.on('video:offer', ({ appointmentId, to, offer }) => {
      io.to(`user:${to}`).emit('video:offer', { appointmentId, offer });
    });

    // WebRTC answer (callee → caller)
    socket.on('video:answer', ({ appointmentId, to, answer }) => {
      io.to(`user:${to}`).emit('video:answer', { appointmentId, answer });
    });

    // ICE candidates (bidirectional)
    socket.on('video:ice-candidate', ({ appointmentId, to, candidate }) => {
      io.to(`user:${to}`).emit('video:ice-candidate', { appointmentId, candidate });
    });
  });

  return io;
};

export const emitSlotBooked = (doctorId, date, slotId) => {
  if (!io) return;
  io.to(`slots:${doctorId}:${date}`).emit('slot:booked', { slotId });
};

export const emitSlotHeld = (doctorId, date, slotId, holdExpiresAt) => {
  if (!io) return;
  io.to(`slots:${doctorId}:${date}`).emit('slot:held', { slotId, holdExpiresAt });
};

export const emitSlotReleased = (doctorId, date, slotId) => {
  if (!io) return;
  io.to(`slots:${doctorId}:${date}`).emit('slot:released', { slotId });
};

export const emitUserNotification = (userId, notification) => {
  if (!io) return;
  io.to(`user:${userId}`).emit('notification:new', notification);
};
