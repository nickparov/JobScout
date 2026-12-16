import type { DiscoveryLocationMode } from '../../../infrastructure/DiscoverRepository';

const OPTIONS: Array<{
  value: DiscoveryLocationMode;
  label: string;
  hint: string;
}> = [
  {
    value: 'CHICAGO',
    label: 'Chicago',
    hint: 'Metro onsite, hybrid, and remote',
  },
  {
    value: 'US_REMOTE',
    label: 'US remote',
    hint: 'Remote roles across the US',
  },
  {
    value: 'US_HYBRID',
    label: 'US hybrid',
    hint: 'Hybrid roles across the US',
  },
];

type LocationModePickerProps = {
  value: DiscoveryLocationMode;
  disabled?: boolean;
  onChange: (mode: DiscoveryLocationMode) => void;
};

export function LocationModePicker({
  value,
  disabled = false,
  onChange,
}: LocationModePickerProps) {
  return (
    <fieldset className="ops-mode-fieldset" disabled={disabled}>
      <legend className="ops-field-label">Location focus</legend>
      <div className="ops-mode-grid" role="radiogroup" aria-label="Location focus">
        {OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <label
              key={opt.value}
              className={`ops-mode-card${selected ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                name="discover-location-mode"
                value={opt.value}
                checked={selected}
                disabled={disabled}
                onChange={() => onChange(opt.value)}
              />
              <span className="ops-mode-card-label">{opt.label}</span>
              <span className="ops-mode-card-hint">{opt.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
