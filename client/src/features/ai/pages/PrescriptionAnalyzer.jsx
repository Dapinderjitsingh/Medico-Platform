import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import axiosInstance from '../../../lib/axios.js';
import { streamFetch, readSSE } from '../../../lib/streamFetch.js';
import Button from '../../../components/ui/Button.jsx';
import Avatar from '../../../components/ui/Avatar.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import toast from 'react-hot-toast';
import { formatDate } from '../../../utils/formatDate.js';
import { drName } from '../../../utils/drName.js';
import { parsePrescriptionsResponse } from '../../patient/utils/patientDashboardData.js';
import {
  FiCpu, FiFileText, FiClipboard, FiAlertTriangle, FiCheckCircle,
  FiInfo, FiChevronDown, FiZap, FiHeart, FiAlertCircle, FiUploadCloud, FiX,
} from 'react-icons/fi';

const TABS = ['Prescription', 'Medical Report'];

const getReportCategory = (reportType) => {
  const type = reportType.trim().toLowerCase();
  if (type.includes('blood')) return 'blood-test';
  if (type.includes('x-ray') || type.includes('xray')) return 'xray';
  if (type.includes('mri')) return 'mri';
  if (type.includes('scan') || type.includes('ecg')) return 'scan';
  return 'other';
};

export default function PrescriptionAnalyzer() {
  const [searchParams] = useSearchParams();
  const autoId = searchParams.get('prescriptionId');

  const [tab, setTab] = useState('Prescription');
  const [prescriptions, setPrescriptions] = useState([]);
  const [extractedPrescriptions, setExtractedPrescriptions] = useState([]);
  const [reportGuidance, setReportGuidance] = useState([]);
  const [loadingRx, setLoadingRx] = useState(true);
  const [loadingExtracted, setLoadingExtracted] = useState(true);
  const [loadingReportGuidance, setLoadingReportGuidance] = useState(true);
  const [selectedId, setSelectedId] = useState(autoId ?? '');
  const reportInputRef = useRef(null);

  // report tab
  const [reportFile, setReportFile] = useState(null);
  const [reportType, setReportType] = useState('');

  // analysis state
  const [result, setResult] = useState(null);
  const [reportResult, setReportResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');

  const autoAnalyzed = useRef(false);

  useEffect(() => {
    axiosInstance.get('/patients/me/prescriptions')
      .then(({ data }) => {
        const { prescriptions: list } = parsePrescriptionsResponse(data);
        setPrescriptions(list);
        if (!selectedId && list.length > 0) setSelectedId(list[0]._id);
      })
      .catch((err) => {
        setPrescriptions([]);
        toast.error(err.response?.data?.message || 'Could not load prescriptions');
      })
      .finally(() => setLoadingRx(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    axiosInstance.get('/ai/extracted-prescriptions')
      .then(({ data }) => setExtractedPrescriptions(data.data))
      .catch((err) => toast.error(err.response?.data?.message || 'Could not load extracted prescriptions'))
      .finally(() => setLoadingExtracted(false));
  }, []);

  useEffect(() => {
    axiosInstance.get('/ai/report-analyses')
      .then(({ data }) => setReportGuidance(data.data))
      .catch((err) => toast.error(err.response?.data?.message || 'Could not load report guidance'))
      .finally(() => setLoadingReportGuidance(false));
  }, []);

  // When a prescription is selected, show cached analysis immediately
  useEffect(() => {
    if (!selectedId || !prescriptions.length) return;
    const rx = prescriptions.find((p) => p._id === selectedId);
    if (rx?.aiAnalysis) {
      setResult({ type: 'prescription', ...rx.aiAnalysis });
    } else {
      setResult(null);
    }
  }, [selectedId, prescriptions]);

  // Auto-trigger analysis if navigated here with prescriptionId param
  useEffect(() => {
    if (!autoId || loadingRx || autoAnalyzed.current) return;
    const rx = prescriptions.find((p) => p._id === autoId);
    if (!rx) return;
    autoAnalyzed.current = true;
    if (rx.aiAnalysis) {
      setResult({ type: 'prescription', ...rx.aiAnalysis });
    } else {
      handleAnalyzePrescription(autoId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoId, loadingRx, prescriptions]);

  const handleAnalyzePrescription = async (id = selectedId) => {
    if (!id) return toast.error('Please select a prescription');
    setLoading(true);
    setResult(null);
    setProgressMsg('Starting analysis...');

    try {
      const response = await streamFetch(`/ai/analyze-prescription/${id}/stream`, { method: 'POST' });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || 'Analysis failed');
      }

      for await (const event of readSSE(response)) {
        if (event.status === 'thinking') {
          setProgressMsg(event.message);
        } else if (event.status === 'done') {
          setResult({ type: 'prescription', ...event.analysis });
          // Update local prescription list with persisted analysis
          setPrescriptions((prev) =>
            prev.map((p) => p._id === id ? { ...p, aiAnalysis: event.analysis, aiSummary: event.analysis.summary } : p)
          );
          setProgressMsg('');
        } else if (event.status === 'error') {
          throw new Error(event.message);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Analysis failed. Please try again.');
      setProgressMsg('');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeReport = async () => {
    if (!reportFile) return toast.error('Please upload a medical report');
    setLoading(true);
    setReportResult(null);
    let reportSaved = false;
    try {
      const uploadForm = new FormData();
      uploadForm.append('report', reportFile);
      uploadForm.append('title', reportFile.name.slice(0, 200));
      uploadForm.append('reportType', getReportCategory(reportType));
      await axiosInstance.post('/patients/me/medical-reports', uploadForm);
      reportSaved = true;

      const formData = new FormData();
      formData.append('report', reportFile);
      if (reportType.trim()) formData.append('reportType', reportType.trim());
      const { data } = await axiosInstance.post('/ai/analyze-report', formData);
      setReportResult({ type: 'report', ...data.data });
      toast.success('Report saved to Medical Reports and analyzed');
      if (data.data.savedReportAnalysis) {
        setReportGuidance((previous) => [
          data.data.savedReportAnalysis,
          ...previous.filter((analysis) => analysis._id !== data.data.savedReportAnalysis._id),
        ]);
      }
      if (data.data.extractedPrescription) {
        setExtractedPrescriptions((previous) => [
          data.data.extractedPrescription,
          ...previous.filter((prescription) => prescription._id !== data.data.extractedPrescription._id),
        ]);
        toast.success('Prescription details saved. Please ask a doctor to verify them.');
      }
    } catch (err) {
      const message = err.response?.data?.message || 'Analysis failed.';
      toast.error(reportSaved ? `Report saved, but AI analysis failed: ${message}` : message);
    } finally {
      setLoading(false);
    }
  };

  const selectedRx = prescriptions.find((p) => p._id === selectedId);
  const activeResult = tab === 'Prescription' ? result : reportResult;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-secondary/10 flex items-center justify-center">
          <FiCpu size={20} className="text-secondary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Health Analyzer</h1>
          <p className="text-sm text-neutral">Clinical-grade prescription and report analysis</p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <FiInfo size={16} className="mt-0.5 flex-shrink-0" />
        <p>AI analysis is for <strong>patient education only</strong>. Always follow your doctor&apos;s instructions.</p>
      </div>

      {/* Tab switcher */}
      <div className="flex bg-white rounded-xl border border-border p-1 gap-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t ? 'bg-primary text-white shadow-sm' : 'text-neutral hover:text-gray-900'
            }`}>
            {t}
          </button>
        ))}
      </div>

      {/* Prescription tab */}
      {tab === 'Prescription' && (
        <div className="bg-white rounded-xl border border-border p-6 space-y-4">
          {loadingRx || loadingExtracted || loadingReportGuidance ? (
            <div className="flex justify-center py-6"><Spinner /></div>
          ) : prescriptions.length === 0 && extractedPrescriptions.length === 0 && reportGuidance.length === 0 ? (
            <p className="text-sm text-neutral py-4 text-center">
              {reportResult
                ? 'No prescription details were detected. Your report guidance will appear here when available.'
                : 'No prescriptions or saved report guidance yet. Prescriptions from completed appointments and AI report guidance appear here.'}
            </p>
          ) : (
            <>
              {reportGuidance.length > 0 && (
                <section className="space-y-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">AI guidance from your reports</h2>
                    <p className="text-xs text-amber-700 mt-1">
                      This is educational guidance, not a diagnosis or prescription. Ask a doctor to interpret your results and decide on treatment.
                    </p>
                  </div>
                  {reportGuidance.map((analysis) => (
                    <article key={analysis._id} className="bg-surface rounded-lg p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{analysis.reportType || 'Medical Report'}</p>
                          <p className="text-xs text-neutral">
                            {analysis.sourceFileName} · {formatDate(analysis.createdAt)}
                          </p>
                        </div>
                        <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium text-blue-800">
                          AI guidance · not a prescription
                        </span>
                      </div>
                      <p className="text-sm text-neutral leading-relaxed">{analysis.summary}</p>
                      {analysis.keyFindings?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-700 mb-1">Key findings</p>
                          <ul className="list-disc pl-5 space-y-1">
                            {analysis.keyFindings.map((finding, index) => (
                              <li key={`${analysis._id}-finding-${index}`} className="text-sm text-neutral">{finding}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {analysis.recommendations?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-700 mb-1">Suggested next steps</p>
                          <ul className="list-disc pl-5 space-y-1">
                            {analysis.recommendations.map((recommendation, index) => (
                              <li key={`${analysis._id}-recommendation-${index}`} className="text-sm text-neutral">{recommendation}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  ))}
                </section>
              )}

              {reportGuidance.length > 0 && (extractedPrescriptions.length > 0 || prescriptions.length > 0) && (
                <div className="border-t border-border pt-4" />
              )}

              {extractedPrescriptions.length > 0 && (
                <section className="space-y-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">Extracted from uploaded reports</h2>
                    <p className="text-xs text-amber-700 mt-1">
                      These AI-extracted details are unverified and are not an official prescription until a doctor reviews them.
                    </p>
                  </div>
                  {extractedPrescriptions.map((prescription) => (
                    <div key={prescription._id} className="bg-surface rounded-lg p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{prescription.reportType}</p>
                          <p className="text-xs text-neutral">
                            {prescription.sourceFileName} · {formatDate(prescription.createdAt)}
                          </p>
                        </div>
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                          Unverified
                        </span>
                      </div>
                      {prescription.diagnosis && (
                        <p className="text-sm text-neutral">
                          <span className="font-medium text-gray-700">Diagnosis:</span> {prescription.diagnosis}
                        </p>
                      )}
                      {prescription.medicines?.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-gray-900">Medicines</p>
                          {prescription.medicines.map((medicine, index) => (
                            <div key={`${prescription._id}-${index}`} className="rounded-lg bg-white px-3 py-2 text-sm text-neutral">
                              <span className="font-medium text-gray-900">{medicine.name}</span>
                              {[medicine.dosage, medicine.frequency, medicine.duration].filter(Boolean).join(' · ') &&
                                ` — ${[medicine.dosage, medicine.frequency, medicine.duration].filter(Boolean).join(' · ')}`}
                              {medicine.instructions && <p className="text-xs mt-1">{medicine.instructions}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {prescriptions.length > 0 && (
                <>
                  {(extractedPrescriptions.length > 0 || reportGuidance.length > 0) && <div className="border-t border-border pt-4" />}
                  <div className="relative">
                    <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}
                      className="w-full appearance-none rounded-lg border border-border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white pr-8">
                      {prescriptions.map((p) => (
                        <option key={p._id} value={p._id}>
                          {drName(p.doctorId?.name)} — {formatDate(p.createdAt)} — {p.diagnosis?.slice(0, 40)}
                        </option>
                      ))}
                    </select>
                    <FiChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral pointer-events-none" />
                  </div>

                  {selectedRx && (
                    <div className="bg-surface rounded-lg p-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <Avatar src={selectedRx.doctorId?.avatar?.url} name={selectedRx.doctorId?.name} size="sm" />
                        <span className="text-sm font-medium text-gray-900">{drName(selectedRx.doctorId?.name)}</span>
                        <span className="text-xs text-neutral">{formatDate(selectedRx.createdAt)}</span>
                        {selectedRx.aiAnalysis && (
                          <span className="ml-auto flex items-center gap-1 text-xs text-success font-medium">
                            <FiCheckCircle size={11} /> Analyzed
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-neutral"><span className="font-medium text-gray-700">Diagnosis:</span> {selectedRx.diagnosis}</p>
                    </div>
                  )}

                  <Button onClick={() => handleAnalyzePrescription()} loading={loading} className="w-full gap-2">
                    <FiCpu size={14} />
                    {loading ? progressMsg || 'Analyzing...' : selectedRx?.aiAnalysis ? 'Re-analyze' : 'Analyze with AI'}
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Medical Report tab */}
      {tab === 'Medical Report' && (
        <div className="bg-white rounded-xl border border-border p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1.5">Report type (optional)</label>
            <input type="text" value={reportType} onChange={(e) => setReportType(e.target.value)}
              placeholder="e.g. Blood Test, MRI Report, ECG..."
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
          </div>
          <div>
            <label htmlFor="medical-report-file" className="text-sm font-medium text-gray-700 block mb-1.5">
              Upload medical report <span className="text-red-500">*</span>
            </label>
            <input
              id="medical-report-file"
              ref={reportInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
                if (!allowedTypes.includes(file.type)) {
                  toast.error('Choose a PDF, JPG, PNG, or WebP report');
                  event.target.value = '';
                  return;
                }
                if (file.size > 10 * 1024 * 1024) {
                  toast.error('Report file must be 10 MB or smaller');
                  event.target.value = '';
                  return;
                }
                setReportFile(file);
              }}
            />
            <div className="rounded-xl border-2 border-dashed border-border p-6 text-center">
              {reportFile ? (
                <div className="flex items-center justify-center gap-3">
                  <FiFileText size={20} className="text-primary flex-shrink-0" />
                  <div className="min-w-0 text-left">
                    <p className="text-sm font-medium text-gray-900 truncate">{reportFile.name}</p>
                    <p className="text-xs text-neutral">{(reportFile.size / (1024 * 1024)).toFixed(2)} MB</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReportFile(null);
                      if (reportInputRef.current) reportInputRef.current.value = '';
                    }}
                    className="rounded-lg p-2 text-neutral hover:bg-gray-100"
                    aria-label="Remove uploaded report"
                  >
                    <FiX size={16} />
                  </button>
                </div>
              ) : (
                <>
                  <FiUploadCloud size={26} className="mx-auto text-primary mb-2" />
                  <p className="text-sm text-gray-700">Choose a report file to upload</p>
                  <p className="text-xs text-neutral mt-1">PDF, JPG, PNG, or WebP · Max 10 MB</p>
                </>
              )}
              <label
                htmlFor="medical-report-file"
                className="inline-flex cursor-pointer items-center justify-center mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-surface"
              >
                {reportFile ? 'Choose a different file' : 'Choose file'}
              </label>
            </div>
          </div>
          <Button onClick={handleAnalyzeReport} loading={loading} className="w-full gap-2">
            <FiCpu size={14} /> {loading ? 'Analyzing...' : 'Analyze Report'}
          </Button>
        </div>
      )}

      {/* Progress / loading */}
      {loading && (
        <div className="bg-white rounded-xl border border-border p-6 flex flex-col items-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm text-neutral font-medium">{progressMsg || 'Analyzing...'}</p>
          <p className="text-xs text-neutral">Clinical AI is reviewing your data</p>
        </div>
      )}

      {/* Results */}
      {activeResult && !loading && (
        <div className="space-y-4">
          {activeResult.type === 'report' && (
            <div className={`rounded-xl border p-4 text-sm ${
              activeResult.extractedPrescription
                ? 'border-green-200 bg-green-50 text-green-800'
                : 'border-blue-200 bg-blue-50 text-blue-800'
            }`}>
              {activeResult.extractedPrescription ? (
                <>
                  <p className="font-semibold">Prescription details saved to the Prescription tab</p>
                  <p className="mt-1">
                    These AI-extracted details are unverified. Ask a doctor to confirm them before relying on them.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">No prescription found in this report</p>
                  <p className="mt-1">
                    This report contains test results or health findings, but no explicit medicine prescription to add to the Prescription tab.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Summary */}
          <div className="bg-white rounded-xl border border-border p-5 space-y-2">
            <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide flex items-center gap-1.5">
              <FiFileText size={14} className="text-primary" /> Summary
            </h2>
            <p className="text-sm text-neutral leading-relaxed">{activeResult.summary}</p>
          </div>

          {/* Diagnosis explained (prescription only) */}
          {activeResult.diagnosisExplained && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide flex items-center gap-1.5">
                <FiHeart size={14} className="text-primary" /> About Your Diagnosis
              </h2>
              <p className="text-sm text-neutral leading-relaxed">{activeResult.diagnosisExplained}</p>
            </div>
          )}

          {/* Key points */}
          {(activeResult.keyPoints ?? activeResult.keyFindings)?.length > 0 && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2.5">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide flex items-center gap-1.5">
                <FiClipboard size={14} className="text-primary" />
                {activeResult.type === 'prescription' ? 'Key Instructions' : 'Key Findings'}
              </h2>
              <ul className="space-y-1.5">
                {(activeResult.keyPoints ?? activeResult.keyFindings).map((p, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral">
                    <FiCheckCircle size={13} className="text-success mt-0.5 flex-shrink-0" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Medicine guide — detailed clinical cards */}
          {activeResult.medicineGuide?.length > 0 && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-3">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide flex items-center gap-1.5">
                <FiZap size={14} className="text-primary" /> Medicine Guide
              </h2>
              <div className="space-y-3">
                {activeResult.medicineGuide.map((m, i) => (
                  <div key={i} className="border border-border rounded-lg p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-gray-900 text-sm">{m.name}</p>
                      {m.drugClass && (
                        <span className="text-xs bg-primary/10 text-primary font-medium px-2 py-0.5 rounded-full flex-shrink-0">
                          {m.drugClass}
                        </span>
                      )}
                    </div>
                    {m.whyPrescribed && (
                      <p className="text-xs text-neutral"><span className="font-medium text-gray-700">Why prescribed:</span> {m.whyPrescribed}</p>
                    )}
                    {m.howToTake && (
                      <p className="text-xs text-neutral"><span className="font-medium text-gray-700">How to take:</span> {m.howToTake}</p>
                    )}
                    {m.sideEffects?.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-gray-700 mb-1">Side effects to watch:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {m.sideEffects.map((s, j) => (
                            <span key={j} className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {m.interactions && (
                      <p className="text-xs text-red-600 bg-red-50 rounded px-2 py-1.5">
                        <span className="font-medium">Interactions:</span> {m.interactions}
                      </p>
                    )}
                    {m.missedDose && (
                      <p className="text-xs text-neutral"><span className="font-medium text-gray-700">Missed dose:</span> {m.missedDose}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tests explained */}
          {activeResult.testsExplained && activeResult.testsExplained !== 'No tests ordered' && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">Tests Ordered</h2>
              <p className="text-sm text-neutral leading-relaxed">{activeResult.testsExplained}</p>
            </div>
          )}

          {/* Abnormal values (report) */}
          {activeResult.abnormalValues?.length > 0 && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2.5">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide flex items-center gap-1.5">
                <FiAlertTriangle size={14} className="text-warning" /> Values to Note
              </h2>
              <ul className="space-y-1.5">
                {activeResult.abnormalValues.map((v, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning mt-1.5 flex-shrink-0" />
                    {v}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Important warnings */}
          {activeResult.importantWarnings?.filter(Boolean).length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
              <h2 className="font-semibold text-amber-800 text-sm flex items-center gap-1.5">
                <FiAlertTriangle size={14} /> Important Warnings
              </h2>
              <ul className="space-y-1">
                {activeResult.importantWarnings.filter(Boolean).map((w, i) => (
                  <li key={i} className="text-sm text-amber-700">{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Red flags */}
          {activeResult.redFlags?.filter(Boolean).length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
              <h2 className="font-semibold text-red-700 text-sm flex items-center gap-1.5">
                <FiAlertCircle size={14} /> Seek Immediate Care If...
              </h2>
              <ul className="space-y-1">
                {activeResult.redFlags.filter(Boolean).map((f, i) => (
                  <li key={i} className="text-sm text-red-700 flex items-start gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-500 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Dietary advice */}
          {activeResult.dietaryAdvice && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">Dietary Advice</h2>
              <p className="text-sm text-neutral leading-relaxed">{activeResult.dietaryAdvice}</p>
            </div>
          )}

          {/* Follow-up + recommendations */}
          {(activeResult.followUpReminder || activeResult.recommendations?.length > 0) && (
            <div className="bg-white rounded-xl border border-border p-5 space-y-2">
              <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">Recommendations</h2>
              {activeResult.followUpReminder && (
                <p className="text-sm text-primary font-medium">{activeResult.followUpReminder}</p>
              )}
              {activeResult.recommendations?.map((r, i) => (
                <p key={i} className="text-sm text-neutral flex items-start gap-2">
                  <FiCheckCircle size={13} className="text-success mt-0.5 flex-shrink-0" />{r}
                </p>
              ))}
            </div>
          )}

          <p className="text-xs text-neutral text-center px-2 leading-relaxed">{activeResult.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
