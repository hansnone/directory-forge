import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  Folder, FolderOpen, FileText, ChevronRight, ChevronUp,
  CheckCircle, AlertTriangle, Pencil, ExternalLink, RefreshCw, HardDrive
} from 'lucide-react';

interface DirItem { name: string; path: string }
interface FileItem {
  name: string;
  path: string;
  is_valid: boolean;
  proposed_name: string | null;
  confidence: string | null;
}
interface DirectoryListing {
  dirs: DirItem[];
  files: FileItem[];
  current_path: string;
}

export function Explorador() {
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Rename state
  const [renamingFile, setRenamingFile] = useState<FileItem | null>(null);
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState('');
  const [renameSuccess, setRenameSuccess] = useState('');

  const navigate = async (path: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await invoke<DirectoryListing>('list_directory', { path });
      setListing(data);
    } catch (e: any) {
      setError(e.toString());
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRoot = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (selected && !Array.isArray(selected)) {
      setHistory([]);
      navigate(selected);
    }
  };

  const enterDir = (dir: DirItem) => {
    if (listing) setHistory(h => [...h, listing.current_path]);
    navigate(dir.path);
  };

  const goBack = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory(h => h.slice(0, -1));
    navigate(prev);
  };

  const refresh = () => { if (listing) navigate(listing.current_path); };

  // Breadcrumbs from path
  const breadcrumbs = listing
    ? listing.current_path.replace(/\\/g, '/').split('/').filter(Boolean)
    : [];

  const startRename = (file: FileItem) => {
    setRenamingFile(file);
    setNewName(file.proposed_name ?? file.name);
    setRenameError('');
    setRenameSuccess('');
  };

  const handleRename = async () => {
    if (!renamingFile) return;
    setRenameError('');
    try {
      await invoke('rename_single_file', {
        oldPath: renamingFile.path,
        newName: newName.trim()
      });
      setRenameSuccess(`Renombrado a: ${newName.trim()}`);
      setRenamingFile(null);
      setTimeout(() => { setRenameSuccess(''); refresh(); }, 1200);
    } catch (e: any) {
      setRenameError(e.toString());
    }
  };

  const openInExplorer = (path: string) =>
    invoke('open_path', { path }).catch(console.error);

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border-subtle bg-surface-1 shrink-0">
        <button
          onClick={handleSelectRoot}
          className="flex items-center gap-2 bg-accent-primary hover:bg-accent-hover text-white px-3 py-1.5 rounded text-sm font-medium transition-colors"
        >
          <HardDrive className="w-4 h-4" />
          Abrir carpeta…
        </button>

        {listing && (
          <>
            <button
              onClick={goBack}
              disabled={history.length === 0}
              className="p-1.5 rounded text-content-secondary hover:text-content-primary disabled:opacity-30 transition-colors"
              title="Volver atrás"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button onClick={refresh} className="p-1.5 rounded text-content-secondary hover:text-content-primary transition-colors" title="Recargar">
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Breadcrumbs */}
            <div className="flex items-center gap-1 text-xs text-content-secondary font-mono overflow-x-auto ml-2">
              {breadcrumbs.map((crumb, i) => (
                <span key={i} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="w-3 h-3 opacity-40" />}
                  <span className={i === breadcrumbs.length - 1 ? 'text-content-primary' : ''}>{crumb}</span>
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Body */}
      {!listing ? (
        <div className="flex-1 flex flex-col items-center justify-center text-content-secondary">
          <FolderOpen className="w-16 h-16 mb-4 opacity-20" />
          <p className="text-base font-medium text-content-primary">Explorador de Archivos</p>
          <p className="text-sm mt-1">Selecciona una carpeta para navegar y gestionar archivos.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded text-sm">{error}</div>
          )}
          {renameSuccess && (
            <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {renameSuccess}
            </div>
          )}

          {/* Rename panel */}
          {renamingFile && (
            <div className="bg-surface-1 border border-accent-primary/30 rounded-lg p-5 space-y-3">
              <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
                <Pencil className="w-4 h-4 text-accent-primary" /> Renombrar archivo
              </h2>
              <p className="text-xs text-content-secondary font-mono">{renamingFile.name}</p>
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setRenamingFile(null); }}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm font-mono text-content-primary outline-none focus:border-accent-primary"
                autoFocus
              />
              {renamingFile.proposed_name && renamingFile.proposed_name !== newName && (
                <p className="text-xs text-content-secondary">
                  Sugerencia: <button onClick={() => setNewName(renamingFile.proposed_name!)} className="text-accent-primary hover:underline font-mono">{renamingFile.proposed_name}</button>
                </p>
              )}
              {renameError && <p className="text-xs text-state-danger">{renameError}</p>}
              <div className="flex gap-2">
                <button onClick={handleRename} className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-1.5 rounded text-sm font-medium transition-colors">
                  Aplicar
                </button>
                <button onClick={() => setRenamingFile(null)} className="text-content-secondary hover:text-content-primary border border-border-subtle px-4 py-1.5 rounded text-sm transition-colors">
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Subdirectories */}
          {listing.dirs.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-content-secondary uppercase tracking-wider mb-3">
                Carpetas ({listing.dirs.length})
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {listing.dirs.map(dir => (
                  <button
                    key={dir.path}
                    onDoubleClick={() => enterDir(dir)}
                    onClick={() => enterDir(dir)}
                    className="flex items-center gap-3 bg-surface-1 hover:bg-surface-2 border border-border-subtle rounded-lg px-4 py-2.5 text-left transition-colors group"
                  >
                    <Folder className="w-5 h-5 text-accent-primary shrink-0" />
                    <span className="text-sm text-content-primary truncate">{dir.name}</span>
                    <ExternalLink
                      className="w-3.5 h-3.5 ml-auto text-content-secondary opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      onClick={(e) => { e.stopPropagation(); openInExplorer(dir.path); }}
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Files */}
          {listing.files.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-content-secondary uppercase tracking-wider mb-3">
                Archivos ({listing.files.length})
                {' · '}
                <span className="text-state-success">{listing.files.filter(f => f.is_valid).length} OK</span>
                {' · '}
                <span className="text-state-warning">{listing.files.filter(f => !f.is_valid).length} revisar</span>
              </h2>

              <div className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-surface-2 border-b border-border-subtle text-content-secondary">
                    <tr>
                      <th className="px-4 py-2.5 font-medium w-6"></th>
                      <th className="px-4 py-2.5 font-medium">Archivo</th>
                      <th className="px-4 py-2.5 font-medium">Nombre propuesto</th>
                      <th className="px-4 py-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {listing.files.map((file) => (
                      <tr
                        key={file.path}
                        className={`transition-colors ${renamingFile?.path === file.path ? 'bg-accent-primary/5' : 'hover:bg-surface-2/50'}`}
                      >
                        <td className="px-4 py-2.5 text-center">
                          {file.is_valid
                            ? <CheckCircle className="w-4 h-4 text-state-success mx-auto" />
                            : <AlertTriangle className="w-4 h-4 text-state-warning mx-auto" />
                          }
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-content-secondary shrink-0" />
                            <span className={`font-mono text-xs truncate max-w-xs ${file.is_valid ? 'text-content-primary' : 'text-state-warning'}`} title={file.name}>
                              {file.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-state-success truncate max-w-xs" title={file.proposed_name ?? ''}>
                          {file.is_valid ? <span className="text-content-secondary italic">— correcto —</span> : (file.proposed_name ?? <span className="text-content-disabled italic">sin sugerencia</span>)}
                        </td>
                        <td className="px-4 py-2.5">
                          {!file.is_valid && (
                            <button
                              onClick={() => startRename(file)}
                              className="text-content-secondary hover:text-accent-primary transition-colors"
                              title="Renombrar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {listing.dirs.length === 0 && listing.files.length === 0 && (
            <div className="text-center py-12 text-content-secondary">
              <p>Esta carpeta está vacía.</p>
            </div>
          )}

          {loading && (
            <div className="text-center py-8 text-content-secondary animate-pulse">Cargando…</div>
          )}
        </div>
      )}
    </div>
  );
}
