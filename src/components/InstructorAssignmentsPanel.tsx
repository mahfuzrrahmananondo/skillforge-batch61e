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
