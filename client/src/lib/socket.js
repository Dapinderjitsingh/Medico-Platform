import { io } from 'socket.io-client';
import { store } from '../app/store.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_URL.replace('/api/v1', '');

const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 2000,
  // Function form so every (re)connect — including reconnects after a network
  // drop or an access-token refresh — sends the current token from the store,
  // not whatever was in memory when this module first loaded. The server
  // verifies this in its `io.use` auth middleware (see server/src/socket/index.js)
  // and binds the socket to that userId; anonymous connections are still allowed
  // through for the public slot-viewing rooms.
  auth: (cb) => cb({ token: store.getState().auth.accessToken }),
});

export default socket;
