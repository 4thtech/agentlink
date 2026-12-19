// Settings > Storage: the two setting rows that are a whole label (BETA-060 wave 2). The row look is
// the shared one (`al-setrow`); the select sits in the shared field box, so it has a visible box and
// the same focus ring as every field. The filter is the square switch, as everywhere else.
import { SwitchTrack } from '@4thtech-io/ui';
import { useId, type ReactElement, type ReactNode } from 'react';

/** A setting whose control is a select: the name and one line left, the boxed select right. */
export function SelectRow({
  title,
  description,
  value,
  onChange,
  children,
}: {
  readonly title: string;
  readonly description?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** The `<option>`s. */
  readonly children: ReactNode;
}): ReactElement {
  const id = useId();
  return (
    <label className="al-setrow" htmlFor={id}>
      <span className="al-setrow-text">
        <span className="al-setrow-title al-text-body">{title}</span>
        {description === undefined ? null : (
          <span className="al-setrow-desc al-text-body-sm">{description}</span>
        )}
      </span>
      <span className="al-setrow-ctl al-input-wrap sto-select">
        <select
          id={id}
          className="al-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {children}
        </select>
      </span>
    </label>
  );
}

/** A yes / no filter: a real checkbox for keyboards and readers, drawn as the square switch. */
export function SwitchRow({
  title,
  checked,
  onChange,
}: {
  readonly title: string;
  readonly checked: boolean;
  readonly onChange: (on: boolean) => void;
}): ReactElement {
  return (
    <label className="al-setrow sto-switchrow">
      <span className="al-setrow-text">
        <span className="al-setrow-title al-text-body">{title}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="al-sr-only sto-switch-in"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="al-setrow-ctl">
        <SwitchTrack on={checked} />
      </span>
    </label>
  );
}
