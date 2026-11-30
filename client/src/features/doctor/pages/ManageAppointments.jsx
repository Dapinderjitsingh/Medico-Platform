import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../../lib/axios.js';
import toast from 'react-hot-toast';
import Badge from '../../../components/ui/Badge.jsx';
import Button from '../../../components/ui/Button.jsx';
import Avatar from '../../../components/ui/Avatar.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import SkeletonCard from '../../../components/ui/SkeletonCard.jsx';
import Pagination from '../../../components/ui/Pagination.jsx';
import { formatDate } from '../../../utils/formatDate.js';
import { FiFileText, FiVideo } from 'react-icons/fi';
import { useVideoCall } from '../../video/VideoCallContext.jsx';
import socket from '../../../lib/socket.js';

const STATUSES = ['', 'pending', 'confirmed', 'completed', 'rejected', 'cancelled'];

export default function ManageAppointments() {
  const navigate = useNavigate();
  const { initiateCall, callState } = useVideoCall();
  const [appointments, setAppointments] = useState([]);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const fetch = () => {
    setLoading(true);
    const q = new URLSearchParams({ page, limit: 10 });
    if (status) q.set('status', status);
    axiosInstance.get(`/doctors/me/appointments?${q}`)
      .then(({ data }) => { setAppointments(data.data); setPagination(data.pagination); })
      .finally(() => setLoading(false));
  };

  useEffect(fetch, [status, page]);

  const retryEmail = async (id) => {
    try {
      await axiosInstance.post(`/doctors/me/appointments/${id}/retry-email`);
      toast.success('Email retry completed');
      fetch();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not retry email');
    }
  };

  const complete = async (id) => {
    await axiosInstance.patch(`/doctors/me/appointments/${id}/complete`);
    toast.success('Appointment marked as completed');
    fetch();
  };

  const startVideoCall = (appt) => {
    if (callState) return toast.error('A call is already in progress');
    // Notify patient via socket
    socket.emit('video:call-request', { appointmentId: appt._id });
    // Open video modal as caller
    initiateCall(appt._id, { name: appt.patientId?.name, avatar: appt.patientId?.avatar?.url }, appt.patientId?._id);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Appointments</h1>

      <div className="flex gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => { setStatus(s); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
              status === s ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary'
            }`}
          >
            {s || 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} lines={2} />)}</div>
      ) : appointments.length === 0 ? (
        <EmptyState title="No appointments" />
      ) : (
        <div className="space-y-3">
          {appointments.map((appt) => (
            <div key={appt._id} className="bg-white rounded-xl border border-border p-5">
              <div className="flex items-start gap-4">
                <Avatar src={appt.patientId?.avatar?.url} name={appt.patientId?.name} />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-gray-900">{appt.patientId?.name}</p>
                    <Badge status={appt.status} />
                  </div>
                  <p className="text-sm text-neutral">
                    {appt.slotId ? formatDate(appt.slotId.date) : '—'} at {appt.slotId?.startTime} · {appt.type}
                  </p>
                  {appt.notes && <p className="text-xs text-neutral mt-1 italic">&quot;{appt.notes}&quot;</p>}
                </div>
              </div>
              {appt.status === 'pending' && appt.payment?.status === 'paid' && (
                <p className="text-xs text-neutral mt-2">Legacy pending appointment. New verified payments are confirmed automatically.</p>
              )}
              {appt.status === 'rejected' && appt.payment?.refundStatus === 'refund_required' && (
                <p className="text-xs text-danger mt-2">Captured payment requires refund processing.</p>
              )}
              {appt.doctorEmailStatus === 'failed' && (
                <Button variant="outline" size="sm" className="mt-2" onClick={() => retryEmail(appt._id)}>Retry notification email</Button>
              )}
              {appt.patientDecisionEmailStatus === 'failed' && (
                <Button variant="outline" size="sm" className="mt-2" onClick={() => retryEmail(appt._id)}>Retry patient email</Button>
              )}
              {appt.status === 'confirmed' && (
                <div className="mt-3 pt-3 border-t border-border flex gap-2 flex-wrap">
                  <Button variant="outline" size="sm" onClick={() => complete(appt._id)}>Mark Complete</Button>
                  {appt.type === 'video' && (
                    <Button size="sm" className="gap-1.5 bg-green-600 hover:bg-green-700 text-white border-0"
                      onClick={() => startVideoCall(appt)}>
                      <FiVideo size={13} /> Start Video Call
                    </Button>
                  )}
                </div>
              )}
              {appt.status === 'completed' && (
                <div className="mt-3 pt-3 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => navigate(`/doctor/appointments/${appt._id}`)}
                  >
                    <FiFileText size={13} /> Write Prescription
                  </Button>
                </div>
              )}
            </div>
          ))}
          <Pagination page={page} totalPages={pagination.totalPages} onPageChange={setPage} />
        </div>
      )}

    </div>
  );
}
