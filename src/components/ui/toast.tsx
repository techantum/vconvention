"use client";

export type ToastVariant = "success" | "error";

export type ToastProps = {
  message: string;
  variant?: ToastVariant;
  onDismiss?: () => void;
};

export function Toast({ message, variant = "success", onDismiss }: ToastProps) {
  const isError = variant === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`fixed bottom-6 right-6 z-50 flex max-w-md items-center gap-3 rounded-control border border-l-4 px-4 py-3 shadow-lg font-label text-label-md transition-all duration-200 ${
        isError
          ? "border-red-200 border-l-red-600 bg-red-50 text-red-900"
          : "border-emerald-200 border-l-emerald-600 bg-emerald-50 text-emerald-900"
      }`}
    >
      {isError ? (
        <svg
          className="h-5 w-5 shrink-0 text-red-600"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="8" y2="12" />
          <line x1="12" x2="12.01" y1="16" y2="16" />
        </svg>
      ) : (
        <svg
          className="h-5 w-5 shrink-0 text-emerald-600"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      )}

      <span className="flex-1 leading-snug">{message}</span>

      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition-colors cursor-pointer ${
            isError
              ? "text-red-700/70 hover:bg-red-100 hover:text-red-900"
              : "text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-900"
          }`}
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
