/**
 * The short "what is this module?" window shown when a lab opens. It comes back
 * every time unless the student ticks "Don't show this again", and the
 * "What is this?" button reopens it.
 */
import { useEffect, useRef, useState } from 'react';

export type IntroId = 'scheduling' | 'contiguous' | 'paging' | 'segmentation';

interface Intro {
  title: string;
  paragraphs: string[];
  tryThis: string;
}

export const INTROS: Record<IntroId, Intro> = {
  scheduling: {
    title: 'CPU Scheduling',
    paragraphs: [
      'A computer has one CPU but many programs that want to use it. The scheduler decides which program runs next, and for how long.',
      'Here the CPU is a barista and the programs are customers in a coffee shop. Each customer has an order that takes some minutes to make. The scheduling algorithm is the rule the barista uses to pick the next customer.',
    ],
    tryThis: 'Pick an algorithm, press Play, and watch who waits. The narrator explains every decision, and the table at the bottom tells you which rule was fastest and fairest.',
  },
  contiguous: {
    title: 'Contiguous allocation',
    paragraphs: [
      'Every program needs a place in memory. With contiguous allocation each program gets one unbroken piece, like a car that needs one gap on a street to park.',
      'First Fit, Best Fit and Worst Fit are three rules for choosing the gap. Here they race side by side on the same cars.',
    ],
    tryThis: 'Step through and watch the free space get chopped into small gaps. Sometimes a car does not fit even though there is enough free street in total: that is external fragmentation.',
  },
  paging: {
    title: 'Paging',
    paragraphs: [
      'Paging cuts every program into equal tiles (pages) and puts each tile into any empty frame in memory. The tiles do not need to be next to each other.',
      'Here programs are posters cut into tiles and hung in numbered frames on a wall. A reassembly map (the page table) remembers which frame holds each tile.',
    ],
    tryThis: 'Watch a spot on a poster being found on the wall: that is how a logical address becomes a physical address. Try the page-size slider too.',
  },
  segmentation: {
    title: 'Segmentation',
    paragraphs: [
      'Segmentation splits a program into meaningful parts, such as its code, its data and its stack. Each part (segment) is stored on its own, and each one has its own size.',
      'Here the parts are labelled boxes on a shelf. A box list (the segment table) records where each box starts (base) and how long it is (limit).',
    ],
    tryThis: 'Reach into a box at different depths. Reaching past the end of a box is a segmentation fault.',
  },
};

const storageKey = (id: IntroId) => `os-simulator.intro.${id}.hidden`;

function isHidden(id: IntroId): boolean {
  try {
    return window.localStorage.getItem(storageKey(id)) === '1';
  } catch {
    return false;
  }
}

/** Open state for a module's intro: open on arrival unless the student hid it. */
export function useIntro(id: IntroId) {
  const [openId, setOpenId] = useState<IntroId | null>(() => (isHidden(id) ? null : id));
  const [seen, setSeen] = useState<IntroId>(id);
  // Switching to another module (memory tabs) shows that module's intro.
  if (seen !== id) {
    setSeen(id);
    setOpenId(isHidden(id) ? null : id);
  }
  return { open: openId === id, show: () => setOpenId(id), close: () => setOpenId(null) };
}

export function WhatIsThisButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn">
      <span aria-hidden="true" className="font-bold text-[#1f56ac]">?</span> What is this?
    </button>
  );
}

export function IntroDialog({ id, onClose }: { id: IntroId; onClose: () => void }) {
  const intro = INTROS[id];
  const [dontShow, setDontShow] = useState(() => isHidden(id));
  const okRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    try {
      if (dontShow) window.localStorage.setItem(storageKey(id), '1');
      else window.localStorage.removeItem(storageKey(id));
    } catch {
      // Storage blocked: the choice just is not remembered.
    }
    onClose();
  };

  useEffect(() => {
    okRef.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgb(20_40_80/0.45)] p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="intro-title"
        className="w-[min(560px,100%)] animate-[fade-in_0.2s_ease-out] rounded-t-[8px] border border-[#0b3a8c] bg-[#ece9d8] shadow-xl"
      >
        <div className="flex items-center gap-2 rounded-t-[7px] bg-[linear-gradient(180deg,#3d8af7_0%,#0a5ae0_45%,#0349c4_55%,#0b5ee8_100%)] px-2 py-1 text-white">
          <span id="intro-title" className="font-[family-name:var(--font-display)] text-sm font-bold [text-shadow:1px_1px_1px_rgb(0_0_0/0.5)]">
            Welcome to {intro.title}
          </span>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="ml-auto flex h-5 w-5 items-center justify-center rounded-[3px] border border-white bg-[linear-gradient(180deg,#e8805f,#c4371a)] text-xs font-bold text-white"
          >
            ✕
          </button>
        </div>
        <div className="flex gap-3 p-4">
          <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#1f56ac] bg-white font-[family-name:var(--font-display)] text-2xl font-bold text-[#1f56ac]">
            i
          </div>
          <div className="flex flex-col gap-2 text-sm leading-relaxed text-slate-900">
            {intro.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p className="note px-2 py-1.5">
              <strong>Try this: </strong>
              {intro.tryThis}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-[#c9c5b0] px-4 py-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-800">
            <input type="checkbox" checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} />
            Don't show this again
          </label>
          <button ref={okRef} type="button" onClick={close} className="btn ml-auto min-w-[80px] font-bold">
            OK, let's go!
          </button>
        </div>
      </div>
    </div>
  );
}
