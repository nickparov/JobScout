type WritingResultProps = {
  text: string;
  onCopy: () => void;
  copied: boolean;
};

export function WritingResult({ text, onCopy, copied }: WritingResultProps) {
  return (
    <div className="write-result">
      <div className="write-result-header">
        <h3>Result</h3>
        <button type="button" className="ghost" onClick={onCopy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="write-output">{text}</pre>
    </div>
  );
}
