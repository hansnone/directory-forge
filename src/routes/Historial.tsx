import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { History, ExternalLink } from 'lucide-react';

interface OperationLog {
  id: number;
  batch_id: string;
  action: string;
  path_before: string | null;
  path_after: string | null;
  detail: string | null;
  created_at: string;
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

  const meta = (action: string) => ACTION_LABELS[action] ?? ACTION_LABELS.default;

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
        <button onClick={fetchLogs} className="text-sm text-accent-primary hover:underline">Actualizar</button>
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
              {logs.map(log => (
                <tr key={log.id} className="hover:bg-surface-2/50 transition-colors">
                  <td className={`px-4 py-2.5 font-medium ${meta(log.action).color}`}>
                    {meta(log.action).label}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-content-secondary truncate max-w-xs" title={log.path_after ?? log.path_before ?? ''}>
                    {log.path_after ?? log.path_before ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-content-secondary text-xs">{log.detail ?? '—'}</td>
                  <td className="px-4 py-2.5 text-content-secondary text-xs">{log.created_at.replace('T', ' ').slice(0, 19)}</td>
                  <td className="px-4 py-2.5">
                    {(log.path_after ?? log.path_before) && (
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
