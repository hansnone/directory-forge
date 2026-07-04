import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  FolderOpen, Clock, LayoutTemplate, Plus, Trash2, ExternalLink,
  ChevronRight, Search, BarChart2, CalendarPlus, Copy, CheckCircle2,
  AlertTriangle, XCircle
} from 'lucide-react';

interface RecentProject {
  id: number;
  project_path: string;
  category: string | null;
  subcategory: string | null;
  last_opened_at: string;
}

interface Template {
  id: number;
  name: string;
  folders: string[];
}

interface SearchResult {
  category: string;
  subcategory: string;
  project: string;
  path: string;
}

interface FolderCount { name: string; count: number }
interface ProjectStatus {
  name: string;
  path: string;
  subfolders: FolderCount[];
  has_raw: boolean;
  has_exp: boolean;
  needs_attention: boolean;
}

type Tab = 'recientes' | 'plantillas' | 'buscar' | 'estado' | 'hoy' | 'duplicar';



const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'recientes', label: 'Recientes', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'plantillas', label: 'Plantillas', icon: <LayoutTemplate className="w-3.5 h-3.5" /> },
  { id: 'buscar', label: 'Buscar', icon: <Search className="w-3.5 h-3.5" /> },
  { id: 'estado', label: 'Estado', icon: <BarChart2 className="w-3.5 h-3.5" /> },
  { id: 'hoy', label: 'Sesión Hoy', icon: <CalendarPlus className="w-3.5 h-3.5" /> },
  { id: 'duplicar', label: 'Duplicar', icon: <Copy className="w-3.5 h-3.5" /> },
];

export function Herramientas() {
  const [tab, setTab] = useState<Tab>('recientes');
  const openPath = (path: string) => invoke('open_path', { path }).catch(console.error);

  // ── RECIENTES ──────────────────────────────────────────────────────────────
  const [recents, setRecents] = useState<RecentProject[]>([]);
  const [recentsLoading, setRecentsLoading] = useState(false);

  const fetchRecents = async () => {
    setRecentsLoading(true);
    try { setRecents(await invoke<RecentProject[]>('get_recent_projects', { limit: 10 })); }
    catch (e) { console.error(e); }
    finally { setRecentsLoading(false); }
  };
  useEffect(() => { if (tab === 'recientes') fetchRecents(); }, [tab]);

  // ── PLANTILLAS ─────────────────────────────────────────────────────────────
  const [templates, setTemplates] = useState<Template[]>([]);
  const [newName, setNewName] = useState('');
  const [newFolders, setNewFolders] = useState('');
  const [saveError, setSaveError] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchTemplates = async () => {
    try { setTemplates(await invoke<Template[]>('list_templates')); }
    catch (e) { console.error(e); }
  };
  useEffect(() => { if (tab === 'plantillas') fetchTemplates(); }, [tab]);



  const handleSaveTemplate = async () => {
    setSaveError('');
    const folders = newFolders.split('\n').map(s => s.trim()).filter(Boolean);
    try {
      await invoke('save_custom_template', { name: newName.trim(), folders });
      setNewName(''); setNewFolders('');
      fetchTemplates();
    } catch (e: any) { setSaveError(e.toString()); }
  };

  const handleDeleteTemplate = async (id: number) => {
    try { await invoke('delete_custom_template', { id }); fetchTemplates(); }
    catch (e) { console.error(e); }
  };

  // ── BUSCAR ─────────────────────────────────────────────────────────────────
  const [searchBase, setSearchBase] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  const handleSearch = async () => {
    if (!searchBase || !searchQuery.trim()) return;
    setSearchLoading(true); setSearchError(''); setSearchResults([]);
    try {
      const results = await invoke<SearchResult[]>('search_projects', {
        basePath: searchBase, query: searchQuery.trim()
      });
      setSearchResults(results);
    } catch (e: any) { setSearchError(e.toString()); }
    finally { setSearchLoading(false); }
  };

  const handleSelectSearchBase = async () => {
    const sel = await open({ directory: true, multiple: false });
    if (sel && !Array.isArray(sel)) setSearchBase(sel);
  };

  // ── ESTADO ─────────────────────────────────────────────────────────────────
  const [statusBase, setStatusBase] = useState('');
  const [statuses, setStatuses] = useState<ProjectStatus[]>([]);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  const handleGetStatus = async () => {
    if (!statusBase) return;
    setStatusLoading(true); setStatusError(''); setStatuses([]);
    try {
      setStatuses(await invoke<ProjectStatus[]>('get_project_status', { basePath: statusBase }));
    } catch (e: any) { setStatusError(e.toString()); }
    finally { setStatusLoading(false); }
  };

  const handleSelectStatusBase = async () => {
    const sel = await open({ directory: true, multiple: false });
    if (sel && !Array.isArray(sel)) { setStatusBase(sel); }
  };

  // ── SESIÓN HOY ─────────────────────────────────────────────────────────────
  const [sessionProject, setSessionProject] = useState('');
  const [sessionResult, setSessionResult] = useState('');
  const [sessionError, setSessionError] = useState('');

  const handleSelectProject = async () => {
    const sel = await open({ directory: true, multiple: false });
    if (sel && !Array.isArray(sel)) setSessionProject(sel);
  };

  const handleCreateSession = async () => {
    if (!sessionProject) return;
    setSessionError(''); setSessionResult('');
    try {
      const path = await invoke<string>('create_today_session', { projectPath: sessionProject });
      setSessionResult(path);
    } catch (e: any) { setSessionError(e.toString()); }
  };

  // ── DUPLICAR ───────────────────────────────────────────────────────────────
  const [dupSource, setDupSource] = useState('');
  const [dupDest, setDupDest] = useState('');
  const [dupResult, setDupResult] = useState('');
  const [dupError, setDupError] = useState('');
  const [dupLoading, setDupLoading] = useState(false);

  const handleSelectDupSource = async () => {
    const sel = await open({ directory: true, multiple: false });
    if (sel && !Array.isArray(sel)) setDupSource(sel);
  };

  const handleSelectDupDest = async () => {
    const sel = await open({ directory: true, multiple: false });
    if (sel && !Array.isArray(sel)) setDupDest(sel);
  };

  const handleDuplicate = async () => {
    if (!dupSource || !dupDest) return;
    setDupLoading(true); setDupError(''); setDupResult('');
    try {
      const count = await invoke<number>('duplicate_skeleton', { sourcePath: dupSource, destPath: dupDest });
      setDupResult(`Esqueleto duplicado: ${count} carpetas creadas en "${dupDest}".`);
    } catch (e: any) { setDupError(e.toString()); }
    finally { setDupLoading(false); }
  };

  // ── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-content-primary mb-1">Herramientas</h1>
        <p className="text-content-secondary text-sm">Utilidades de productividad para tu flujo de post-producción.</p>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 bg-surface-1 border border-border-subtle rounded-lg p-1 mb-8">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-accent-primary text-white' : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* ── RECIENTES ── */}
      {tab === 'recientes' && (
        recentsLoading ? <div className="text-center py-12 text-content-secondary animate-pulse">Cargando...</div>
        : recents.length === 0 ? (
          <div className="text-center py-12 text-content-secondary">
            <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>Aún no has creado ningún proyecto.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {recents.map(r => {
              const name = r.project_path.split(/[\\/]/).pop() ?? r.project_path;
              return (
                <div key={r.id} className="flex items-center justify-between bg-surface-1 border border-border-subtle rounded-lg px-4 py-3 hover:border-accent-primary/30 group transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <FolderOpen className="w-5 h-5 text-accent-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-content-primary truncate">{name}</p>
                      <p className="text-xs text-content-secondary font-mono truncate">{r.project_path}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-4">
                    <span className="text-xs text-content-secondary hidden group-hover:block">{r.last_opened_at.slice(0, 10)}</span>
                    <button onClick={() => openPath(r.project_path)} className="text-content-secondary hover:text-accent-primary transition-colors" title="Abrir">
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ── PLANTILLAS ── */}
      {tab === 'plantillas' && (
        <div className="space-y-6">
          <div className="space-y-2">
            {templates.map(t => (
              <div key={t.id} className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-surface-2/40 transition-colors"
                  onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
                >
                  <div className="flex items-center gap-3">
                    <LayoutTemplate className="w-4 h-4 text-accent-info" />
                    <span className="text-sm font-medium text-content-primary">{t.name}</span>
                    {t.id < 0 && <span className="text-xs px-1.5 py-0.5 rounded bg-surface-3 text-content-secondary">predeterminada</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {t.id >= 0 && (
                      <button onClick={(e) => { e.stopPropagation(); handleDeleteTemplate(t.id); }} className="p-1 text-content-secondary hover:text-state-danger transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <ChevronRight className={`w-4 h-4 text-content-secondary transition-transform ${expandedId === t.id ? 'rotate-90' : ''}`} />
                  </div>
                </button>
                {expandedId === t.id && (
                  <div className="border-t border-border-subtle bg-surface-2/30 px-4 py-3 flex flex-wrap gap-2">
                    {t.folders.map((f, i) => (
                      <span key={i} className="text-xs font-mono bg-surface-3 border border-border-subtle px-2 py-1 rounded text-content-secondary">{f}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-4">
            <h2 className="text-base font-semibold text-content-primary flex items-center gap-2"><Plus className="w-4 h-4" /> Nueva Plantilla</h2>
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Nombre</label>
              <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ej. Documental largo" className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Carpetas <span className="font-normal text-content-secondary">(una por línea)</span></label>
              <textarea value={newFolders} onChange={e => setNewFolders(e.target.value)} rows={4} placeholder={"01_Material_Bruto\n02_Proyecto_Edicion\n03_Clips\n04_Exportaciones"} className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm font-mono text-content-primary outline-none focus:border-accent-primary resize-none" />
            </div>
            {saveError && <p className="text-sm text-state-danger">{saveError}</p>}
            <div className="flex justify-end">
              <button onClick={handleSaveTemplate} className="bg-accent-primary hover:bg-accent-hover text-white px-5 py-2 rounded-md text-sm font-medium transition-colors">Guardar Plantilla</button>
            </div>
          </div>
        </div>
      )}

      {/* ── BUSCAR ── */}
      {tab === 'buscar' && (
        <div className="space-y-6">
          <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Carpeta base de búsqueda</label>
              <div className="flex gap-2">
                <input readOnly value={searchBase} placeholder="Selecciona la carpeta raíz..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none" />
                <button onClick={handleSelectSearchBase} className="bg-surface-2 hover:bg-surface-3 border border-border-subtle px-4 py-2 rounded-md text-sm text-content-primary transition-colors flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> Explorar
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Término de búsqueda</label>
              <div className="flex gap-2">
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()} placeholder="Nombre del proyecto o acrónimo..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary" />
                <button onClick={handleSearch} disabled={searchLoading} className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2">
                  <Search className="w-4 h-4" /> {searchLoading ? 'Buscando...' : 'Buscar'}
                </button>
              </div>
            </div>
          </div>

          {searchError && <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded text-sm">{searchError}</div>}

          {searchResults.length > 0 && (
            <div className="bg-surface-1 border border-border-subtle rounded-lg overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-surface-2 border-b border-border-subtle text-content-secondary">
                  <tr>
                    <th className="px-4 py-3 font-medium">Nombre</th>
                    <th className="px-4 py-3 font-medium">Ruta</th>
                    <th className="px-4 py-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {searchResults.map((r, i) => (
                    <tr key={i} className="hover:bg-surface-2/50 transition-colors">
                      <td className="px-4 py-2.5 font-medium text-content-primary">{r.project}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-content-secondary truncate max-w-sm">{r.path}</td>
                      <td className="px-4 py-2.5">
                        <button onClick={() => openPath(r.path)} className="text-content-secondary hover:text-accent-primary transition-colors"><ExternalLink className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {searchResults.length === 0 && !searchLoading && searchQuery && (
            <div className="text-center py-8 text-content-secondary text-sm">No se encontraron carpetas que coincidan con "{searchQuery}".</div>
          )}
        </div>
      )}

      {/* ── ESTADO ── */}
      {tab === 'estado' && (
        <div className="space-y-6">
          <div className="bg-surface-1 border border-border-subtle rounded-lg p-6">
            <div className="flex gap-2">
              <input readOnly value={statusBase} placeholder="Selecciona la carpeta raíz de proyectos..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none" />
              <button onClick={handleSelectStatusBase} className="bg-surface-2 hover:bg-surface-3 border border-border-subtle px-4 py-2 rounded-md text-sm text-content-primary transition-colors flex items-center gap-2">
                <FolderOpen className="w-4 h-4" /> Explorar
              </button>
              <button onClick={handleGetStatus} disabled={!statusBase || statusLoading} className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50">
                {statusLoading ? 'Analizando...' : 'Analizar'}
              </button>
            </div>
          </div>

          {statusError && <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded text-sm">{statusError}</div>}

          {statuses.length > 0 && (
            <div className="space-y-2">
              {statuses.map((s, i) => (
                <div key={i} className={`bg-surface-1 border rounded-lg px-4 py-3 ${s.needs_attention ? 'border-state-warning/30' : 'border-border-subtle'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {s.needs_attention
                        ? <AlertTriangle className="w-4 h-4 text-state-warning shrink-0" />
                        : s.has_exp ? <CheckCircle2 className="w-4 h-4 text-state-success shrink-0" />
                        : <XCircle className="w-4 h-4 text-content-secondary shrink-0" />
                      }
                      <span className="text-sm font-medium text-content-primary">{s.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex gap-2">
                        {s.subfolders.map((sf, j) => (
                          <span key={j} className={`text-xs font-mono px-2 py-0.5 rounded ${sf.count > 0 ? 'bg-surface-3 text-content-primary' : 'bg-surface-2 text-content-disabled'}`}>
                            {sf.name.split('_').slice(1).join('_') || sf.name}: {sf.count}
                          </span>
                        ))}
                      </div>
                      <button onClick={() => openPath(s.path)} className="text-content-secondary hover:text-accent-primary transition-colors ml-2">
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {s.needs_attention && (
                    <p className="text-xs text-state-warning mt-1 ml-7">⚠ Tiene material bruto pero sin exportaciones finales.</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SESIÓN HOY ── */}
      {tab === 'hoy' && (
        <div className="max-w-lg space-y-6">
          <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-content-primary mb-2">Carpeta del Proyecto</label>
              <p className="text-xs text-content-secondary mb-3">Crea una subcarpeta con la fecha de hoy dentro de <span className="font-mono">01_Material_Bruto</span> del proyecto seleccionado.</p>
              <div className="flex gap-2">
                <input readOnly value={sessionProject} placeholder="Selecciona el proyecto..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none" />
                <button onClick={handleSelectProject} className="bg-surface-2 hover:bg-surface-3 border border-border-subtle px-4 py-2 rounded-md text-sm text-content-primary transition-colors flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> Explorar
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button onClick={handleCreateSession} disabled={!sessionProject} className="bg-accent-primary hover:bg-accent-hover text-white px-5 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2">
                <CalendarPlus className="w-4 h-4" /> Crear Sesión de Hoy
              </button>
            </div>
          </div>

          {sessionError && <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded text-sm">{sessionError}</div>}
          {sessionResult && (
            <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Carpeta creada:</p>
                  <p className="text-xs font-mono mt-1 break-all">{sessionResult}</p>
                </div>
                <button onClick={() => openPath(sessionResult)} className="shrink-0 text-state-success hover:opacity-70 transition-opacity">
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── DUPLICAR ── */}
      {tab === 'duplicar' && (
        <div className="max-w-lg space-y-6">
          <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-4">
            <p className="text-sm text-content-secondary">Copia la estructura de carpetas de un proyecto (sin archivos) a una nueva ubicación.</p>
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Proyecto origen</label>
              <div className="flex gap-2">
                <input readOnly value={dupSource} placeholder="Carpeta a copiar..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none" />
                <button onClick={handleSelectDupSource} className="bg-surface-2 hover:bg-surface-3 border border-border-subtle px-4 py-2 rounded-md text-sm text-content-primary transition-colors flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> Explorar
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Destino (nueva carpeta)</label>
              <div className="flex gap-2">
                <input readOnly value={dupDest} placeholder="Carpeta destino (se creará)..." className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none" />
                <button onClick={handleSelectDupDest} className="bg-surface-2 hover:bg-surface-3 border border-border-subtle px-4 py-2 rounded-md text-sm text-content-primary transition-colors flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> Explorar
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button onClick={handleDuplicate} disabled={!dupSource || !dupDest || dupLoading} className="bg-accent-primary hover:bg-accent-hover text-white px-5 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2">
                <Copy className="w-4 h-4" /> {dupLoading ? 'Duplicando...' : 'Duplicar Esqueleto'}
              </button>
            </div>
          </div>

          {dupError && <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded text-sm">{dupError}</div>}
          {dupResult && (
            <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded-lg">
              <p className="text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{dupResult}</p>
              <button onClick={() => openPath(dupDest)} className="text-xs mt-2 text-state-success underline hover:opacity-70">Abrir destino en Explorador</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
