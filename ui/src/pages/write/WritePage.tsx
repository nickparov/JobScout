import { useState } from 'react';
import {
  generateWriting,
  type WritingKind,
} from '../../api';
import { WritingResult } from './components/WritingResult';

export function WritePage() {
  const [jobDescription, setJobDescription] = useState('');
  const [kind, setKind] = useState<WritingKind>('welcome_message');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate() {
    const trimmed = jobDescription.trim();
    if (!trimmed) {
      setError('Paste a job description first');
      return;
    }

    setLoading(true);
    setError(null);
    setText(null);
    setCopied(false);
    try {
      const result = await generateWriting({
        jobDescription: trimmed,
        kind,
      });
      setText(result.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Could not copy to clipboard');
    }
  }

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
        onChange={(e) => {
          setJobDescription(e.target.value);
          setError(null);
        }}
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
          onClick={() => void handleGenerate()}
        >
          {loading ? 'Generating…' : 'Generate'}
        </button>
      </div>

      {error ? <div className="error">{error}</div> : null}

      {text ? (
        <WritingResult text={text} onCopy={() => void handleCopy()} copied={copied} />
      ) : null}
    </div>
  );
}
