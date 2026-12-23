import type { PamphletProject } from './types';

export const MAX_HISTORY_STEPS = 30;
export const HISTORY_COALESCE_WINDOW_MS = 700;

export interface HistoryState {
  past: PamphletProject[];
  present: PamphletProject;
  future: PamphletProject[];
  lastCoalesceKey?: string;
  lastCommitAt?: number;
}

export type HistoryAction =
  | { type: 'COMMIT'; next: PamphletProject; coalesceKey?: string; timestamp?: number }
  | { type: 'REPLACE'; next: PamphletProject }
  | { type: 'UNDO'; timestamp?: number }
  | { type: 'REDO'; timestamp?: number };

export function createHistoryState(initial: PamphletProject): HistoryState {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function historyReducer(
  state: HistoryState,
  action: HistoryAction,
): HistoryState {
  switch (action.type) {
    case 'COMMIT': {
      const now = action.timestamp ?? Date.now();
      const canCoalesce =
        Boolean(action.coalesceKey) &&
        action.coalesceKey === state.lastCoalesceKey &&
        typeof state.lastCommitAt === 'number' &&
        now - state.lastCommitAt <= HISTORY_COALESCE_WINDOW_MS;

      const updatedPresent: PamphletProject = {
        ...action.next,
        updatedAt: new Date(now).toISOString(),
      };

      if (canCoalesce) {
        return {
          past: state.past,
          present: updatedPresent,
          future: [],
          lastCoalesceKey: action.coalesceKey,
          lastCommitAt: now,
        };
      }

      const nextPast = [...state.past, state.present].slice(-MAX_HISTORY_STEPS);
      return {
        past: nextPast,
        present: updatedPresent,
        future: [],
        lastCoalesceKey: action.coalesceKey,
        lastCommitAt: now,
      };
    }
    case 'REPLACE': {
      return {
        past: [],
        present: action.next,
        future: [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const stampedPrevious: PamphletProject = {
        ...previous,
        updatedAt: new Date(action.timestamp ?? Date.now()).toISOString(),
      };
      return {
        past: nextPast,
        present: stampedPrevious,
        future: [state.present, ...state.future].slice(0, MAX_HISTORY_STEPS),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const nextFuture = state.future.slice(1);
      const stampedNext: PamphletProject = {
        ...next,
        updatedAt: new Date(action.timestamp ?? Date.now()).toISOString(),
      };
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY_STEPS),
        present: stampedNext,
        future: nextFuture,
      };
    }
  }
}
