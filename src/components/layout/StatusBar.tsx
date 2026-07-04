import { CheckCircle2, Database, HardDrive } from 'lucide-react';

export function StatusBar() {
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
          <span>Disco: C:\</span>
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5" />
          <span>0 proyectos indexados</span>
        </div>
        <div className="w-px h-3 bg-border-strong" />
        <span>v1.0.0</span>
      </div>
    </div>
  );
}
