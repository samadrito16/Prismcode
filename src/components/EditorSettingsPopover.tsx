import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Minus, Plus, SlidersHorizontal } from 'lucide-react';
import Tooltip from './ui/Tooltip';

const POPOVER_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
import {
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  type EditorLineNumbers,
  type EditorPreferences,
  type EditorTabSize,
} from '../hooks/useEditorPreferences';

interface EditorSettingsPopoverProps {
  preferences: EditorPreferences;
  updatePreference: <K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]) => void;
  resetPreferences: (preserveAiAutocomplete?: boolean) => void;
  isDefault: boolean;
  hideAiAutocomplete?: boolean;
  showLabel?: boolean;
}

export default function EditorSettingsPopover({
  preferences,
  updatePreference,
  resetPreferences,
  isDefault,
  hideAiAutocomplete = false,
  showLabel = false,
}: EditorSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative" ref={containerRef}>
        <Tooltip content="Editor settings" align="end" disabled={open}>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label="Editor settings"
            className={showLabel ? 'apple-press flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-primary hover:bg-[var(--ca-surface-muted)]' : `workspace-icon-button apple-press ${open ? 'workspace-icon-button-active' : ''}`}
          >
            <SlidersHorizontal size={13}/>
            {showLabel && <span>Editor settings</span>}
          </button>
        </Tooltip>

        <AnimatePresence>
          {open && (
            <motion.div
              className="workspace-settings-popover apple-glass-popover"
              role="dialog"
              aria-label="Editor settings"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4 }}
              transition={{ duration: 0.16, ease: POPOVER_EASE }}
              style={{ transformOrigin: 'top right' }}
            >
          <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--ca-border)' }}>
            <div>
              <p className="text-xs font-medium text-primary">Editor settings</p>
              <p className="text-xs text-muted">Saved in this browser</p>
            </div>
            <button
              type="button"
              onClick={() => resetPreferences(hideAiAutocomplete)}
              disabled={isDefault}
              className="text-xs font-medium themed-link disabled:cursor-default disabled:opacity-40"
            >
              Reset
            </button>
          </div>

          <div className="mt-3 space-y-3">
            {!hideAiAutocomplete && (
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                  <span>AI Tab Autocomplete</span>
                  <kbd className="ca-kbd text-[10px] text-muted" title="Toggle AI Tab Autocomplete (Alt+Shift+I)">⌥⇧I</kbd>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.aiAutocomplete}
                  aria-label="AI Tab Autocomplete"
                  onClick={() => updatePreference('aiAutocomplete', !preferences.aiAutocomplete)}
                  className={`workspace-switch ${preferences.aiAutocomplete ? 'workspace-switch-on' : ''}`}
                >
                  <span className="workspace-switch-thumb" />
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-primary">Font size</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updatePreference('fontSize', preferences.fontSize - 1)}
                  disabled={preferences.fontSize <= MIN_FONT_SIZE}
                  aria-label="Decrease font size"
                  className="workspace-stepper-button"
                >
                  <Minus size={12} strokeWidth={1.5} />
                </button>
                <span className="w-10 text-center font-mono text-xs font-medium text-primary tabular-nums">
                  {preferences.fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => updatePreference('fontSize', preferences.fontSize + 1)}
                  disabled={preferences.fontSize >= MAX_FONT_SIZE}
                  aria-label="Increase font size"
                  className="workspace-stepper-button"
                >
                  <Plus size={12} strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-primary">Tab size</span>
              <div className="workspace-segment-group" role="group" aria-label="Tab size">
                {([2, 4] as EditorTabSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => updatePreference('tabSize', size)}
                    aria-pressed={preferences.tabSize === size}
                    className={`workspace-segment ${preferences.tabSize === size ? 'workspace-segment-active' : ''}`}
                  >
                    {size} spaces
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-primary">Line numbers</span>
              <div className="workspace-segment-group" role="group" aria-label="Line numbers">
                {([
                  ['on', 'On'],
                  ['relative', 'Rel'],
                  ['off', 'Off'],
                ] as [EditorLineNumbers, string][]).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updatePreference('lineNumbers', mode)}
                    aria-pressed={preferences.lineNumbers === mode}
                    className={`workspace-segment ${preferences.lineNumbers === mode ? 'workspace-segment-active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-primary">Word wrap</span>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.wordWrap === 'on'}
                aria-label="Toggle word wrap"
                onClick={() => updatePreference('wordWrap', preferences.wordWrap === 'on' ? 'off' : 'on')}
                className={`workspace-switch ${preferences.wordWrap === 'on' ? 'workspace-switch-on' : ''}`}
              >
                <span className="workspace-switch-thumb"/>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-primary">Minimap</span>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.minimap}
                aria-label="Toggle minimap"
                onClick={() => updatePreference('minimap', !preferences.minimap)}
                className={`workspace-switch ${preferences.minimap ? 'workspace-switch-on' : ''}`}
              >
                <span className="workspace-switch-thumb"/>
              </button>
            </div>
          </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
