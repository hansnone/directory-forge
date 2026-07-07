import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open, ask, save } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';
import { FolderSearch, AlertTriangle, CheckCircle, FileX, ExternalLink, Wand2, Info, Download } from 'lucide-react';
import { NameGeneratorModal } from '../components/NameGeneratorModal';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';

interface AuditResult {
  file_name: string;
  path: string;
  is_valid: boolean;
  proposed_name: string | null;
  confidence: string | null;
}

export function Auditoria() {
  const { auditoriaFolderPath: folderPath, setAuditoriaFolderPath, auditoriaResults: results, setAuditoriaResults } = useAppStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeFileForModal, setActiveFileForModal] = useState<{path: string, ext: string} | null>(null);

  const [renameFailures, setRenameFailures] = useState<string[]>([]);

  const handleSelectFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
      });
      if (selected && !Array.isArray(selected)) {
        setAuditoriaFolderPath(selected);
        runAudit(selected);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const runAudit = async (path: string) => {
    setLoading(true);
    setError('');
    try {
      const res: AuditResult[] = await invoke('audit_directory', { path });
      setAuditoriaResults(res);
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  const handleRename = async () => {
    const renames = invalidFiles
      .filter(f => f.proposed_name)
      .map(f => [f.path, f.proposed_name]);
      
    if (renames.length === 0) return;
    
    const confirm = await ask(`¿Estás seguro de que quieres renombrar ${renames.length} archivo(s)?\nEsta acción no se puede deshacer de forma sencilla.`, {
      title: 'Confirmar Renombrado Masivo',
      kind: 'warning'
    });
    
    if (!confirm) return;
    
    setLoading(true);
    setRenameFailures([]);
    const pathToScan = folderPath;
    
    try {
      const result: { successful: number, failed: string[] } = await invoke('execute_batch_rename', { renames });
      setError('');
      if (result.failed.length > 0) {
        setRenameFailures(result.failed);
      } else {
        toast.success(`Se renombraron ${result.successful} archivos exitosamente.`);
      }
      runAudit(pathToScan); // re-scan with the captured path
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  const invalidFiles = results.filter(r => !r.is_valid);
  const validFiles = results.filter(r => r.is_valid);

  const openFile = (path: string) => {
    const idx = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
    const dir = idx >= 0 ? path.substring(0, idx) : path;
    invoke('open_path', { path: dir }).catch(console.error);
  };

  const openGeneratorForFile = (path: string, fileName: string) => {
    const extMatch = fileName.match(/\.([^\.]+)$/);
    setActiveFileForModal({ path, ext: extMatch ? extMatch[1] : '' });
    setIsModalOpen(true);
  };

  const handleModalApply = (generatedName: string) => {
    if (!activeFileForModal) return;
    setAuditoriaResults(prev => prev.map(r => 
      r.path === activeFileForModal.path 
        ? { ...r, proposed_name: generatedName, confidence: 'alta' } 
        : r
    ));
  };

  const handleExportCSV = async () => {
    if (results.length === 0) return;
    try {
      const savePath = await save({
        filters: [{ name: 'CSV', extensions: ['csv'] }],
        defaultPath: 'auditoria_resultados.csv',
      });
      if (!savePath) return;

      const header = ['Archivo', 'Ruta', 'Estado', 'Nombre Sugerido', 'Confianza'].join(',');
      const rows = results.map(r => {
        const estado = r.is_valid ? 'Correcto' : 'Inválido';
        const sugerido = r.proposed_name || '';
        const conf = r.confidence || '';
        return `"${r.file_name}","${r.path}","${estado}","${sugerido}","${conf}"`;
      });
      const csvContent = [header, ...rows].join('\n');
      
      await writeTextFile(savePath, csvContent);
      toast.success('Exportación completada exitosamente.');
    } catch (e: any) {
      setError('Error al exportar CSV: ' + e.toString());
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-8">
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-content-primary mb-2">Auditoría de Directorio</h1>
          <p className="text-content-secondary text-sm">Escanea una carpeta para encontrar archivos que no cumplen con la convención de nombres.</p>
        </div>
        
        <div className="flex gap-2">
          {results.length > 0 && (
            <button 
              onClick={handleExportCSV}
              className="bg-surface-2 hover:bg-surface-3 text-content-primary border border-border-subtle px-4 py-2.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Exportar CSV
            </button>
          )}
          <button 
            onClick={handleSelectFolder}
            className="bg-accent-primary hover:bg-accent-hover text-white px-5 py-2.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
          >
            <FolderSearch className="w-4 h-4" />
            Seleccionar Carpeta
          </button>
        </div>
      </div>

      {folderPath && (
        <div className="mb-6 bg-surface-1 border border-border-subtle rounded-md px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-mono text-content-secondary truncate max-w-2xl">{folderPath}</span>
          <button onClick={() => runAudit(folderPath)} className="text-sm text-accent-primary hover:underline">Re-escanear</button>
        </div>
      )}

      {loading && (
        <div className="text-center py-12 text-content-secondary animate-pulse">
          Escaneando archivos...
        </div>
      )}

      {error && (
        <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md mb-6 flex gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          {error}
        </div>
      )}
      
      {renameFailures.length > 0 && (
        <div className="bg-state-warning/10 border border-state-warning/20 text-state-warning px-4 py-3 rounded-md mb-6">
          <div className="flex gap-3 mb-2 font-medium">
            <Info className="w-5 h-5 shrink-0" />
            No se pudieron renombrar algunos archivos (pueden estar en uso o hubo colisiones):
          </div>
          <ul className="list-disc pl-9 text-sm space-y-1">
            {renameFailures.map((p, i) => (
              <li key={i} className="font-mono truncate">{p}</li>
            ))}
          </ul>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="space-y-8">
          {/* Invalid Files Section */}
          <section>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-medium text-state-warning flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                Requieren Atención ({invalidFiles.length})
              </h2>
              {invalidFiles.length > 0 && invalidFiles.some(f => f.proposed_name) && (
                <button
                  onClick={handleRename}
                  className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-1.5 rounded text-sm font-medium transition-colors"
                >
                  Aplicar Renombrado
                </button>
              )}
            </div>
            
            {invalidFiles.length === 0 ? (
              <div className="bg-surface-1 border border-border-subtle rounded-lg p-8 text-center text-content-secondary flex flex-col items-center">
                <CheckCircle className="w-10 h-10 text-state-success mb-3 opacity-50" />
                ¡Excelente! No se encontraron archivos con nombres incorrectos.
              </div>
            ) : (
              <div className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-2 border-b border-border-subtle text-content-secondary">
                    <tr>
                      <th className="px-4 py-3 font-medium">Archivo Original</th>
                      <th className="px-4 py-3 font-medium">Nombre Propuesto</th>
                      <th className="px-4 py-3 font-medium w-24">Confianza</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {invalidFiles.map((file, i) => (
                      <tr key={i} className="hover:bg-surface-2/50 transition-colors">
                        <td className="px-4 py-3 font-mono text-state-danger truncate max-w-xs" title={file.file_name}>
                          {file.file_name}
                        </td>
                        <td className="px-4 py-3 font-mono text-state-success truncate max-w-xs" title={file.proposed_name || ''}>
                          {file.proposed_name || <span className="text-content-disabled italic">Sin sugerencia</span>}
                        </td>
                        <td className="px-4 py-3">
                          {file.confidence === 'alta' && <span className="px-2 py-0.5 rounded text-xs bg-state-success/10 text-state-success">Alta</span>}
                          {file.confidence === 'media' && <span className="px-2 py-0.5 rounded text-xs bg-state-warning/10 text-state-warning">Media</span>}
                          {file.confidence === 'baja' && <span className="px-2 py-0.5 rounded text-xs bg-state-danger/10 text-state-danger">Baja</span>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button onClick={() => openGeneratorForFile(file.path, file.file_name)} title="Generar nombre personalizado" className="text-content-secondary hover:text-accent-primary transition-colors">
                              <Wand2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => openFile(file.path)} title="Abrir carpeta" className="text-content-secondary hover:text-accent-primary transition-colors">
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Valid Files Section */}
          <section>
            <h2 className="text-lg font-medium text-state-success flex items-center gap-2 mb-4">
              <CheckCircle className="w-5 h-5" />
              Archivos Correctos ({validFiles.length})
            </h2>
            
            <div className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-border-subtle">
                    {validFiles.length === 0 ? (
                      <tr>
                        <td className="px-4 py-6 text-center text-content-secondary">No hay archivos válidos en este directorio.</td>
                      </tr>
                    ) : (
                      validFiles.map((file, i) => (
                        <tr key={i} className="hover:bg-surface-2/50">
                          <td className="px-4 py-2 font-mono text-content-secondary truncate">
                            {file.file_name}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {!loading && results.length === 0 && !error && folderPath && (
        <div className="text-center py-12 text-content-secondary flex flex-col items-center">
          <FileX className="w-12 h-12 mb-3 opacity-20" />
          No se encontraron archivos en este directorio.
        </div>
      )}

      <NameGeneratorModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onApply={handleModalApply}
        initialExtension={activeFileForModal?.ext}
      />
    </div>
  );
}
