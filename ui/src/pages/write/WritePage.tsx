import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorToastStore } from '../../components/errorToast/errorToastStore';
import {
  aiRepository,
  type WritingKind,
} from '../../infrastructure/AiRepository';
import { WritingResult } from './components/WritingResult';

export function WritePage() {
  const [jobDescription, setJobDescription] = useState('');
  const [kind, setKind] = useState<WritingKind>('welcome_message');
  const [copied, setCopied] = useState(false);

  const generateMutation = useMutation({
    mutationFn: () =>
      aiRepository.generateText({
        jobDescription: jobDescription.trim(),
        kind,
      }),
    onMutate: () => {
      setCopied(false);
    },
  });

  function handleGenerate() {
    if (!jobDescription.trim()) {
      errorToastStore.showError('Paste a job description first');
      return;
    }
    generateMutation.reset();
    generateMutation.mutate();
  }

  async function handleCopy() {
    const text = generateMutation.data?.text;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      errorToastStore.showError('Could not copy to clipboard');
    }
  }

  const loading = generateMutation.isPending;
  const text = generateMutation.data?.text ?? null;

  return (
    <div className="write-page">
      <h2 className="import-title">Write</h2>
      <p className="import-help">
        Paste a job description, pick a tone, and generate a short welcome
        message or cover letter grounded in{' '}
        <code>docs/career-description.txt</code>.
      </p>

      <label className="write-label" htmlFor="job-description">
        Job description
      </label>
      <textarea
        id="job-description"
        className="write-textarea"
        rows={12}
        value={jobDescription}
        onChange={(e) => setJobDescription(e.target.value)}
        placeholder="Paste the full job description here…"
      />

      <fieldset className="write-kind">
        <legend>Output type</legend>
        <label className="write-kind-option">
          <input
            type="radio"
            name="writing-kind"
            value="welcome_message"
            checked={kind === 'welcome_message'}
            onChange={() => setKind('welcome_message')}
          />
          Short welcome message
        </label>
        <label className="write-kind-option">
          <input
            type="radio"
            name="writing-kind"
            value="cover_letter"
            checked={kind === 'cover_letter'}
            onChange={() => setKind('cover_letter')}
          />
          Cover letter
        </label>
      </fieldset>

      <div className="write-actions">
        <button
          type="button"
          className="primary"
          disabled={loading || !jobDescription.trim()}
          onClick={handleGenerate}
        >
          {loading ? 'Generating…' : 'Generate'}
        </button>
      </div>

      {text ? (
        <WritingResult text={text} onCopy={() => void handleCopy()} copied={copied} />
      ) : null}
    </div>
  );
}
