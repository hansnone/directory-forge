import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open, ask } from '@tauri-apps/plugin-dialog';
import { FolderSearch, AlertTriangle, ArrowRight, CheckCircle, FileX, Info } from 'lucide-react';
import { useSettingsStore } from '../store/settings';

interface ReorgAction {
  file_name: string;
  original_path: string;
  target_path: string;
  status: 'ready' | 'needs_review' | 'conflict';
  reason: string;
}

interface ReorgPlan {
  source_path: string;
  actions: ReorgAction[];
}

export default function Reorganizador() {
  const [sourcePath, setSourcePath] = useState('');
  const [plan, setPlan] = useState<ReorgPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const { settings, fetchSettings } = useSettingsStore();

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSelectFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
      });
      if (selected && !Array.isArray(selected)) {
        setSourcePath(selected);
        runReorgPlan(selected);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const runReorgPlan = async (path: string) => {
    if (!settings || !settings.active_workspace) {
      setError('Selecciona un Workspace activo en la barra superior antes de usar el reorganizador.');
      return;
    }
    
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const result: ReorgPlan = await invoke('plan_reorganization', { 
        sourcePath: path,
        workspaceRoot: settings.active_workspace 
      });
      setPlan(result);
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  const handleExecute = async () => {
    if (!plan) return;
    const readyActions = plan.actions.filter(a => a.status === 'ready');
    if (readyActions.length === 0) return;
    
    const confirm = await ask(`Se moverán/renombrarán ${readyActions.length} archivos. ¿Deseas continuar?`, {
      title: 'Confirmar Reorganización',
      kind: 'warning'
    });
    
    if (!confirm) return;
    
    setLoading(true);
    try {
      const result: { successful: number, failed: string[] } = await invoke('execute_reorganization', { plan });
      if (result.failed.length > 0) {
        setError(`Fallaron ${result.failed.length} operaciones. Revisa el registro.`);
      }
      setSuccess(`Se reorganizaron ${result.successful} archivos exitosamente.`);
      runReorgPlan(sourcePath); // rescan
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'ready': return 'bg-state-success/20 text-state-success border-state-success/30';
      case 'needs_review': return 'bg-state-warning/20 text-state-warning border-state-warning/30';
      case 'conflict': return 'bg-state-danger/20 text-state-danger border-state-danger/30';
      default: return 'bg-surface-2 text-content-secondary';
    }
  };

  const getStatusIcon = (status: string) => {
    switch(status) {
      case 'ready': return <CheckCircle className="w-4 h-4" />;
      case 'needs_review': return <AlertTriangle className="w-4 h-4" />;
      case 'conflict': return <FileX className="w-4 h-4" />;
      default: return <Info className="w-4 h-4" />;
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-8 text-content-primary">
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold mb-2">Reorganizador Masivo</h1>
          <p className="text-content-secondary text-sm">Escanea una carpeta desordenada (ej. Descargas) y mueve los archivos a su proyecto correspondiente basándose en su nomenclatura.</p>
        </div>
        
        <button 
          onClick={handleSelectFolder}
          className="bg-accent-primary hover:bg-accent-hover text-white px-5 py-2.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
        >
          <FolderSearch className="w-4 h-4" />
          Seleccionar Carpeta Origen
        </button>
      </div>

      {sourcePath && (
        <div className="mb-6 bg-surface-1 border border-border-subtle rounded-md px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-mono text-content-secondary truncate max-w-2xl">{sourcePath}</span>
          <button onClick={() => runReorgPlan(sourcePath)} className="text-sm text-accent-primary hover:underline">Re-escanear</button>
        </div>
      )}

      {loading && (
        <div className="text-center py-12 text-content-secondary animate-pulse">
          Analizando archivos y destinos...
        </div>
      )}

      {error && (
        <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md mb-6 flex gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {success && (
        <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded-md mb-6 flex gap-3">
          <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
          {success}
        </div>
      )}

      {plan && !loading && plan.actions.length === 0 && (
        <div className="text-center py-12 text-content-secondary">
          No se encontraron archivos en este directorio.
        </div>
      )}

      {plan && !loading && plan.actions.length > 0 && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-surface-1 p-4 rounded-lg border border-border-subtle">
            <div className="flex gap-4">
              <div className="text-sm">
                <span className="text-content-secondary block">Listos</span>
                <span className="text-lg font-bold text-state-success">{plan.actions.filter(a => a.status === 'ready').length}</span>
              </div>
              <div className="text-sm">
                <span className="text-content-secondary block">Revisión</span>
                <span className="text-lg font-bold text-state-warning">{plan.actions.filter(a => a.status === 'needs_review').length}</span>
              </div>
              <div className="text-sm">
                <span className="text-content-secondary block">Conflictos</span>
                <span className="text-lg font-bold text-state-danger">{plan.actions.filter(a => a.status === 'conflict').length}</span>
              </div>
            </div>
            <button
              onClick={handleExecute}
              disabled={plan.actions.filter(a => a.status === 'ready').length === 0}
              className="bg-state-success hover:bg-green-600 text-white px-6 py-2 rounded-md font-medium disabled:opacity-50 transition-colors"
            >
              Ejecutar Operaciones Listas
            </button>
          </div>

          <div className="bg-surface-0 border border-border-subtle rounded-lg overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-1 border-b border-border-subtle text-content-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Archivo</th>
                  <th className="px-4 py-3 font-medium">Destino Propuesto</th>
                  <th className="px-4 py-3 font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {plan.actions.map((action, i) => (
                  <tr key={i} className="hover:bg-surface-1/50 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(action.status)}`}>
                        {getStatusIcon(action.status)}
                        {action.status === 'ready' ? 'Listo' : action.status === 'needs_review' ? 'Revisión' : 'Conflicto'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-content-primary">{action.file_name}</div>
                      <div className="text-xs text-content-secondary truncate max-w-xs" title={action.original_path}>{action.original_path}</div>
                    </td>
                    <td className="px-4 py-3">
                      {action.target_path ? (
                        <div className="flex items-center gap-2 text-content-secondary">
                          <ArrowRight className="w-4 h-4 text-accent-primary" />
                          <span className="font-mono truncate max-w-xs text-state-success" title={action.target_path}>{action.target_path}</span>
                        </div>
                      ) : (
                        <span className="text-content-secondary italic">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-content-secondary text-xs">
                      {action.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
