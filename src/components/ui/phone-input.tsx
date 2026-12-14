"use client";

import { useRef, type FocusEvent, type Ref } from "react";
import { Select } from "@/components/ui/select";
import {
  COUNTRY_PHONE_OPTIONS,
  maxNationalDigitsForCountry,
  sanitizeNationalPhoneInput,
  splitPhoneNumber,
} from "@/lib/utils/phone";

export type PhoneInputProps = {
  id: string;
  countrySelectId?: string;
  name?: string;
  countryCode: string;
  nationalNumber: string;
  onPhoneChange: (countryCode: string, nationalNumber: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  hasError?: boolean;
  placeholder?: string;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
  inputClassName?: string;
  selectClassName?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
};

export function PhoneInput({
  id,
  countrySelectId,
  name,
  countryCode,
  nationalNumber,
  onPhoneChange,
  onBlur,
  disabled = false,
  hasError = false,
  placeholder,
  inputRef,
  className = "",
  inputClassName = "",
  selectClassName = "",
  ariaInvalid,
  ariaDescribedBy,
}: PhoneInputProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const selectedCode = COUNTRY_PHONE_OPTIONS.some((opt) => opt.code === countryCode)
    ? countryCode
    : "+91";

  const resolvedPlaceholder =
    placeholder ??
    (selectedCode === "+91"
      ? "Enter 10-digit mobile number (starts with 6-9)"
      : "Enter mobile number");

  function handleGroupBlur(event: FocusEvent<HTMLDivElement>) {
    if (!onBlur) return;
    const related = event.relatedTarget as HTMLElement | null;
    if (related && (groupRef.current?.contains(related) || related.closest?.('[role="listbox"]'))) {
      return;
    }
    onBlur();
  }

  return (
    <div
      ref={groupRef}
      onBlur={handleGroupBlur}
      className={`flex items-center gap-2 w-full ${className}`}
    >
      <Select
        id={countrySelectId ?? `${id}-country-code`}
        aria-label="Country code"
        disabled={disabled}
        value={selectedCode}
        onChange={(event) => {
          const nextCode = event.target.value;
          onPhoneChange(nextCode, sanitizeNationalPhoneInput(nationalNumber, nextCode));
        }}
        wrapperClassName="relative shrink-0 w-[124px] sm:w-[132px]"
        className={`w-full pl-2.5 pr-7 text-sm ${
          hasError ? "border-error focus:border-error focus:ring-error/20" : ""
        } ${selectClassName}`}
        iconClassName="w-4 h-4 right-2"
      >
        {COUNTRY_PHONE_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </Select>

      <input
        ref={inputRef}
        id={id}
        name={name}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        maxLength={maxNationalDigitsForCountry(selectedCode)}
        disabled={disabled}
        aria-invalid={ariaInvalid ?? hasError}
        aria-describedby={ariaDescribedBy}
        placeholder={resolvedPlaceholder}
        value={nationalNumber}
        onChange={(event) => {
          const rawValue = event.target.value;
          if (rawValue.trim().startsWith("+")) {
            const split = splitPhoneNumber(rawValue, selectedCode);
            onPhoneChange(split.countryCode, split.nationalNumber);
            return;
          }
          onPhoneChange(selectedCode, sanitizeNationalPhoneInput(rawValue, selectedCode));
        }}
        className={`flex-1 min-w-0 h-10 px-gutter-md rounded-control bg-surface-card text-on-surface placeholder:text-on-surface-muted border font-body text-body-md tabular-nums focus:outline-none focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed ${
          hasError
            ? "border-error focus:border-error focus:ring-error/20"
            : "border-border focus:border-primary focus:ring-primary/20"
        } ${inputClassName}`}
      />
    </div>
  );
}
