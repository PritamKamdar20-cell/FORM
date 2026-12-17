import type { AppState, Profile, Tab } from "../types";

export interface PageAPI {
  state: AppState;
  profile: Profile;
  update: (updater: (state: AppState) => AppState) => void;
  notify: (message: string, tone?: "good" | "warn") => void;
  go: (tab: Tab) => void;
}
