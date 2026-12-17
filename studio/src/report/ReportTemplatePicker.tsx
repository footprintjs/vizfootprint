import { useId, type JSX } from 'react';

const templates = [
  { id: 'scroll', label: 'Scroll', icon: 'M2 4h9M2 8h9M2 12h9M2 16h6M15 4h9v9h-9z' },
  { id: 'compare', label: 'Compare', icon: 'M2 3h22M2 7h14M2 11h9v6H2zM15 11h9v6h-9z' },
  { id: 'column', label: 'Column', icon: 'M6 3h14M6 7h10M6 11h14v6H6z' },
] as const;

export type ReportTemplate = typeof templates[number]['id'];

export interface ReportTemplatePickerProps {
  readonly value: ReportTemplate;
  readonly onChange: (template: ReportTemplate) => void;
}

/** Native keyboard controls. Each picker owns its group, even with multiple reports on one page. */
export function ReportTemplatePicker({ value, onChange }: ReportTemplatePickerProps): JSX.Element {
  const name = useId();
  return (
    <fieldset data-vzf="report-templates">
      <legend>Story layout</legend>
      {templates.map(({ id, label, icon }) => (
        <label key={id}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
          <svg aria-hidden="true" width="26" height="20" viewBox="0 0 26 20" fill="none"
            stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
            <path d={icon} />
          </svg>
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
