import { CheckCircle2, Database, HardDrive } from 'lucide-react';
import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

export function StatusBar() {
  const [indexedCount, setIndexedCount] = useState<number>(0);

  useEffect(() => {
    // We can fetch stats every minute or just once on mount
    const fetchStats = async () => {
      try {
        const stats: any = await invoke('get_app_stats');
        setIndexedCount(stats.indexed_projects || 0);
      } catch (e) {
        console.error(e);
      }
    };
    fetchStats();
  }, []);

  return (
    <div className="h-8 bg-surface-1 border-t border-border-subtle flex items-center justify-between px-4 text-xs font-mono text-content-secondary">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 text-state-success">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Listo</span>
        </div>
        <div className="w-px h-3 bg-border-strong" />
        <div className="flex items-center gap-1.5">
          <HardDrive className="w-3.5 h-3.5" />
          <span>Almacenamiento Local Activo</span>
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5" />
          <span>{indexedCount} proyectos creados</span>
        </div>
        <div className="w-px h-3 bg-border-strong" />
        <span>v0.1.0</span>
      </div>
    </div>
  );
}
