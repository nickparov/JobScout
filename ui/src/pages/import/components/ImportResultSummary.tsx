export interface ImportStat {
  label: string;
  value: number;
}

export interface ImportResultSummaryProps {
  title: string;
  stats: ImportStat[];
}

export function ImportResultSummary({ title, stats }: ImportResultSummaryProps) {
  return (
    <div className="import-result" role="status">
      <h3>{title}</h3>
      <dl className="import-stats">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
