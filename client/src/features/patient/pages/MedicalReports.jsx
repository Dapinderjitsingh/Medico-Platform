
import { useState, useEffect, useRef, useCallback } from 'react';
import axiosInstance from '../../../lib/axios.js';
import toast from 'react-hot-toast';
import Button from '../../../components/ui/Button.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import SkeletonCard from '../../../components/ui/SkeletonCard.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import { formatDate } from '../../../utils/formatDate.js';
import {
  FiUpload,
  FiDownload,
  FiTrash2,
  FiFileText,
  FiEye,
  FiX,
  FiRefreshCw,
} from 'react-icons/fi';

const TYPES = ['blood-test', 'xray', 'mri', 'scan', 'other'];

const formatReportType = (type = 'other') =>
  type
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export default function MedicalReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [previewReport, setPreviewReport] = useState(null);

  const fileRef = useRef(null);

  const [form, setForm] = useState({
    title: '',
    reportType: 'other',
  });

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setLoadError('');

    try {
      const { data } = await axiosInstance.get(
        '/patients/me/medical-reports',
        { params: { page: 1, limit: 50 } }
      );

      const result = data.data;
      const reportsList = Array.isArray(result)
        ? [...result]
        : [...(result?.reports || [])];

      const totalPages =
        data.pagination?.totalPages ??
        result?.pagination?.totalPages ??
        1;

      if (totalPages > 1) {
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            axiosInstance.get('/patients/me/medical-reports', {
              params: { page: index + 2, limit: 50 },
            })
          )
        );

        remainingPages.forEach(({ data: pageData }) => {
          const pageReports = Array.isArray(pageData.data)
            ? pageData.data
            : pageData.data?.reports || [];

          reportsList.push(...pageReports);
        });
      }

      setReports(reportsList);
    } catch (err) {
      const message =
        err.response?.data?.message ||
        'Could not load your medical reports.';

      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const getFileUrl = (report) => {
    const fileUrl = report.fileUrl;

    if (typeof fileUrl === 'string') return fileUrl;

    return fileUrl?.url || '';
  };

  const isImage = (report) => {
    const url = getFileUrl(report).toLowerCase();

    return /\.(jpg|jpeg|png|webp)(\?|$)/i.test(url);
  };

  const isPdf = (report) => {
    const url = getFileUrl(report).toLowerCase();

    return /\.pdf(\?|$)/i.test(url);
  };

  const handleUpload = async (e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];

    if (!file) return;

    if (!form.title.trim()) {
      toast.error('Please enter a report title first.');
      input.value = '';
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];

    if (!allowedTypes.includes(file.type)) {
      toast.error('Only JPG, PNG, WEBP and PDF files are allowed.');
      input.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Report file must be 10 MB or smaller.');
      input.value = '';
      return;
    }

    const formData = new FormData();

    formData.append('report', file);
    formData.append('title', form.title.trim());
    formData.append('reportType', form.reportType);

    setUploading(true);

    try {
      await axiosInstance.post(
        '/patients/me/medical-reports',
        formData
      );

      toast.success('Report uploaded successfully.');

      setForm({
        title: '',
        reportType: 'other',
      });

      await fetchReports();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Report upload failed.'
      );
    } finally {
      setUploading(false);
      input.value = '';
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;

    setDeleting(true);

    try {
      await axiosInstance.delete(
        `/patients/me/medical-reports/${pendingDelete}`
      );

      toast.success('Report deleted successfully.');

      setReports((previous) =>
        previous.filter((report) => report._id !== pendingDelete)
      );

      setPendingDelete(null);
      setPreviewReport(null);
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Delete failed.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Medical Reports
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage and access your medical documents in one place.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchReports}
          disabled={loading}
          className="gap-2 self-start"
        >
          <FiRefreshCw
            size={14}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </Button>
      </div>

      {/* Upload */}
      <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
        <h2 className="font-semibold text-gray-900 mb-4">
          Upload New Report
        </h2>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            className="flex-1 rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            placeholder="Report title"
            aria-label="Report title"
            value={form.title}
            onChange={(e) =>
              setForm((previous) => ({
                ...previous,
                title: e.target.value,
              }))
            }
          />

          <select
            className="rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            value={form.reportType}
            aria-label="Report type"
            onChange={(e) =>
              setForm((previous) => ({
                ...previous,
                reportType: e.target.value,
              }))
            }
          >
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {formatReportType(type)}
              </option>
            ))}
          </select>

          <Button
            loading={uploading}
            onClick={() => fileRef.current?.click()}
            className="gap-2"
          >
            <FiUpload size={15} />
            Upload
          </Button>

          <input
            ref={fileRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            className="hidden"
            onChange={handleUpload}
            aria-label="Choose medical report file"
          />
        </div>

        <p className="text-xs text-gray-500 mt-2">
          Supported formats: JPG, PNG, WEBP and PDF. Maximum size: 10 MB.
        </p>
      </div>

      {/* Reports */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} lines={2} />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-600"
        >
          <p>{loadError}</p>
          <button
            type="button"
            onClick={fetchReports}
            className="mt-2 underline font-medium hover:text-red-800"
          >
            Try again
          </button>
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports yet"
          description="Upload your first medical report."
        />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const url = getFileUrl(report);

            return (
              <div
                key={report._id}
                className="bg-white rounded-xl border border-border p-5 flex flex-col sm:flex-row sm:items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-primary/30"
              >
                <div className="h-10 w-10 shrink-0 bg-primary/10 rounded-lg flex items-center justify-center text-primary">
                  <FiFileText size={18} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">
                    {report.title}
                  </p>

                  <p className="text-xs text-neutral mt-1">
                    {formatReportType(report.reportType)} ·{' '}
                    {formatDate(report.createdAt)}
                  </p>
                </div>

                <div className="flex gap-2 sm:ml-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!url}
                    onClick={() => setPreviewReport(report)}
                    aria-label={`Preview ${report.title}`}
                  >
                    <FiEye size={15} />
                  </Button>

                  <a
                    href={url || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Download ${report.title}`}
                    onClick={(e) => {
                      if (!url) e.preventDefault();
                    }}
                  >
                    <Button variant="outline" size="sm" disabled={!url}>
                      <FiDownload size={15} />
                    </Button>
                  </a>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDelete(report._id)}
                    className="text-danger hover:bg-danger/5"
                    aria-label={`Delete ${report.title}`}
                  >
                    <FiTrash2 size={15} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview modal */}
      {previewReport && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewReport(null);
            }
          }}
        >
          <div className="bg-white rounded-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b">
              <h2 className="font-semibold truncate">
                {previewReport.title}
              </h2>

              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                aria-label="Close preview"
              >
                <FiX size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[400px]">
              {isImage(previewReport) ? (
                <img
                  src={getFileUrl(previewReport)}
                  alt={previewReport.title}
                  className="max-w-full max-h-[70vh] object-contain"
                />
              ) : isPdf(previewReport) ? (
                <iframe
                  src={getFileUrl(previewReport)}
                  title={previewReport.title}
                  className="w-full h-[70vh]"
                />
              ) : (
                <div className="text-center text-gray-600">
                  <FiFileText size={40} className="mx-auto mb-3" />
                  <p>Preview is unavailable for this file.</p>
                  <a
                    href={getFileUrl(previewReport)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 underline mt-2 inline-block"
                  >
                    Open report
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete report?"
        description="This report will be removed from your medical reports."
        confirmLabel="Delete"
      />
    </div>
  );
}
