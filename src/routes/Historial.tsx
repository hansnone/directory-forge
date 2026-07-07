import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { History, ExternalLink, Undo2, Download, Search } from 'lucide-react';
import { ask, save } from '@tauri-apps/plugin-dialog';
import toast from 'react-hot-toast';

interface OperationLog {
  id: number;
  batch_id: string;
  action: string;
  path_before: string | null;
  path_after: string | null;
  detail: string | null;
  created_at: string;
  reverted: boolean;
}

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  create_structure: { label: 'Crear estructura', color: 'text-accent-info' },
  rename: { label: 'Renombrar', color: 'text-state-warning' },
  default: { label: 'Operación', color: 'text-content-secondary' },
};

export function Historial() {
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await invoke<OperationLog[]>('get_operations_log', { limit: 150 });
      setLogs(data);
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, []);

  const openPath = (path: string) => invoke('open_path', { path }).catch(console.error);
  
  const handleRevert = async (id: number, action: string) => {
    let msg = `¿Estás seguro de que quieres deshacer el renombrado?\nEl archivo volverá a su nombre original.`;
    let title = 'Deshacer Renombrado';
    if (action === 'create_structure') {
        msg = `¿Estás seguro de que quieres deshacer la creación de estructura?\nSe eliminará la carpeta (solo si está vacía).`;
        title = 'Eliminar Estructura';
    }
    const confirm = await ask(msg, {
      title,
      kind: 'warning'
    });
    
    if (!confirm) return;
    
    setLoading(true);
    try {
      await invoke('revert_operation', { id });
      await fetchLogs();
    } catch (e: any) {
      setError(`Error al revertir: ${e.toString()}`);
      setLoading(false);
    }
  };

  const handleRevertBatch = async (batchId: string) => {
    const confirm = await ask(`¿Estás seguro de que quieres deshacer TODO el lote de operaciones de renombrado?`, {
      title: 'Deshacer Lote Completo',
      kind: 'warning'
    });
    
    if (!confirm) return;
    
    setLoading(true);
    try {
      const res: any = await invoke('revert_batch_operation', { batchId });
      if (res.failed && res.failed.length > 0) {
        setError(`Lote revertido parcialmente. Fallaron ${res.failed.length} archivos.`);
      }
      await fetchLogs();
    } catch (e: any) {
      setError(`Error al revertir lote: ${e.toString()}`);
      setLoading(false);
    }
  };

  const meta = (action: string) => ACTION_LABELS[action] ?? ACTION_LABELS.default;

  const batchCounts = logs.reduce((acc, log) => {
    if (log.action === 'rename' && !log.reverted) {
      acc[log.batch_id] = (acc[log.batch_id] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  const handleExportCsv = async () => {
    try {
      const targetPath = await save({
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        defaultPath: 'historial_directory_forge.csv'
      });
      if (!targetPath) return;

      setLoading(true);
      await invoke('export_history_csv', { targetPath });
      toast.success('Historial exportado correctamente a ' + targetPath);
    } catch (e: any) {
      setError(`Error al exportar a CSV: ${e.toString()}`);
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = logs.filter(log => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const actionLabel = meta(log.action).label.toLowerCase();
    const pathAfter = (log.path_after || '').toLowerCase();
    const pathBefore = (log.path_before || '').toLowerCase();
    const detail = (log.detail || '').toLowerCase();
    
    return actionLabel.includes(query) || pathAfter.includes(query) || pathBefore.includes(query) || detail.includes(query);
  });

  return (
    <div className="max-w-5xl mx-auto p-8">
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-content-primary mb-2 flex items-center gap-3">
            <History className="w-6 h-6 text-accent-info" />
            Historial de Operaciones
          </h1>
          <p className="text-content-secondary text-sm">Registro de todas las acciones realizadas por Directory Forge.</p>
        </div>
        <div className="flex gap-4 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-content-secondary absolute left-3 top-1/2 transform -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Buscar en historial..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-sm bg-surface-1 border border-border-subtle rounded-md text-content-primary focus:outline-none focus:border-accent-primary transition-colors w-64"
            />
          </div>
          <button onClick={handleExportCsv} className="flex items-center gap-2 text-sm bg-surface-1 hover:bg-surface-2 border border-border-subtle px-3 py-1.5 rounded-md transition-colors">
            <Download className="w-4 h-4" /> Exportar a CSV
          </button>
          <button onClick={fetchLogs} className="text-sm text-accent-primary hover:underline">Actualizar</button>
        </div>
      </div>

      {error && (
        <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md mb-6 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="text-center py-16 text-content-secondary animate-pulse">Cargando historial...</div>
      ) : logs.length === 0 ? (
        <div className="text-center py-16 text-content-secondary">
          <History className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>Aún no hay operaciones registradas.</p>
          <p className="text-xs mt-1 opacity-60">Crea tu primera estructura de proyecto para empezar.</p>
        </div>
      ) : (
        <div className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-surface-2 border-b border-border-subtle text-content-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Acción</th>
                <th className="px-4 py-3 font-medium">Ruta destino</th>
                <th className="px-4 py-3 font-medium">Detalle</th>
                <th className="px-4 py-3 font-medium w-44">Fecha</th>
                <th className="px-4 py-3 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredLogs.map(log => (
                <tr key={log.id} className={`hover:bg-surface-2/50 transition-colors ${log.reverted ? 'opacity-50' : ''}`}>
                  <td className={`px-4 py-2.5 font-medium ${meta(log.action).color}`}>
                    {meta(log.action).label}
                    {log.reverted && <span className="ml-2 text-[10px] bg-border-strong text-content-primary px-1.5 py-0.5 rounded uppercase font-bold tracking-wider">Revertido</span>}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-content-secondary truncate max-w-xs" title={log.path_after ?? log.path_before ?? ''}>
                    {log.reverted ? <span className="line-through">{log.path_after ?? log.path_before ?? '—'}</span> : (log.path_after ?? log.path_before ?? '—')}
                  </td>
                  <td className="px-4 py-2.5 text-content-secondary text-xs">{log.detail ?? '—'}</td>
                  <td className="px-4 py-2.5 text-content-secondary text-xs">{log.created_at.replace('T', ' ').slice(0, 19)}</td>
                  <td className="px-4 py-2.5 flex items-center justify-end gap-2">
                    {log.action === 'rename' && !log.reverted && batchCounts[log.batch_id] > 1 && (
                      <button
                        onClick={() => handleRevertBatch(log.batch_id)}
                        className="text-xs font-medium text-state-warning hover:underline bg-state-warning/10 px-2 py-0.5 rounded transition-colors whitespace-nowrap"
                        title="Deshacer todos los renombres de este lote"
                      >
                        Lote ({batchCounts[log.batch_id]})
                      </button>
                    )}
                    {(log.action === 'rename' || log.action === 'create_structure') && !log.reverted && (
                      <button
                        onClick={() => handleRevert(log.id, log.action)}
                        className="text-content-secondary hover:text-state-warning transition-colors"
                        title={log.action === 'create_structure' ? "Eliminar estructura (si está vacía)" : "Deshacer solo este renombrado"}
                      >
                        <Undo2 className="w-4 h-4" />
                      </button>
                    )}
                    {(log.path_after ?? log.path_before) && !log.reverted && (
                      <button
                        onClick={() => openPath(log.path_after ?? log.path_before ?? '')}
                        className="text-content-secondary hover:text-accent-primary transition-colors"
                        title="Abrir en Explorador"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
