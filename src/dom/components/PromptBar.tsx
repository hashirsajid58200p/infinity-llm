'use client';

import React, {
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Plus,
  Square,
  X,
} from 'lucide-react';

export interface PromptBarSource {
  key: string;
  name: string;
  description?: string;
  icon?: ReactNode;
  attach?: boolean;
}

export interface PromptBarCommand {
  key: string;
  name: string;
  description?: string;
}

export interface PromptBarModel {
  key: string;
  name: string;
  tag?: string;
}

export interface PromptBarSendDetail {
  attachments: string[];
  model?: PromptBarModel;
}

export interface PromptBarProps {
  placeholder?: string;
  sources?: PromptBarSource[];
  commands?: PromptBarCommand[];
  models?: PromptBarModel[];
  defaultModel?: string;
  busy?: boolean;
  pendingImage?: { filename: string; dataUrl: string } | null;
  onSend?: (text: string, detail: PromptBarSendDetail) => void;
  onStop?: () => void;
  onSelectModel?: (modelKey: string) => void;
  onAttach?: () => string | string[] | void | Promise<string | string[] | void>;
  onPickImage?: () => void;
  onClearImage?: () => void;
  onDictate?: () => string | void | Promise<string | void>;
  onFocusOrb?: () => void;
  background?: string;
  color?: string;
  menuBackground?: string;
  radius?: number;
  maxRows?: number;
  className?: string;
}

type Row = {
  key: string;
  name: string;
  description?: string;
  tag?: string;
  icon?: ReactNode;
  attach?: boolean;
};
type Token = { kind: 'at' | 'slash'; query: string; start: number };

const LINE = 22;

const parseToken = (draft: string): Token | null => {
  const m = /(^|\s)([@/])([\w-]*)$/.exec(draft);
  if (!m) return null;
  return {
    kind: m[2] === '@' ? 'at' : 'slash',
    query: m[3].toLowerCase(),
    start: m.index + m[1].length,
  };
};

const PromptBar: React.FC<PromptBarProps> = ({
  placeholder = 'Ask Infinity LLM...',
  sources = [],
  commands = [],
  models = [],
  defaultModel = '',
  busy = false,
  pendingImage = null,
  onSend,
  onStop,
  onSelectModel,
  onAttach,
  onPickImage,
  onClearImage,
  onDictate,
  onFocusOrb,
  background = '#131317',
  color = '#F4F4F5',
  menuBackground = '#18181D',
  radius = 26,
  maxRows = 5,
  className = '',
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dictation = useRef(0);
  const latest = useRef({ onSend, onStop, onSelectModel, onAttach, onDictate });
  latest.current = { onSend, onStop, onSelectModel, onAttach, onDictate };

  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [modelKey, setModelKey] = useState(defaultModel);
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (defaultModel) setModelKey(defaultModel);
  }, [defaultModel]);

  const model = models.find((m) => m.key === modelKey) ?? models[0];
  const token = dismissed ? null : parseToken(draft);
  const open = plusOpen ? 'at' : (token?.kind ?? (modelOpen ? 'model' : null));
  const query = plusOpen ? '' : (token?.query ?? '');

  const list = useMemo<Row[]>(() => {
    if (open === 'at') {
      return sources.filter((s) => s.name.toLowerCase().includes(query));
    }
    if (open === 'slash') {
      return commands.filter((c) =>
        c.name.replace(/^\//, '').toLowerCase().startsWith(query)
      );
    }
    if (open === 'model') return models;
    return [];
  }, [open, query, sources, commands, models]);

  const cursor = Math.min(active, Math.max(0, list.length - 1));
  const canSend = draft.trim().length > 0 || attachments.length > 0 || Boolean(pendingImage);
  const armed = busy || canSend;

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });
  const closeMenus = useCallback(() => {
    setPlusOpen(false);
    setModelOpen(false);
  }, []);

  useEffect(() => {
    if (!plusOpen && !modelOpen) return undefined;
    const onDown = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closeMenus();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [plusOpen, modelOpen, closeMenus]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    const max = LINE * maxRows;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }, [draft, maxRows]);

  useEffect(
    () => () => {
      dictation.current += 1;
    },
    []
  );

  const pick = (row: Row) => {
    if (open === 'model') {
      setModelKey(row.key);
      setModelOpen(false);
      latest.current.onSelectModel?.(row.key);
      focusInput();
      return;
    }
    const head = token ? draft.slice(0, token.start) : draft;
    if (row.attach) {
      setDraft(head);
      Promise.resolve(latest.current.onAttach?.()).then((files) => {
        if (!files) return;
        setAttachments((a) => [...a, ...(Array.isArray(files) ? files : [files])]);
      });
    } else if (open === 'at') {
      setDraft(`${head}@${row.name} `);
    } else {
      setDraft(`${head}${row.name} `);
    }
    setPlusOpen(false);
    setDismissed(false);
    focusInput();
  };

  const send = () => {
    if (!canSend || busy) return;
    latest.current.onSend?.(draft.trim(), { attachments, model });
    setDraft('');
    setAttachments([]);
    setDismissed(false);
    closeMenus();
  };

  const toggleListen = () => {
    if (listening) {
      dictation.current += 1;
      setListening(false);
      return;
    }
    const seq = ++dictation.current;
    setListening(true);
    Promise.resolve(latest.current.onDictate?.()).then(
      (text) => {
        if (seq !== dictation.current) return;
        setListening(false);
        if (text) setDraft((d) => (d.trim() ? `${d.trimEnd()} ${text}` : text));
        focusInput();
      },
      () => {
        if (seq === dictation.current) setListening(false);
      }
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open && list.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((cursor + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        pick(list[cursor]);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setDismissed(true);
        closeMenus();
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      send();
    }
  };

  return (
    <div
      ref={rootRef}
      className={`relative w-full text-sm leading-[22px] text-[var(--pb-ink)] ${className}`}
      style={
        {
          '--pb-bg': background,
          '--pb-ink': color,
          '--pb-menu': menuBackground,
          '--pb-radius': `${radius}px`,
        } as CSSProperties
      }>
      {open ? (
        <div
          className="absolute inset-x-0 bottom-[calc(100%+8px)] z-20 max-h-[220px] overflow-y-auto rounded-xl border border-white/[0.1] bg-[var(--pb-menu)] p-1 shadow-[0_12px_28px_rgba(0,0,0,0.45)] data-[kind=model]:right-auto data-[kind=model]:w-[min(240px,85vw)]"
          role="listbox"
          aria-label={open === 'at' ? 'Sources' : open === 'slash' ? 'Commands' : 'Models'}
          data-kind={open}>
          {list.map((row, i) => (
            <button
              key={row.key}
              type="button"
              role="option"
              aria-selected={i === cursor}
              className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                i === cursor ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
              }`}
              onMouseDown={(e) => e.preventDefault()}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(row)}>
              {open === 'at' ? (
                <span className="inline-flex w-4 shrink-0 justify-center text-[#A1A1AA]">
                  {isValidElement(row.icon) ? (
                    row.icon
                  ) : row.attach ? (
                    <Paperclip className="h-4 w-4" strokeWidth={1.65} />
                  ) : (
                    <FileText className="h-4 w-4" strokeWidth={1.65} />
                  )}
                </span>
              ) : null}
              <span className="shrink-0 text-[13px] font-medium text-[#F4F4F5]">{row.name}</span>
              {row.description ? (
                <span className="min-w-0 flex-1 truncate text-xs text-[#A1A1AA]">
                  {row.description}
                </span>
              ) : null}
              {open === 'model' ? (
                <>
                  <span className="ml-auto shrink-0 tabular-nums text-[11px] text-[#71717A]">
                    {row.tag}
                  </span>
                  {row.key === model?.key ? (
                    <Check className="h-4 w-4 shrink-0 text-[#F4F4F5]" strokeWidth={1.8} />
                  ) : (
                    <span className="h-4 w-4 shrink-0" />
                  )}
                </>
              ) : null}
            </button>
          ))}
          {list.length === 0 ? (
            <div className="flex min-h-10 items-center px-2.5 text-xs text-[#71717A]">
              No matches for “{query}”
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className="flex cursor-text flex-col gap-1.5 rounded-[var(--pb-radius)] border border-white/[0.09] bg-[var(--pb-bg)] px-3.5 py-2.5"
        role="presentation"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget || e.target === inputRef.current) closeMenus();
        }}
        onClick={focusInput}>
        {pendingImage ? (
          <div className="flex items-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.06] p-1.5 pr-2">
            <img
              src={pendingImage.dataUrl}
              alt={pendingImage.filename}
              className="h-9 w-9 rounded-lg object-cover"
            />
            <span className="max-w-[150px] truncate text-xs text-[#E4E4E7]">
              {pendingImage.filename}
            </span>
            {onClearImage && (
              <button
                type="button"
                aria-label="Remove image"
                onClick={(e) => {
                  e.stopPropagation();
                  onClearImage();
                }}
                className="inline-grid h-6 w-6 place-items-center rounded text-[#A1A1AA] hover:bg-white/10 hover:text-[#F4F4F5]">
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        ) : null}

        {attachments.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {attachments.map((file, i) => (
              <span
                key={`${file}-${i}`}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.08] pl-2 pr-1 text-xs">
                <FileText className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.65} />
                <span className="max-w-[144px] truncate">{file}</span>
                <button
                  type="button"
                  className="inline-grid h-6 w-6 place-items-center rounded text-[#A1A1AA] transition-colors hover:bg-white/10 hover:text-[#F4F4F5]"
                  aria-label={`Remove ${file}`}
                  onClick={() => setAttachments((a) => a.filter((_, j) => j !== i))}>
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          ref={inputRef}
          className="block w-full resize-none border-0 bg-transparent p-0 text-sm leading-[22px] text-[#F4F4F5] outline-none placeholder:text-[#71717A] [@media(pointer:coarse)]:text-base"
          rows={1}
          value={draft}
          placeholder={listening ? 'Listening...' : placeholder}
          aria-label="Prompt"
          onChange={(e) => {
            setDraft(e.target.value);
            setDismissed(false);
            closeMenus();
            setActive(0);
          }}
          onFocus={closeMenus}
          onKeyDown={onKeyDown}
        />

        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`inline-grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-lg transition-colors ${
              plusOpen
                ? 'bg-white/[0.09] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#F4F4F5]'
            }`}
            aria-label="Add files and sources"
            aria-expanded={plusOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setModelOpen(false);
              setActive(0);
              setPlusOpen((v) => !v);
              focusInput();
            }}>
            <Plus className="h-4 w-4" strokeWidth={1.75} />
          </button>

          {models.length > 0 && model ? (
            <button
              type="button"
              className={`inline-flex h-9 min-w-0 max-w-[180px] shrink items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                modelOpen
                  ? 'bg-white/[0.09] text-[#F4F4F5]'
                  : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#F4F4F5]'
              }`}
              aria-label="Choose model"
              aria-expanded={modelOpen}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setPlusOpen(false);
                setActive(Math.max(0, models.indexOf(model)));
                setModelOpen((v) => !v);
                focusInput();
              }}>
              <span className="truncate">{model.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            </button>
          ) : null}

          <span className="flex-1" />

          {onPickImage ? (
            <button
              type="button"
              className="inline-grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]"
              aria-label="Attach image for vision"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onPickImage}>
              <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
            </button>
          ) : null}

          {onDictate ? (
            <button
              type="button"
              className={`inline-grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-lg transition-colors ${
                listening
                  ? 'bg-white/[0.09] text-[#F4F4F5]'
                  : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#F4F4F5]'
              }`}
              aria-label={listening ? 'Stop dictation' : 'Dictate'}
              aria-pressed={listening}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleListen}>
              <Mic className="h-4 w-4" strokeWidth={1.75} />
            </button>
          ) : null}

          {armed ? (
            <button
              type="button"
              className="inline-grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-full bg-[#F4F4F5] text-[#050507] transition-[background-color,color,transform] active:scale-95"
              aria-label={busy ? 'Stop' : 'Send'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (busy) latest.current.onStop?.();
                else send();
              }}>
              {busy ? (
                <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
              ) : (
                <ArrowUp className="h-4 w-4" strokeWidth={2} />
              )}
            </button>
          ) : onFocusOrb ? (
            <button
              type="button"
              className="inline-grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-full bg-[#23232A] text-[#F4F4F5] transition-colors hover:bg-[#2E2E37] active:scale-95"
              aria-label="Open Focus Orb"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onFocusOrb}>
              <AudioLines className="h-4 w-4" strokeWidth={1.8} />
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[#71717A]"
              aria-label="Send">
              <ArrowUp className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default PromptBar;
