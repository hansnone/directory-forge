import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { Folder, CheckCircle2, AlertCircle, LayoutTemplate } from 'lucide-react';
import { useSettingsStore } from '../store/settings';

interface ConfirmModal {
  visible: boolean;
  message: string;
  onConfirm: () => void;
}

interface Template {
  id: number;
  name: string;
  folders: string[];
}

export function CrearEstructura() {
  const { settings } = useSettingsStore();
  const [basePath, setBasePath] = useState<string>(settings?.active_workspace || '');
  // Valores vacíos — el backend asigna el número, nunca el usuario
  const [category, setCategory] = useState<string>('');
  const [subcategory, setSubcategory] = useState<string>('');
  const [projectName, setProjectName] = useState<string>('');
  const [acronym, setAcronym] = useState<string>('');
  const [acronymSuggestions, setAcronymSuggestions] = useState<string[]>([]);
  const [showAcronymPicker, setShowAcronymPicker] = useState(false);

  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [subcategoryOptions, setSubcategoryOptions] = useState<string[]>([]);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);

  const selectedTemplate = templates.find(t => t.id === selectedTemplateId) ?? null;

  const [confirmModal, setConfirmModal] = useState<ConfirmModal>({ visible: false, message: '', onConfirm: () => {} });

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string>('');

  const handleSelectFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
      });
      if (selected && !Array.isArray(selected)) {
        setBasePath(selected);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    invoke<Template[]>('list_templates')
      .then(t => {
        setTemplates(t);
        if (t.length > 0) setSelectedTemplateId(t[0].id);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (settings?.active_workspace && basePath !== settings.active_workspace) {
      setBasePath(settings.active_workspace);
    }
  }, [settings?.active_workspace]);

  useEffect(() => {
    if (projectName.length > 2) {
      const fetchSuggestions = async () => {
        try {
          // Obtener acrónimos ya en uso en la categoría actual para evitar colisiones
          let existingAcrs: string[] = [];
          if (basePath && category) {
            try {
              existingAcrs = await invoke<string[]>('get_used_acronyms', { basePath, categoryName: category });
            } catch (_) {}
          }
          const suggestions: string[] = await invoke('suggest_acronyms', {
            text: projectName,
            length: 5, // consistente con Python v4.1
            existing: existingAcrs
          });
          setAcronymSuggestions(suggestions);
          // No auto-rellenar: mostramos el picker para que el usuario elija
          if (suggestions.length > 0) {
            setShowAcronymPicker(true);
          }
        } catch (e) {
          console.error(e);
        }
      };
      const timeoutId = setTimeout(fetchSuggestions, 500);
      return () => clearTimeout(timeoutId);
    } else {
      setAcronymSuggestions([]);
      setShowAcronymPicker(false);
    }
  }, [projectName, basePath, category]);

  useEffect(() => {
    if (basePath) {
      invoke<string[]>('get_categories', { basePath })
        .then(cats => setCategoryOptions(cats))
        .catch(console.error);
    }
  }, [basePath]);

  useEffect(() => {
    if (basePath && category) {
      invoke<string[]>('get_subcategories', { basePath, categoryName: category })
        .then(subcats => setSubcategoryOptions(subcats))
        .catch(console.error);
    }
  }, [basePath, category]);

  const doCreate = async (categoryOverride?: string, subcategoryOverride?: string) => {
    setStatus('loading');
    try {
      const createdFolders: string[] = await invoke('create_project_structure', {
        basePath,
        categoryName: categoryOverride ?? category,
        subcategoryName: subcategoryOverride ?? subcategory,
        projectName,
        acronym: acronym || null,
        subfolders: selectedTemplate ? selectedTemplate.folders : null
      });
      setStatus('success');
      setMessage(`Se han creado ${createdFolders.length} carpetas exitosamente.`);
      setProjectName('');
      setAcronym('');
      setCategory('');
      setSubcategory('');
    } catch (err: any) {
      setStatus('error');
      setMessage(err.toString());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!basePath || !projectName || !category) {
      setStatus('error');
      setMessage('Por favor, selecciona una ruta base, categoría y nombre de proyecto.');
      return;
    }

    // Detectar si la categoría ya existe con nombre fuzzy-distinto
    const matchedCat = categoryOptions.find(
      opt => opt.toLowerCase().replace(/[_\s]/g, '') === category.toLowerCase().replace(/[_\s]/g, '')
        && opt !== category
    );
    // Detectar si la subcategoría ya existe con nombre fuzzy-distinto
    const matchedSubcat = subcategory && subcategoryOptions.find(
      opt => opt.toLowerCase().replace(/[_\s]/g, '') === subcategory.toLowerCase().replace(/[_\s]/g, '')
        && opt !== subcategory
    );

    if (matchedCat || matchedSubcat) {
      const msg = [];
      if (matchedCat) msg.push(`la categoría "${matchedCat}"`);
      if (matchedSubcat) msg.push(`la subcategoría "${matchedSubcat}"`);
      
      setConfirmModal({
        visible: true,
        message: `Ya existe ${msg.join(' y ')}. ¿Deseas reutilizar ${msg.length > 1 ? 'ambas' : 'la existente'} en lugar de crear una nueva?`,
        onConfirm: () => {
          if (matchedCat) setCategory(matchedCat);
          if (matchedSubcat) setSubcategory(matchedSubcat);
          setConfirmModal(m => ({ ...m, visible: false }));
          doCreate(matchedCat || category, matchedSubcat || subcategory);
        }
      });
      return;
    }
    doCreate();
  };

  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-content-primary mb-2">Crear Estructura de Proyecto</h1>
        <p className="text-content-secondary text-sm">Genera una nueva jerarquía de carpetas siguiendo las convenciones de Directory Forge.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-5">
          
          {/* Ruta Base */}
          <div>
            <label className="block text-sm font-medium text-content-primary mb-1.5">Carpeta Raíz del Disco</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                readOnly
                value={basePath}
                placeholder="Selecciona la ruta donde se guardará..."
                className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
              />
              <button 
                type="button"
                onClick={handleSelectFolder}
                className="bg-surface-2 hover:bg-surface-3 border border-border-subtle text-content-primary px-4 py-2 rounded-md transition-colors flex items-center gap-2 text-sm"
              >
                <Folder className="w-4 h-4" />
                Explorar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-5">
            {/* Categoría */}
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Categoría</label>
              <input 
                type="text"
                list="category-options"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Escribe o selecciona..."
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
              />
              <datalist id="category-options">
                {categoryOptions.map(cat => <option key={cat} value={cat} />)}
              </datalist>
            </div>

            {/* Subcategoría */}
            <div>
              <label className="block text-sm font-medium text-content-primary mb-1.5">Subcategoría</label>
              <input 
                type="text"
                list="subcategory-options"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Escribe o selecciona..."
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
              />
              <datalist id="subcategory-options">
                {subcategoryOptions.map(sub => <option key={sub} value={sub} />)}
              </datalist>
            </div>
          </div>

          <div className="w-full h-px bg-border-subtle my-2" />

          {/* Plantilla de subcarpetas */}
          <div>
            <label className="block text-sm font-medium text-content-primary mb-1.5 flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5" />
              Plantilla de Subcarpetas
            </label>
            <select
              value={selectedTemplateId ?? ''}
              onChange={e => setSelectedTemplateId(e.target.value === '' ? null : Number(e.target.value))}
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
            >
              <option value="">Por defecto (Material_Bruto, Proyecto_Edicion...)</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="w-full h-px bg-border-subtle my-2" />

          {/* Nombre del Proyecto */}
          <div>
            <label className="block text-sm font-medium text-content-primary mb-1.5">Nombre del Proyecto</label>
            <input 
              type="text" 
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Ej. Anuncio de Verano"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
            />
          </div>

          {/* Acrónimo */}
          <div>
            <label className="block text-sm font-medium text-content-primary mb-1.5">Acrónimo (máx. 5 caracteres)</label>
            <div className="flex items-center gap-3 flex-wrap">
              <input 
                type="text" 
                value={acronym}
                onChange={(e) => {
                  setAcronym(e.target.value.toUpperCase());
                  setShowAcronymPicker(false);
                }}
                maxLength={5}
                placeholder="Ej. ADVER"
                className="w-32 bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary uppercase font-mono tracking-widest"
              />
              {/* Picker de sugerencias — como el diálogo de Python */}
              {showAcronymPicker && acronymSuggestions.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-content-secondary">Sugerencias:</span>
                  {acronymSuggestions.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => { setAcronym(s); setShowAcronymPicker(false); }}
                      className="font-mono text-xs px-2.5 py-1 rounded border border-accent-primary/40 text-accent-primary hover:bg-accent-primary hover:text-white transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {status === 'success' && (
          <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded-md flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <span className="text-sm">{message}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span className="text-sm">{message}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button 
            type="submit"
            disabled={status === 'loading'}
            className="bg-accent-primary hover:bg-accent-hover text-white px-6 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {status === 'loading' ? 'Creando...' : 'Crear Estructura'}
          </button>
        </div>
      </form>

      {/* Modal de confirmación de categoría existente */}
      {confirmModal.visible && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-surface-2 border border-border-strong rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl">
            <h3 className="text-base font-semibold text-content-primary mb-3">Categoría Existente Detectada</h3>
            <p className="text-sm text-content-secondary mb-6">{confirmModal.message}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmModal(m => ({ ...m, visible: false }))}
                className="px-4 py-2 text-sm text-content-secondary border border-border-subtle rounded-md hover:bg-surface-3 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 text-sm bg-accent-primary hover:bg-accent-hover text-white rounded-md transition-colors"
              >
                Usar existente
              </button>
              <button
                onClick={() => { setConfirmModal(m => ({ ...m, visible: false })); doCreate(); }}
                className="px-4 py-2 text-sm bg-surface-3 hover:bg-surface-3/80 border border-border-subtle text-content-primary rounded-md transition-colors"
              >
                Crear nueva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
