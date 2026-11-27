/**
 * Presenter mode (CLAUDE.md §5 feature 6): larger type, higher contrast, and
 * the scenario editor tucked away so the visuals get the room.
 * Turned on by the header button, the P key, or `present` in the URL.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { readFlag, readQuery } from './query';

interface PresenterState {
  presenter: boolean;
  togglePresenter: () => void;
  /** In presenter mode the editor panels are hidden unless this is on. */
  showEditor: boolean;
  toggleEditor: () => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
}

const PresenterContext = createContext<PresenterState | null>(null);

export function PresenterProvider({ children }: { children: ReactNode }) {
  const [presenter, setPresenter] = useState(() => readFlag(readQuery(), 'present'));
  const [showEditor, setShowEditor] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('presenter', presenter);
  }, [presenter]);

  // A link that asks for presenter mode turns it on; links never turn it off mid-talk.
  useEffect(() => {
    const onChange = () => {
      if (readFlag(readQuery(), 'present')) setPresenter(true);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <PresenterContext.Provider
      value={{
        presenter,
        togglePresenter: () => setPresenter((p) => !p),
        showEditor,
        toggleEditor: () => setShowEditor((s) => !s),
        helpOpen,
        setHelpOpen,
      }}
    >
      {children}
    </PresenterContext.Provider>
  );
}

export function usePresenter(): PresenterState {
  const ctx = useContext(PresenterContext);
  if (!ctx) throw new Error('usePresenter must be used inside <PresenterProvider>');
  return ctx;
}

/** True when the lab should hide its editor column. */
export function useEditorHidden(): boolean {
  const { presenter, showEditor } = usePresenter();
  return presenter && !showEditor;
}
