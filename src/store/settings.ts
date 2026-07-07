import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

export interface AppSettings {
  valid_types: string[];
  type_descriptions: Record<string, string>;
  theme: string;
  workspace_roots: string[];
  active_workspace: string | null;
  post_creation_script: string | null;
  custom_pattern_regex: string | null;
}

interface SettingsState {
  settings: AppSettings | null;
  loading: boolean;
  error: string | null;
  fetchSettings: () => Promise<void>;
  updateSettings: (newSettings: AppSettings) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: null,
  loading: false,
  error: null,
  
  fetchSettings: async () => {
    set({ loading: true, error: null });
    try {
      const data = await invoke<AppSettings>('get_app_settings');
      set({ settings: data, loading: false });
    } catch (error) {
      set({ error: String(error), loading: false });
    }
  },
  
  updateSettings: async (newSettings: AppSettings) => {
    set({ loading: true, error: null });
    try {
      await invoke('update_app_settings', { settings: newSettings });
      set({ settings: newSettings, loading: false });
    } catch (error) {
      set({ error: String(error), loading: false });
    }
  },
}));
