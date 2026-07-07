import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { LayoutDashboard, Folder, FolderOpen, ArrowRight, History, Activity, FilePlus, AlertTriangle, HardDrive } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../store/settings';

interface ProjectInfo {
  id: number;
  path: string;
  category: string | null;
  subcategory: string | null;
  last_opened_at: string;
}

interface OperationInfo {
  id: number;
  batch_id: string;
  action: string;
  path_before: string | null;
  path_after: string | null;
  detail: string | null;
  created_at: string;
  reverted: boolean;
}

interface DashboardStats {
  total_projects: number;
  recent_projects: ProjectInfo[];
  recent_operations: OperationInfo[];
}

interface WorkspaceStats {
  total_projects: number;
  invalid_files_count: number;
  total_size_bytes: number;
}

export default function Dashboard() {
  const { settings } = useSettingsStore();
  const activeWorkspace = settings?.active_workspace;
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [wsStats, setWsStats] = useState<WorkspaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsLoading, setWsLoading] = useState(false);
  const navigate = useNavigate();

  const fetchStats = async () => {
    setLoading(true);
    try {
      const data = await invoke<DashboardStats>('get_dashboard_stats');
      setStats(data);
    } catch (e) {
      console.error('Error fetching dashboard stats:', e);
    } finally {
      setLoading(false);
    }

    if (activeWorkspace) {
      setWsLoading(true);
      try {
        const wsData = await invoke<WorkspaceStats>('get_workspace_stats', { workspaceRoot: activeWorkspace });
        setWsStats(wsData);
      } catch (e) {
        console.error('Error fetching workspace stats:', e);
      } finally {
        setWsLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchStats();
  }, [activeWorkspace]);

  const getActionLabel = (action: string) => {
    switch (action) {
      case 'create_structure': return 'Creación de Proyecto';
      case 'rename': return 'Renombrado';
      case 'move': return 'Movimiento';
      case 'delete': return 'Eliminación';
      default: return action;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'create_structure': return 'text-accent-primary bg-accent-primary/10';
      case 'rename': return 'text-blue-500 bg-blue-500/10';
      case 'move': return 'text-purple-500 bg-purple-500/10';
      case 'delete': return 'text-state-danger bg-state-danger/10';
      default: return 'text-content-secondary bg-surface-2';
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-content-primary flex items-center gap-3">
            <LayoutDashboard className="w-8 h-8 text-accent-primary" />
            Dashboard
          </h1>
          <p className="text-content-secondary mt-1">Resumen de tu actividad y métricas del workspace.</p>
        </div>
        <button 
          onClick={fetchStats}
          className="bg-surface-1 hover:bg-surface-2 border border-border-subtle text-content-primary px-4 py-2 rounded-md transition-colors text-sm font-medium"
        >
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-surface-1 border border-border-subtle rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-accent-primary/5 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
          <div>
            <p className="text-sm font-semibold text-content-secondary uppercase tracking-wider">Proyectos Totales</p>
            <p className="text-4xl font-black text-content-primary mt-2">
              {wsLoading ? '...' : (wsStats?.total_projects ?? stats?.total_projects ?? 0)}
            </p>
          </div>
          <Folder className="w-6 h-6 text-accent-primary mt-4 opacity-80" />
        </div>

        <div className="bg-surface-1 border border-border-subtle rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-state-warning/5 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
          <div>
            <p className="text-sm font-semibold text-content-secondary uppercase tracking-wider">Por Revisar</p>
            <p className={`text-4xl font-black mt-2 ${!wsStats || wsStats.invalid_files_count === 0 ? 'text-state-success' : 'text-state-warning'}`}>
              {wsLoading ? '...' : (wsStats?.invalid_files_count ?? 0)}
            </p>
          </div>
          <AlertTriangle className={`w-6 h-6 mt-4 opacity-80 ${!wsStats || wsStats.invalid_files_count === 0 ? 'text-state-success' : 'text-state-warning'}`} />
        </div>

        <div className="bg-surface-1 border border-border-subtle rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-blue-500/5 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
          <div>
            <p className="text-sm font-semibold text-content-secondary uppercase tracking-wider">Tamaño Total</p>
            <p className="text-4xl font-black text-content-primary mt-2">
              {wsLoading ? '...' : (wsStats ? (wsStats.total_size_bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB' : '0 GB')}
            </p>
          </div>
          <HardDrive className="w-6 h-6 text-blue-500 mt-4 opacity-80" />
        </div>
        
        <div className="flex flex-col gap-4">
          <div 
            onClick={() => navigate('/crear')}
            className="flex-1 bg-surface-1 hover:bg-accent-primary/5 border border-border-subtle hover:border-accent-primary/30 rounded-xl p-4 flex items-center gap-4 cursor-pointer shadow-sm transition-all group"
          >
            <div className="w-10 h-10 rounded-full bg-accent-primary/10 flex items-center justify-center group-hover:bg-accent-primary group-hover:text-white text-accent-primary transition-colors shrink-0">
              <FilePlus className="w-5 h-5" />
            </div>
            <span className="font-medium text-content-primary">Nuevo Proyecto</span>
          </div>

          <div 
            onClick={() => navigate('/explorador')}
            className="flex-1 bg-surface-1 hover:bg-surface-2 border border-border-subtle rounded-xl p-4 flex items-center gap-4 cursor-pointer shadow-sm transition-all group"
          >
            <div className="w-10 h-10 rounded-full bg-surface-2 group-hover:bg-content-secondary group-hover:text-surface-0 flex items-center justify-center text-content-secondary transition-colors shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <span className="font-medium text-content-primary">Abrir Explorador</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Projects */}
        <div className="bg-surface-0 border border-border-subtle rounded-xl shadow-sm overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-border-subtle bg-surface-1/50 flex items-center gap-2">
            <History className="w-5 h-5 text-content-secondary" />
            <h2 className="font-semibold text-content-primary">Proyectos Recientes</h2>
          </div>
          <div className="divide-y divide-border-subtle flex-1 overflow-y-auto min-h-[300px]">
            {loading ? (
              <div className="p-6 text-center text-content-secondary animate-pulse">Cargando...</div>
            ) : stats?.recent_projects.length === 0 ? (
              <div className="p-6 text-center text-content-secondary">No hay proyectos recientes.</div>
            ) : (
              stats?.recent_projects.map(proj => (
                <div 
                  key={proj.id} 
                  className="p-4 hover:bg-surface-1 transition-colors cursor-pointer group flex items-start gap-4"
                  onClick={() => invoke('open_path', { path: proj.path }).catch(console.error)}
                >
                  <div className="mt-1 shrink-0 p-2 bg-surface-2 rounded-lg group-hover:bg-accent-primary/10 group-hover:text-accent-primary transition-colors">
                    <Folder className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm text-content-primary truncate" title={proj.path}>
                      {proj.path.split(/[\/\\]/).pop()}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-xs text-content-secondary truncate">
                      {proj.category && <span>{proj.category}</span>}
                      {proj.category && proj.subcategory && <ChevronRight className="w-3 h-3 opacity-50" />}
                      {proj.subcategory && <span>{proj.subcategory}</span>}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-content-secondary opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-2" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Operations */}
        <div className="bg-surface-0 border border-border-subtle rounded-xl shadow-sm overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-border-subtle bg-surface-1/50 flex items-center gap-2">
            <Activity className="w-5 h-5 text-content-secondary" />
            <h2 className="font-semibold text-content-primary">Actividad Reciente</h2>
          </div>
          <div className="divide-y divide-border-subtle flex-1 overflow-y-auto min-h-[300px]">
            {loading ? (
              <div className="p-6 text-center text-content-secondary animate-pulse">Cargando...</div>
            ) : stats?.recent_operations.length === 0 ? (
              <div className="p-6 text-center text-content-secondary">No hay actividad reciente.</div>
            ) : (
              stats?.recent_operations.map(op => (
                <div key={op.id} className="p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-medium px-2 py-1 rounded-md ${getActionColor(op.action)}`}>
                      {getActionLabel(op.action)}
                    </span>
                    <span className="text-xs text-content-secondary">
                      {new Date(op.created_at + 'Z').toLocaleString()}
                    </span>
                  </div>
                  
                  {op.action === 'rename' || op.action === 'move' ? (
                    <div className="text-sm font-mono flex flex-col gap-1 mt-1 bg-surface-1 p-2 rounded border border-border-subtle">
                      <div className="text-content-secondary truncate line-through opacity-70" title={op.path_before || ''}>{op.path_before}</div>
                      <div className="text-state-success truncate" title={op.path_after || ''}>{op.path_after}</div>
                    </div>
                  ) : op.action === 'delete' ? (
                    <div className="text-sm font-mono text-state-danger truncate mt-1 bg-state-danger/5 p-2 rounded border border-state-danger/20" title={op.path_before || ''}>
                      {op.path_before}
                    </div>
                  ) : (
                    <div className="text-sm text-content-primary mt-1">
                      {op.detail || (
                        <span className="font-mono text-content-secondary truncate block" title={op.path_after || ''}>{op.path_after}</span>
                      )}
                    </div>
                  )}
                  {op.reverted && (
                    <div className="text-xs text-state-warning font-medium mt-1">
                      [Revertido]
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChevronRight(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
