import { createContext, useContext } from 'react';
import type { State, Member } from './lib';
import type { Analysis, Raw } from './insights';
import type { Api } from './api';

export type Tab = 'today' | 'squad' | 'play' | 'plans' | 'me' | 'stats';
export type PlansSeg = 'plans' | 'hobbies';
export type Game = 'breathe' | 'react' | 'memory';
export type Ctx = {
  s: State;
  api: Api;
  tab: Tab;
  setTab: (t: Tab) => void;
  act: <T = unknown>(fn: string, args?: Record<string, unknown>, ok?: string) => Promise<T | undefined>;
  toast: (text: string, undo?: () => void) => void;
  who: (id: string | null) => Member | undefined;
  openCraving: (game?: Game, practice?: boolean) => void;
  plansSeg: PlansSeg;
  setPlansSeg: (s: PlansSeg) => void;
  startTour: () => void;
  refresh: () => Promise<void>;
  raw: Raw | null;
  an: Analysis | null;
};
export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);
