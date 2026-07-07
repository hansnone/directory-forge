import { Search, Settings, Plus, FolderOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../../store/settings';
import { open } from '@tauri-apps/plugin-dialog';

export function TopBar() {
  const navigate = useNavigate();
  const { settings, updateSettings } = useSettingsStore();

  const handleWorkspaceChange = async (w: string) => {
    if (!settings) return;
    await updateSettings({ ...settings, active_workspace: w });
  };

  const handleAddWorkspace = async () => {
    if (!settings) return;
    try {
      const selected = await open({
        directory: true,
        multiple: false,
      });
      if (selected && !Array.isArray(selected)) {
        if (!settings.workspace_roots.includes(selected)) {
          const newRoots = [...settings.workspace_roots, selected];
          await updateSettings({ 
            ...settings, 
            workspace_roots: newRoots,
            active_workspace: selected // Set as active immediately
          });
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div data-tauri-drag-region className="h-12 bg-surface-1 border-b border-border-subtle flex items-center justify-between px-4 select-none">
      <div className="flex items-center gap-3 pointer-events-none">
        <div className="w-4 h-4 bg-accent-primary rounded-sm transform rotate-45" />
        <span className="font-semibold text-content-primary tracking-wide">Directory Forge</span>
      </div>
      
      <div className="flex-1 max-w-md mx-8 flex items-center gap-4">
        {/* Workspace Selector */}
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-content-secondary" />
          <select 
            className="bg-surface-2 border border-border-subtle rounded-md px-2 py-1 text-sm text-content-primary outline-none focus:border-accent-primary min-w-[150px] max-w-[200px] truncate"
            value={settings?.active_workspace || ''}
            onChange={(e) => handleWorkspaceChange(e.target.value)}
          >
            <option value="" disabled>Selecciona Workspace...</option>
            {settings?.workspace_roots.map(w => (
              <option key={w} value={w}>{w.split('/').pop() || w}</option>
            ))}
          </select>
          <button 
            onClick={handleAddWorkspace}
            className="p-1 hover:bg-surface-2 rounded-md transition-colors text-content-secondary hover:text-content-primary" 
            title="Añadir Workspace"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-secondary" />
          <input 
            type="text" 
            placeholder="Buscar proyecto... (Ctrl+F)" 
            className="w-full bg-surface-2 border border-border-subtle rounded-md pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:border-accent-primary transition-colors text-content-primary placeholder:text-content-disabled"
          />
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button onClick={() => navigate('/configuracion')} className="p-2 hover:bg-surface-2 rounded-md transition-colors text-content-secondary hover:text-content-primary" title="Configuración">
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
