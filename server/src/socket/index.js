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
   
// Verify that the authenticated user belongs to a confirmed video appointment.
const getVideoAppointment = async (appointmentId) => {
  if (!appointmentId || !socket.userId) return null;

  return Appointment.findOne({
    _id: appointmentId,
    type: 'video',
    status: 'confirmed',
  })
    .select('doctorId patientId')
    .populate('doctorId', 'name avatar');
};

// Get the other participant. Never trust a client-provided recipient ID.
const getOtherParticipant = async (appointmentId) => {
  try {
    const appointment = await getVideoAppointment(appointmentId);
    if (!appointment) return null;

    const senderId = String(socket.userId);
    const doctorId = String(appointment.doctorId._id);
    const patientId = String(appointment.patientId);

    if (senderId === doctorId) {
      return { appointment, recipientId: patientId, role: 'doctor' };
    }

    if (senderId === patientId) {
      return { appointment, recipientId: doctorId, role: 'patient' };
    }

    return null;
  } catch (error) {
    return null;
  }
};

// Only the appointment's doctor can initiate the call.
socket.on('video:call-request', async ({ appointmentId } = {}) => {
  try {
    const appointment = await getVideoAppointment(appointmentId);
    if (!appointment) return;

    if (String(appointment.doctorId._id) !== String(socket.userId)) return;

    io.to(`user:${appointment.patientId}`).emit('video:incoming-call', {
      appointmentId,
      caller: {
        name: appointment.doctorId.name,
        avatar: appointment.doctorId.avatar?.url ?? '',
      },
    });
  } catch (error) {
    console.error('Video call request error:', error.message);
  }
});

// Relay signaling only between the two authorized appointment participants.
const relayVideoEvent = (eventName, extraFields = []) => {
  socket.on(eventName, async (data = {}) => {
    const { appointmentId } = data;
    const participant = await getOtherParticipant(appointmentId);

    if (!participant) return;

    const payload = { appointmentId };

    for (const field of extraFields) {
      if (data[field] !== undefined) {
        payload[field] = data[field];
      }
    }

    io.to(`user:${participant.recipientId}`).emit(eventName, payload);
  });
};

relayVideoEvent('video:call-accepted');
relayVideoEvent('video:call-declined');
relayVideoEvent('video:call-ended');
relayVideoEvent('video:offer', ['offer']);
relayVideoEvent('video:answer', ['answer']);
relayVideoEvent('video:ice-candidate', ['candidate']);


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
