import { create } from 'zustand';

export interface AuditResult {
  file_name: string;
  path: string;
  is_valid: boolean;
  proposed_name: string | null;
  confidence: string | null;
}

export interface DirItem { name: string; path: string; modified_at: string | null; }
export interface FileItem {
  name: string;
  path: string;
  size: number;
  modified_at: string | null;
  is_valid: boolean;
  proposed_name: string | null;
  confidence: string | null;
}
export interface DirectoryListing {
  dirs: DirItem[];
  files: FileItem[];
  current_path: string;
}

interface AppState {
  // Auditoria State
  auditoriaFolderPath: string;
  auditoriaResults: AuditResult[];
  setAuditoriaFolderPath: (path: string) => void;
  setAuditoriaResults: (results: AuditResult[] | ((prev: AuditResult[]) => AuditResult[])) => void;

  // Explorador State
  exploradorListing: DirectoryListing | null;
  exploradorHistory: string[];
  setExploradorListing: (listing: DirectoryListing | null) => void;
  setExploradorHistory: (history: string[] | ((prev: string[]) => string[])) => void;
}

export const useAppStore = create<AppState>((set) => ({
  auditoriaFolderPath: '',
  auditoriaResults: [],
  setAuditoriaFolderPath: (path) => set({ auditoriaFolderPath: path }),
  setAuditoriaResults: (updater) => set((state) => ({ 
    auditoriaResults: typeof updater === 'function' ? updater(state.auditoriaResults) : updater 
  })),

  exploradorListing: null,
  exploradorHistory: [],
  setExploradorListing: (listing) => set({ exploradorListing: listing }),
  setExploradorHistory: (updater) => set((state) => ({ 
    exploradorHistory: typeof updater === 'function' ? updater(state.exploradorHistory) : updater 
  })),
}));
