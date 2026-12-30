/**
 * Where the person is and how they got there. Every page, open record and full-page form is one step, so Back,
 * Cancel and Save lead to the step before it, and the browser's own Back button does the same.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PageId } from '../types/finance';

/** What is open on a page: a record, its edit form, or a form for something new. Null is the page's own list. */
export type View = { kind: 'open' | 'edit' | 'new'; id: string } | null;
export interface Here {
  page: PageId;
  view: View;
  /** Steps that can be undone from here. */
  depth: number;
  scroll: number;
  /** The company that was chosen when this step was last on screen. */
  company: string;
}

/* Filters and searches stay while someone looks into a record and comes back, and start afresh on a new visit. */
const kept = new Map<string, unknown>();
export const forgetFilters = (page: PageId) => {
  for (const k of [...kept.keys()]) if (k.startsWith(`${page}.`)) kept.delete(k);
};
export function useKept<T>(key: `${PageId}.${string}`, start: T | (() => T)) {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : typeof start === 'function' ? (start as () => T)() : start));
  useEffect(() => {
    kept.set(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}

/* The browser's Back button leaves the page under an open dialog, so the dialog goes with it. */
const dialogs = new Set<() => void>();
export const closeOnBack = (close: () => void) => {
  dialogs.add(close);
  return () => void dialogs.delete(close);
};

const same = (a: Here, page: PageId, view: View) => a.page === page && a.view?.kind === view?.kind && a.view?.id === view?.id;

export function useTrail(company: string) {
  const [here, setHere] = useState<Here>({ page: 'dashboard', view: null, depth: 0, scroll: 0, company });
  const ref = useRef(here);
  const companyNow = useRef(company);
  companyNow.current = company;
  // Inside another page the browser's history belongs to that page too, so the steps are kept here instead.
  const framed = useRef(window.parent !== window);
  const steps = useRef<Here[]>([here]);

  const show = (next: Here) => {
    ref.current = next;
    setHere(next);
  };
  const write = (next: Here, how: 'push' | 'replace') => {
    if (framed.current) {
      steps.current = [...steps.current.slice(0, next.depth), next];
      return;
    }
    try {
      history[how === 'push' ? 'pushState' : 'replaceState']({ trail: next }, '');
    } catch {
      // A browser that refuses: go on without its Back button.
      framed.current = true;
      steps.current = [...steps.current.slice(0, next.depth), next];
    }
  };

  useEffect(() => {
    if (!framed.current && 'scrollRestoration' in history) history.scrollRestoration = 'manual';
    write(ref.current, 'replace');
    const onPop = (e: PopStateEvent) => {
      const to = (e.state as { trail?: Here } | null)?.trail;
      if (!to) return;
      for (const close of [...dialogs]) close();
      show(to);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, here.scroll);
  }, [here]);

  const replace = useCallback((page: PageId, view: View = null, scroll = 0) => {
    const next = { ...ref.current, page, view, scroll, company: companyNow.current };
    write(next, 'replace');
    show(next);
  }, []);

  /** Opens a page, or something on it. A form that is left behind is not a step to come back to. */
  const goTo = useCallback((page: PageId, view: View = null) => {
    const from = ref.current;
    if (page !== from.page) forgetFilters(page);
    if (same(from, page, view)) {
      window.scrollTo(0, 0);
      return;
    }
    if (from.view && from.view.kind !== 'open') {
      replace(page, view, page === from.page && view?.kind === 'new' ? window.scrollY : 0);
      return;
    }
    write({ ...from, scroll: window.scrollY, company: companyNow.current }, 'replace');
    const next: Here = { page, view, depth: from.depth + 1, scroll: 0, company: companyNow.current };
    write(next, 'push');
    show(next);
  }, [replace]);

  /** Back to wherever this was opened from; to the page's own list when there is nothing before it. */
  const goBack = useCallback(() => {
    const from = ref.current;
    if (!from.depth) return replace(from.page);
    if (framed.current) show(steps.current[from.depth - 1]);
    else history.back();
  }, [replace]);

  /** Closes what is open without going anywhere else. */
  const showList = useCallback(() => replace(ref.current.page), [replace]);

  /** After signing in: nothing from before can be gone back to. */
  const restart = useCallback(() => {
    ref.current = { ...ref.current, depth: 0 };
    replace('dashboard');
  }, [replace]);

  return { here, goTo, goBack, showList, restart };
}
