import clsx from 'clsx';
import { useState } from 'react';
import { FieldError, Input, Label } from './ui';

/**
 * A number that is saved as soon as it makes sense. Anything else stays in the box, with a line on what to type,
 * and the last good value is kept.
 */
export function NumberField({
  id,
  label,
  hint,
  value,
  placeholder,
  prefix,
  suffix,
  min,
  max,
  error,
  hideLabel = false,
  className,
  onCommit,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number | undefined;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  min: number;
  max: number;
  error: string;
  /** In a table the row and column already name the field. Screen readers still hear the label. */
  hideLabel?: boolean;
  className?: string;
  onCommit: (v: number | undefined) => void;
}) {
  const shown = value === undefined ? '' : String(value);
  const [text, setText] = useState(shown);
  const [editing, setEditing] = useState(false);
  const n = Number(text);
  const bad = text.trim() !== '' && !(Number.isFinite(n) && n >= min && n <= max);
  return (
    <div className={className}>
      {!hideLabel && (
        <Label htmlFor={id} hint={hint}>
          {label}
        </Label>
      )}
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        aria-label={hideLabel ? label : undefined}
        className={clsx('h-10 tabular', hideLabel ? 'text-[14px]' : 'text-[15px]')}
        min={min}
        max={max}
        prefix={prefix}
        suffix={suffix}
        placeholder={placeholder}
        value={editing ? text : shown}
        invalid={editing && bad}
        onFocus={() => {
          setText(shown);
          setEditing(true);
        }}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value.trim() === '') onCommit(undefined);
          else if (Number.isFinite(v) && v >= min && v <= max) onCommit(v);
        }}
      />
      <FieldError>{editing && bad ? error : undefined}</FieldError>
    </div>
  );
}
