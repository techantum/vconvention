"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

export type RichTextEditorProps = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  minHeight?: number;
  className?: string;
  id?: string;
  hint?: string;
  showSymbols?: boolean;
};

const FOOTER_SYMBOLS = [
  { symbol: "©", label: "Copyright" },
  { symbol: "®", label: "Registered" },
  { symbol: "™", label: "Trademark" },
  { symbol: "•", label: "Bullet" },
  { symbol: "|", label: "Pipe separator" },
  { symbol: "—", label: "Em dash" },
  { symbol: "₹", label: "Indian Rupee" },
  { symbol: "§", label: "Section" },
  { symbol: "✓", label: "Checkmark" },
  { symbol: "★", label: "Star" },
  { symbol: "☎", label: "Phone" },
  { symbol: "✉", label: "Email" },
] as const;

type FormatCommand =
  | "bold"
  | "italic"
  | "underline"
  | "strikeThrough"
  | "insertOrderedList"
  | "insertUnorderedList";

type ActiveFormats = Record<FormatCommand, boolean>;

const INITIAL_ACTIVE_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  insertOrderedList: false,
  insertUnorderedList: false,
};

function isEmptyHtml(html: string): boolean {
  const stripped = html
    .replace(/<br\s*\/?>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/<[^>]*>/g, "")
    .trim();
  return stripped.length === 0;
}

export function RichTextEditor({
  label,
  value,
  onChange,
  placeholder = "Please enter some text",
  disabled = false,
  minHeight = 120,
  className = "",
  id,
  hint,
  showSymbols = true,
}: RichTextEditorProps) {
  const generatedId = useId();
  const editorId = id ?? generatedId;
  const editorRef = useRef<HTMLDivElement>(null);
  const symbolMenuRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>(INITIAL_ACTIVE_FORMATS);
  const [symbolsOpen, setSymbolsOpen] = useState(false);

  // Sync external value changes into the contentEditable DOM without resetting cursor on local edits.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value;
    }
  }, [value]);

  const refreshActiveFormats = useCallback(() => {
    const el = editorRef.current;
    if (!el || typeof document === "undefined") return;
    const selection = document.getSelection();
    if (!selection || !selection.anchorNode || !el.contains(selection.anchorNode)) {
      setActiveFormats(INITIAL_ACTIVE_FORMATS);
      return;
    }

    const query = (cmd: FormatCommand) => {
      try {
        return document.queryCommandState(cmd);
      } catch {
        return false;
      }
    };

    setActiveFormats({
      bold: query("bold"),
      italic: query("italic"),
      underline: query("underline"),
      strikeThrough: query("strikeThrough"),
      insertOrderedList: query("insertOrderedList"),
      insertUnorderedList: query("insertUnorderedList"),
    });
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleSelectionChange = () => refreshActiveFormats();
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, [refreshActiveFormats]);

  useEffect(() => {
    if (!symbolsOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (symbolMenuRef.current && !symbolMenuRef.current.contains(event.target as Node)) {
        setSymbolsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSymbolsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [symbolsOpen]);

  const saveSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el || typeof document === "undefined") return;
    const selection = document.getSelection();
    if (selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }, []);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    onChange(isEmptyHtml(html) ? "" : html);
    refreshActiveFormats();
  }, [onChange, refreshActiveFormats]);

  const applyCommand = useCallback(
    (command: FormatCommand) => {
      if (disabled) return;
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      try {
        document.execCommand(command, false);
      } catch {
        // Ignore unsupported browser command errors
      }
      emitChange();
    },
    [disabled, emitChange],
  );

  const insertSymbol = useCallback(
    (symbol: string) => {
      if (disabled) return;
      const el = editorRef.current;
      if (!el) return;
      el.focus();

      const selection = document.getSelection();
      if (selection && savedRangeRef.current && el.contains(savedRangeRef.current.startContainer)) {
        selection.removeAllRanges();
        selection.addRange(savedRangeRef.current);
      }

      let inserted = false;
      try {
        inserted = document.execCommand("insertText", false, symbol);
      } catch {
        inserted = false;
      }

      if (!inserted) {
        const range =
          selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)
            ? selection.getRangeAt(0)
            : null;
        if (range) {
          range.deleteContents();
          const textNode = document.createTextNode(symbol);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          selection?.removeAllRanges();
          selection?.addRange(range);
        } else {
          el.append(document.createTextNode(symbol));
        }
      }

      saveSelection();
      setSymbolsOpen(false);
      emitChange();
    },
    [disabled, emitChange, saveSelection],
  );

  const empty = isEmptyHtml(value);

  const toolbarBtnClass = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-control transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
      disabled
        ? "cursor-not-allowed opacity-40"
        : active
          ? "bg-primary-container text-primary cursor-pointer"
          : "text-on-surface hover:bg-surface-muted cursor-pointer"
    }`;

  return (
    <div className={`flex flex-col gap-gutter-xs ${className}`}>
      {label ? (
        <label
          htmlFor={editorId}
          onClick={() => editorRef.current?.focus()}
          className="font-label text-label-md font-semibold text-on-surface"
        >
          {label}
        </label>
      ) : null}

      <div
        className={`rounded-card border border-border bg-surface-card transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
          disabled ? "bg-surface-muted opacity-75" : ""
        }`}
      >
        <div className="relative">
          {empty ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-gutter-md top-gutter-md select-none font-body text-body-md text-on-surface-muted"
            >
              {placeholder}
            </span>
          ) : null}

          <div
            ref={editorRef}
            id={editorId}
            role="textbox"
            aria-multiline="true"
            aria-label={label ?? placeholder}
            aria-disabled={disabled}
            contentEditable={!disabled}
            suppressContentEditableWarning
            onInput={emitChange}
            onKeyUp={() => {
              saveSelection();
              refreshActiveFormats();
            }}
            onMouseUp={() => {
              saveSelection();
              refreshActiveFormats();
            }}
            onBlur={() => {
              saveSelection();
              refreshActiveFormats();
            }}
            style={{ minHeight: `${minHeight}px` }}
            className="w-full px-gutter-md pt-gutter-md pb-gutter-sm font-body text-body-md text-on-surface focus:outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
          />
        </div>

        <div
          role="toolbar"
          aria-label="Text formatting"
          className="flex flex-wrap items-center gap-1 px-gutter-md pb-gutter-sm pt-gutter-xs"
        >
          <button
            type="button"
            title="Bold"
            aria-label="Bold"
            aria-pressed={activeFormats.bold}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyCommand("bold")}
            className={toolbarBtnClass(activeFormats.bold)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
              <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
            </svg>
          </button>

          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            aria-pressed={activeFormats.italic}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyCommand("italic")}
            className={toolbarBtnClass(activeFormats.italic)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <line x1="19" y1="4" x2="10" y2="4" />
              <line x1="14" y1="20" x2="5" y2="20" />
              <line x1="15" y1="4" x2="9" y2="20" />
            </svg>
          </button>

          <button
            type="button"
            title="Underline"
            aria-label="Underline"
            aria-pressed={activeFormats.underline}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyCommand("underline")}
            className={toolbarBtnClass(activeFormats.underline)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M6 4v6a6 6 0 0 0 12 0V4" />
              <line x1="4" y1="20" x2="20" y2="20" />
            </svg>
          </button>

          <button
            type="button"
            title="Strikethrough"
            aria-label="Strikethrough"
            aria-pressed={activeFormats.strikeThrough}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyCommand("strikeThrough")}
            className={toolbarBtnClass(activeFormats.strikeThrough)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M5 6h14" />
              <path d="M12 6v5" />
              <path d="M12 16v3" />
              <path d="M4 13h16" />
            </svg>
          </button>

          <div className="ml-3 flex items-center gap-1">
            <button
              type="button"
              title="Numbered list"
              aria-label="Numbered list"
              aria-pressed={activeFormats.insertOrderedList}
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("insertOrderedList")}
              className={toolbarBtnClass(activeFormats.insertOrderedList)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <line x1="10" y1="6" x2="21" y2="6" />
                <line x1="10" y1="12" x2="21" y2="12" />
                <line x1="10" y1="18" x2="21" y2="18" />
                <path d="M4 6h1v4" />
                <path d="M4 10h2" />
                <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
              </svg>
            </button>

            <button
              type="button"
              title="Bulleted list"
              aria-label="Bulleted list"
              aria-pressed={activeFormats.insertUnorderedList}
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("insertUnorderedList")}
              className={toolbarBtnClass(activeFormats.insertUnorderedList)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <line x1="9" y1="6" x2="20" y2="6" />
                <line x1="9" y1="12" x2="20" y2="12" />
                <line x1="9" y1="18" x2="20" y2="18" />
                <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
                <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
                <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </div>

          {showSymbols ? (
            <div ref={symbolMenuRef} className="relative ml-3">
              <button
                type="button"
                title="Insert footer symbol"
                aria-label="Insert footer symbol"
                aria-haspopup="menu"
                aria-expanded={symbolsOpen}
                disabled={disabled}
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() => setSymbolsOpen((prev) => !prev)}
                className={toolbarBtnClass(symbolsOpen)}
              >
                <span aria-hidden="true" className="text-[15px] font-semibold leading-none">
                  ©
                </span>
              </button>

              {symbolsOpen ? (
                <div
                  role="menu"
                  aria-label="Common footer symbols"
                  className="absolute bottom-full left-0 z-20 mb-2 w-56 rounded-card border border-border bg-surface-card p-gutter-sm shadow-md"
                >
                  <p className="mb-gutter-xs px-1 font-supporting text-supporting-sm text-on-surface-muted">
                    Footer symbols
                  </p>
                  <div className="grid grid-cols-6 gap-1">
                    {FOOTER_SYMBOLS.map(({ symbol, label: symbolLabel }) => (
                      <button
                        key={symbolLabel}
                        type="button"
                        role="menuitem"
                        title={symbolLabel}
                        aria-label={`Insert ${symbolLabel} (${symbol})`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertSymbol(symbol)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-control text-sm font-medium text-on-surface hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                      >
                        {symbol}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {hint ? (
        <span className="font-supporting text-supporting-sm text-on-surface-muted">{hint}</span>
      ) : null}
    </div>
  );
}
