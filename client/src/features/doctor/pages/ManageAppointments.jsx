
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
import {
  FiFileText,
  FiVideo,
  FiX,
  FiDownload,
  FiEye,
} from 'react-icons/fi';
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

  // Medical reports state
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  const fetch = () => {
    setLoading(true);

    const q = new URLSearchParams({ page, limit: 10 });
    if (status) q.set('status', status);

    axiosInstance.get(`/doctors/me/appointments?${q}`)
      .then(({ data }) => {
        setAppointments(data.data);
        setPagination(data.pagination);
      })
      .catch(() => toast.error('Could not load appointments'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch();
  }, [status, page]);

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
    try {
      await axiosInstance.patch(`/doctors/me/appointments/${id}/complete`);
      toast.success('Appointment marked as completed');
      fetch();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not complete appointment');
    }
  };

  const startVideoCall = (appt) => {
    if (callState) return toast.error('A call is already in progress');

    socket.emit('video:call-request', {
      appointmentId: appt._id,
    });

    initiateCall(
      appt._id,
      {
        name: appt.patientId?.name,
        avatar: appt.patientId?.avatar?.url,
      },
      appt.patientId?._id
    );
  };

  // Fetch reports belonging to the selected patient
  const openMedicalReports = async (patient) => {
    if (!patient?._id) {
      toast.error('Patient information is unavailable');
      return;
    }

    setSelectedPatient(patient);
    setReports([]);
    setReportsLoading(true);

    try {
      const { data } = await axiosInstance.get(
        `/doctors/me/patients/${patient._id}/reports`
      );

      setReports(data.data || []);
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Could not load medical reports'
      );
      setSelectedPatient(null);
    } finally {
      setReportsLoading(false);
    }
  };

  const closeMedicalReports = () => {
    setSelectedPatient(null);
    setReports([]);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Appointments
      </h1>

      <div className="flex gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
              status === s
                ? 'bg-primary text-white border-primary'
                : 'bg-white text-gray-600 border-gray-300 hover:border-primary hover:text-primary'
            }`}
          >
            {s || 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} lines={2} />
          ))}
        </div>
      ) : appointments.length === 0 ? (
        <EmptyState title="No appointments" />
      ) : (
        <div className="space-y-3">
          {appointments.map((appt) => (
            <div
              key={appt._id}
              className="bg-white rounded-xl border border-border p-5"
            >
              <div className="flex items-start gap-4">
                <Avatar
                  src={appt.patientId?.avatar?.url}
                  name={appt.patientId?.name}
                />

                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-gray-900">
                      {appt.patientId?.name}
                    </p>
                    <Badge status={appt.status} />
                  </div>

                  <p className="text-sm text-neutral">
                    {appt.slotId
                      ? formatDate(appt.slotId.date)
                      : '—'}{' '}
                    at {appt.slotId?.startTime} · {appt.type}
                  </p>

                  {appt.notes && (
                    <p className="text-xs text-neutral mt-1 italic">
                      &quot;{appt.notes}&quot;
                    </p>
                  )}
                </div>
              </div>

              {appt.status === 'pending' &&
                appt.payment?.status === 'paid' && (
                  <p className="text-xs text-neutral mt-2">
                    Legacy pending appointment. New verified payments
                    are confirmed automatically.
                  </p>
                )}

              {appt.status === 'rejected' &&
                appt.payment?.refundStatus === 'refund_required' && (
                  <p className="text-xs text-danger mt-2">
                    Captured payment requires refund processing.
                  </p>
                )}

              {appt.doctorEmailStatus === 'failed' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => retryEmail(appt._id)}
                >
                  Retry notification email
                </Button>
              )}

              {appt.patientDecisionEmailStatus === 'failed' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => retryEmail(appt._id)}
                >
                  Retry patient email
                </Button>
              )}

              {/* Medical reports */}
              {['confirmed', 'completed'].includes(appt.status) && (
                <div className="mt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => openMedicalReports(appt.patientId)}
                  >
                    <FiFileText size={14} />
                    View Medical Reports
                  </Button>
                </div>
              )}

              {appt.status === 'confirmed' && (
                <div className="mt-3 pt-3 border-t border-border flex gap-2 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => complete(appt._id)}
                  >
                    Mark Complete
                  </Button>

                  {appt.type === 'video' && (
                    <Button
                      size="sm"
                      className="gap-1.5 bg-green-600 hover:bg-green-700 text-white border-0"
                      onClick={() => startVideoCall(appt)}
                    >
                      <FiVideo size={13} />
                      Start Video Call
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
                    onClick={() =>
                      navigate(`/doctor/appointments/${appt._id}`)
                    }
                  >
                    <FiFileText size={13} />
                    Write Prescription
                  </Button>
                </div>
              )}
            </div>
          ))}

          <Pagination
            page={page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Medical Reports Modal */}
      {selectedPatient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeMedicalReports}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Medical Reports
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Reports uploaded by {selectedPatient.name}
                </p>
              </div>

              <button
                onClick={closeMedicalReports}
                className="p-2 rounded-full hover:bg-gray-100"
                aria-label="Close medical reports"
              >
                <FiX size={20} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto max-h-[65vh]">
              {reportsLoading ? (
                <div className="space-y-3">
                  <SkeletonCard lines={2} />
                  <SkeletonCard lines={2} />
                </div>
              ) : reports.length === 0 ? (
                <div className="text-center py-10">
                  <FiFileText
                    size={36}
                    className="mx-auto text-gray-400 mb-3"
                  />
                  <h3 className="font-semibold text-gray-800">
                    No medical reports found
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    This patient has not uploaded any active reports.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reports.map((report) => {
                    const reportUrl =
                      report.fileUrl?.url ||
                      report.fileUrl?.secure_url;

                    return (
                      <div
                        key={report._id}
                        className="border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                            <FiFileText size={22} />
                          </div>

                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">
                              {report.title}
                            </p>
                            <p className="text-xs text-gray-500 capitalize">
                              {report.reportType || 'Other'}
                            </p>
                            <p className="text-xs text-gray-400 mt-1">
                              Uploaded:{' '}
                              {formatDate(
                                report.uploadedAt || report.createdAt
                              )}
                            </p>
                          </div>
                        </div>

                        {reportUrl ? (
                          <div className="flex gap-2 shrink-0">
                            <a
                              href={reportUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                              title="View report"
                            >
                              <FiEye size={18} />
                            </a>

                            <a
                              href={reportUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className="p-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200"
                              title="Download report"
                            >
                              <FiDownload size={18} />
                            </a>
                          </div>
                        ) : (
                          <span className="text-xs text-red-500">
                            File unavailable
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 border-t flex justify-end">
              <Button
                variant="outline"
                onClick={closeMedicalReports}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
