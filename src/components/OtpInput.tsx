import React, { useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
  autoFocus?: boolean;
  idPrefix?: string;
}

const LENGTH = 6;

export const OtpInput: React.FC<OtpInputProps> = ({
  value,
  onChange,
  disabled = false,
  error = false,
  autoFocus = false,
  idPrefix = 'otp-digit',
}) => {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] || '');

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, idx));
    refs.current[clamped]?.focus();
    refs.current[clamped]?.select();
  };

  const updateAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = digits.slice();
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (clean.length > 1) {
      const merged = (value.slice(0, index) + clean).replace(/\D/g, '').slice(0, LENGTH);
      onChange(merged);
      focusIndex(Math.min(merged.length, LENGTH - 1));
      return;
    }

    const next = digits.slice();
    next[index] = clean;
    const joined = next.join('');
    onChange(joined);
    if (index < LENGTH - 1) {
      focusIndex(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const next = digits.slice();
        next[index - 1] = '';
        onChange(next.join(''));
        focusIndex(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusIndex(index - 1);
    } else if (e.key === 'ArrowRight' && index < LENGTH - 1) {
      e.preventDefault();
      focusIndex(index + 1);
    }
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, LENGTH);
    if (!pasted) return;
    if (pasted.length === LENGTH || index === 0) {
      onChange(pasted);
      focusIndex(Math.min(pasted.length - 1, LENGTH - 1));
    } else {
      const next = digits.slice();
      for (let i = 0; i < pasted.length && index + i < LENGTH; i++) {
        next[index + i] = pasted[i];
      }
      onChange(next.join(''));
      focusIndex(Math.min(index + pasted.length, LENGTH - 1));
    }
  };

  return (
    <div
      className={`grid grid-cols-6 gap-2 sm:gap-2.5 ${error ? 'animate-velvora-shake' : ''}`}
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          id={`${idPrefix}-${index}`}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          pattern="[0-9]*"
          maxLength={LENGTH}
          autoFocus={autoFocus && index === 0}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${index + 1} of ${LENGTH}`}
          onChange={(e) => updateAt(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => handlePaste(index, e)}
          onFocus={(e) => e.currentTarget.select()}
          className={`min-h-[54px] w-full rounded-xl border bg-white text-center font-mono text-lg font-semibold tabular-nums text-[#0F141E] transition-all focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-[#0E131D] dark:text-white sm:min-h-[56px] sm:text-xl ${
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/70'
              : digit
              ? 'border-[#2451F5] focus:border-[#2451F5] focus:ring-[#2451F5]/20 dark:border-[#4C74FF] dark:focus:ring-[#4C74FF]/25'
              : 'border-[#D8DCE5] focus:border-[#2451F5] focus:ring-[#2451F5]/20 dark:border-[#252D3F] dark:focus:border-[#4C74FF] dark:focus:ring-[#4C74FF]/25'
          }`}
        />
      ))}
    </div>
  );
};
