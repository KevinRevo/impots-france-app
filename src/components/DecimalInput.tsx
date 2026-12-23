import React, { useEffect, useState } from 'react';
import { parseDecimalInput } from '../utils/format';

interface DecimalInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type'
  > {
  value: number | null;
  allowEmpty?: boolean;
  onValueChange: (val: number | null) => void;
}

/**
 * Champ numérique tolérant la virgule et le point pendant la frappe (ex: "2 950,40")
 * sans effacer le séparateur décimal avant la saisie des centimes.
 */
export const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  allowEmpty = false,
  onValueChange,
  onFocus,
  onBlur,
  ...rest
}) => {
  const formatProp = (v: number | null) =>
    v === null || v === undefined ? '' : String(v).replace('.', ',');

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatProp(value));

  useEffect(() => {
    if (!focused) {
      setDraft(formatProp(value));
    }
  }, [value, focused]);

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') {
          onValueChange(allowEmpty ? null : 0);
          return;
        }
        // Si l'utilisateur est en train de taper une virgule ou un point final, ne pas écraser
        if (/[,.]$/.test(raw.trim())) {
          return;
        }
        const parsed = parseDecimalInput(raw);
        onValueChange(parsed);
      }}
      onBlur={(e) => {
        setFocused(false);
        const trimmed = draft.trim();
        if (trimmed === '') {
          const next = allowEmpty ? null : 0;
          onValueChange(next);
          setDraft(formatProp(next));
        } else {
          const parsed = parseDecimalInput(trimmed);
          onValueChange(parsed);
          setDraft(formatProp(parsed));
        }
        onBlur?.(e);
      }}
    />
  );
};
