import { Search, Settings, Minus, Maximize, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useNavigate } from 'react-router-dom';

export function TopBar() {
  const appWindow = getCurrentWindow();
  const navigate = useNavigate();

  return (
    <div data-tauri-drag-region className="h-12 bg-surface-1 border-b border-border-subtle flex items-center justify-between px-4 select-none">
      <div className="flex items-center gap-3 pointer-events-none">
        <div className="w-4 h-4 bg-accent-primary rounded-sm transform rotate-45" />
        <span className="font-semibold text-content-primary tracking-wide">Directory Forge</span>
      </div>
      
      <div className="flex-1 max-w-md mx-8">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-secondary" />
          <input 
            type="text" 
            placeholder="Buscar proyecto... (Ctrl+F)" 
            className="w-full bg-surface-2 border border-border-subtle rounded-md pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:border-accent-primary transition-colors text-content-primary placeholder:text-content-disabled"
          />
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button onClick={() => navigate('/herramientas')} className="p-2 hover:bg-surface-2 rounded-md transition-colors text-content-secondary hover:text-content-primary" title="Herramientas y Plantillas">
          <Settings className="w-4 h-4" />
        </button>
        <div className="w-px h-4 bg-border-strong mx-2" />
        <button onClick={() => appWindow.minimize()} className="p-2 hover:bg-surface-2 rounded-md transition-colors text-content-secondary hover:text-content-primary">
          <Minus className="w-4 h-4" />
        </button>
        <button onClick={() => appWindow.toggleMaximize()} className="p-2 hover:bg-surface-2 rounded-md transition-colors text-content-secondary hover:text-content-primary">
          <Maximize className="w-4 h-4" />
        </button>
        <button onClick={() => appWindow.close()} className="p-2 hover:bg-state-danger rounded-md transition-colors text-content-secondary hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
