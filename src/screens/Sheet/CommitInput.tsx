import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { limitChars } from '../../domain/text';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'maxLength'> & {
  value: string;
  /** Limit in characters, also for pasted text. */
  maxChars: number;
  /**
   * Called on blur or Enter with the typed text. Returns the text to show:
   * the saved value, or the old one when the input is not saved.
   */
  onCommit: (text: string) => string;
};

/**
 * Text field of «Збірка» that saves on blur or Enter (one write per edit);
 * Esc brings back the stored value. A change from another device shows
 * unless the field is being edited.
 */
export function CommitInput({ value, maxChars, onCommit, onFocus, onBlur, onKeyDown, ...rest }: Props) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);

  return (
    <input
      autoComplete="off"
      enterKeyHint="done"
      {...rest}
      value={text}
      onFocus={(e) => {
        focused.current = true;
        onFocus?.(e);
      }}
      onChange={(e) => setText(limitChars(e.target.value, maxChars))}
      onBlur={(e) => {
        focused.current = false;
        if (cancelled.current) cancelled.current = false;
        else setText(onCommit(text));
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          cancelled.current = true;
          setText(value);
          e.currentTarget.blur();
        }
        onKeyDown?.(e);
      }}
    />
  );
}
