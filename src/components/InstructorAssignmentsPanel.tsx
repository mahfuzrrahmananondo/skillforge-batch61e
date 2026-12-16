import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { Assignment, Language } from '../types.ts';

interface InstructorAssignmentsPanelProps {
  token: string;
  assignments: Assignment[];
  onAssignmentCreated: (assignment: Assignment) => void;
}

const ALL_LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: 'python', label: 'Python 3' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'c', label: 'C (GCC)' },
  { id: 'cpp', label: 'C++17' },
  { id: 'java', label: 'Java' },
];

export function InstructorAssignmentsPanel({
  token,
  assignments,
  onAssignmentCreated,
}: InstructorAssignmentsPanelProps) {
  const [showCreator, setShowCreator] = useState(false);
  const [code, setCode] = useState('CSE-312-L04');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-26');
  const [selectedLangs, setSelectedLangs] = useState<Language[]>([
    'python',
    'javascript',
    'c',
    'cpp',
    'java',
  ]);
  const [w1, setW1] = useState(0.5);
  const [w2, setW2] = useState(0.25);
  const [w3, setW3] = useState(0.25);
  const [threshold, setThreshold] = useState(70);
  const [testCases, setTestCases] = useState([
    { label: 'Public Sample 1', input: '', expectedOutput: '', isHidden: false },
    { label: 'Hidden Edge Case 1', input: '', expectedOutput: '', isHidden: true },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleLanguage(lang: Language) {
    setSelectedLangs((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  }

  function addTestCase() {
    setTestCases((prev) => [
      ...prev,
      {
        label: `Test Case ${prev.length + 1}`,
        input: '',
        expectedOutput: '',
        isHidden: true,
      },
    ]);
  }

  function removeTestCase(idx: number) {
    setTestCases((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ assignment: Assignment }>('/api/assignments', {
        method: 'POST',
        token,
        body: {
          code,
          title,
          description,
          dueDate,
          allowedLanguages: selectedLangs,
          weights: { w1Test: w1, w2Originality: w2, w3PeerReview: w3 },
          plagiarismThreshold: threshold,
          testCases,
        },
      });
      onAssignmentCreated(res.assignment);
      setShowCreator(false);
      setTitle('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create assignment.');
    } finally {
      setSaving(false);
    }
  }

  const cardTopStripes = [
    'from-sky-500 to-blue-600',
    'from-indigo-500 to-violet-600',
    'from-teal-500 to-emerald-600',
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-sky-200/80 rounded-xl overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600" />
        <div className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Lab Assignments &amp; Test Suite Configuration
            </h2>
            <p className="text-xs text-sky-700 mt-0.5">
              Configure public/hidden test suites, AST flagging thresholds, and composite weights
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreator((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showCreator ? 'Close Form' : 'New Assignment'}
          </button>
        </div>
      </div>

      {showCreator && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-indigo-200 rounded-xl p-6 space-y-5"
        >
          <h3 className="font-display text-base font-bold text-slate-900">
            Create Programming Assignment
          </h3>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Course Code</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Binary Search Lower Bound"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Problem Specification
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe stdin input format, constraints, and expected stdout output..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <div className="text-xs font-medium text-slate-700 mb-2">Allowed Languages</div>
              <div className="flex flex-wrap gap-2">
                {ALL_LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => toggleLanguage(lang.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      selectedLangs.includes(lang.id)
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">w₁ Test</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={w1}
                  onChange={(e) => setW1(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">w₂ Orig</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={w2}
                  onChange={(e) => setW2(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">w₃ Peer</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={w3}
                  onChange={(e) => setW3(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">AST Flag %</label>
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800">Input / Output Test Suite</div>
              <button
                type="button"
                onClick={addTestCase}
                className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
              >
                + Add Test Case
              </button>
            </div>

            <div className="space-y-3">
              {testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-3.5 bg-sky-50/40 border border-sky-200/80 rounded-lg grid md:grid-cols-12 gap-3 items-start"
                >
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      required
                      value={tc.label}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Label"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                    <label className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tc.isHidden}
                        onChange={(e) =>
                          setTestCases((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, isHidden: e.target.checked } : item
                            )
                          )
                        }
                      />
                      Hidden Suite
                    </label>
                  </div>
                  <div className="md:col-span-4">
                    <textarea
                      rows={2}
                      value={tc.input}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, input: e.target.value } : item
                          )
                        )
                      }
                      placeholder="stdin input"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <textarea
                      rows={2}
                      required
                      value={tc.expectedOutput}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, expectedOutput: e.target.value } : item
                          )
                        )
                      }
                      placeholder="expected stdout"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    {testCases.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove test case"
                        onClick={() => removeTestCase(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Publishing...' : 'Publish Assignment'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Assignments List */}
      <div className="space-y-4">
        {assignments.map((a, idx) => {
          const pubCount = a.testCases.filter((t) => !t.isHidden).length;
          const hidCount = a.testCases.filter((t) => t.isHidden).length;
          const stripe = cardTopStripes[idx % cardTopStripes.length];
          return (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className={`h-1 bg-gradient-to-r ${stripe}`} />
              <div className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono font-semibold text-indigo-700">
                      {a.code} · {a.batch} · Due {a.dueDate}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900">{a.title}</h3>
                  </div>
                  <div className="text-xs text-slate-700 font-mono tabular-nums">
                    {pubCount} Public / {hidCount} Hidden · Threshold &gt;{a.plagiarismThreshold}%
                  </div>
                </div>
                <p className="text-sm text-slate-700">{a.description}</p>
                <div className="text-xs text-slate-500">
                  Languages: {a.allowedLanguages.map((l) => l.toUpperCase()).join(', ')} · Weights:
                  w₁={a.weights.w1Test}, w₂={a.weights.w2Originality}, w₃={a.weights.w3PeerReview}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
