import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useSettingsStore } from '../store/settings';
import { Trash2, Plus, Save } from 'lucide-react';
import toast from 'react-hot-toast';

export interface Template {
  id: number;
  name: string;
  folders: string[];
}

export default function Configuracion() {
  const { settings, loading, error, fetchSettings, updateSettings } = useSettingsStore();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Form for new nomenclature type
  const [newType, setNewType] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Form for new template
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateFolders, setNewTemplateFolders] = useState('01_Material_Bruto, 02_Proyecto_Edicion, 03_Clips, 04_Exportaciones');

  const fetchTemplatesData = async () => {
    setLoadingTemplates(true);
    try {
      const data = await invoke<Template[]>('list_templates');
      setTemplates(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingTemplates(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchTemplatesData();
  }, [fetchSettings]);

  if (loading && !settings) {
    return <div className="p-8 text-content-primary">Cargando configuración...</div>;
  }

  if (error) {
    return <div className="p-8 text-state-danger">Error: {error}</div>;
  }

  if (!settings) {
    return null;
  }

  const handleThemeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateSettings({ ...settings, theme: e.target.value });
  };

  const handleAddType = () => {
    if (!newType.trim() || !newDesc.trim()) return;
    const typeKey = newType.trim().toUpperCase();
    if (settings.valid_types.includes(typeKey)) return;
    
    const newSettings = {
      ...settings,
      valid_types: [...settings.valid_types, typeKey],
      type_descriptions: { ...settings.type_descriptions, [typeKey]: newDesc.trim() }
    };
    updateSettings(newSettings);
    setNewType('');
    setNewDesc('');
  };

  const handleRemoveType = (typeToRemove: string) => {
    if (settings.valid_types.length <= 1) return; // Must keep at least one
    const newTypes = settings.valid_types.filter(t => t !== typeToRemove);
    const newDescs = { ...settings.type_descriptions };
    delete newDescs[typeToRemove];
    updateSettings({ ...settings, valid_types: newTypes, type_descriptions: newDescs });
  };

  const handleAddTemplate = async () => {
    if (!newTemplateName.trim() || !newTemplateFolders.trim()) return;
    const foldersList = newTemplateFolders.split(',').map(s => s.trim()).filter(s => s);
    try {
      await invoke('save_custom_template', { name: newTemplateName.trim(), folders: foldersList });
      setNewTemplateName('');
      setNewTemplateFolders('01_Material_Bruto, 02_Proyecto_Edicion, 03_Clips, 04_Exportaciones');
      fetchTemplatesData();
    } catch (e) {
      toast.error("Error guardando plantilla: " + e);
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    if (id < 0) {
      toast.error("No puedes borrar una plantilla predeterminada del sistema.");
      return;
    }
    try {
      await invoke('delete_custom_template', { id });
      fetchTemplatesData();
    } catch (e) {
      toast.error("Error eliminando plantilla: " + e);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto text-content-primary">
      <h1 className="text-3xl font-bold mb-8 text-content-primary">Configuración</h1>
      
      <div className="bg-surface-0 border border-border-subtle rounded-lg p-6 mb-8">
        <h2 className="text-xl font-semibold mb-4 text-content-primary">Apariencia</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium text-content-primary">Tema de la aplicación</p>
            <p className="text-sm text-content-secondary">Selecciona el modo de color</p>
          </div>
          <select 
            value={settings.theme} 
            onChange={handleThemeChange}
            className="bg-surface-1 border border-border-subtle text-content-primary rounded-md px-3 py-2"
          >
            <option value="system">Sistema</option>
            <option value="dark">Oscuro</option>
            <option value="light">Claro</option>
          </select>
        </div>
      </div>

      <div className="bg-surface-0 border border-border-subtle rounded-lg p-6 mb-8">
        <h2 className="text-xl font-semibold mb-4 text-content-primary">Plantillas de Estructura</h2>
        <p className="text-content-secondary mb-4 text-sm">
          Define plantillas de carpetas para usar al crear nuevos proyectos.
        </p>
        
        <div className="flex flex-col gap-3 mb-6 bg-surface-1 p-4 rounded-md border border-border-subtle">
          <input
            type="text"
            placeholder="Nombre de la Plantilla (ej. Básico, Completo)"
            value={newTemplateName}
            onChange={(e) => setNewTemplateName(e.target.value)}
            className="bg-surface-2 border border-border-subtle text-content-primary rounded-md px-3 py-2 w-full"
          />
          <input
            type="text"
            placeholder="Carpetas separadas por coma (ej. 01_Video, 02_Audio)"
            value={newTemplateFolders}
            onChange={(e) => setNewTemplateFolders(e.target.value)}
            className="bg-surface-2 border border-border-subtle text-content-primary rounded-md px-3 py-2 w-full"
          />
          <button
            onClick={handleAddTemplate}
            disabled={!newTemplateName || !newTemplateFolders}
            className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-2 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-2 self-end mt-2"
          >
            <Save className="w-4 h-4" />
            Guardar Plantilla
          </button>
        </div>

        <div className="space-y-3">
          {loadingTemplates ? (
            <p className="text-content-secondary text-sm">Cargando plantillas...</p>
          ) : templates.length === 0 ? (
            <p className="text-content-secondary text-sm">No hay plantillas personalizadas. Se usará la plantilla por defecto.</p>
          ) : (
            templates.map((tpl) => (
              <div key={tpl.id} className="flex justify-between items-start bg-surface-1 p-4 rounded-md border border-border-subtle">
                <div>
                  <span className="font-bold text-accent-primary block mb-1">{tpl.name}</span>
                  <div className="flex flex-wrap gap-1">
                    {tpl.folders.map((f, i) => (
                      <span key={i} className="text-xs bg-surface-2 text-content-secondary px-2 py-1 rounded-sm border border-border-subtle">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
                {tpl.id > 0 ? (
                  <button
                    onClick={() => handleDeleteTemplate(tpl.id)}
                    className="text-state-danger hover:text-red-400 p-2 rounded-md hover:bg-state-danger/10 transition-colors"
                    title="Eliminar plantilla"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <span className="text-xs text-content-disabled bg-surface-2 px-2 py-1 rounded-md">predeterminada</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-surface-0 border border-border-subtle rounded-lg p-6 mb-8">
        <h2 className="text-xl font-semibold mb-4 text-content-primary">Script de Post-Creación (Hook)</h2>
        <p className="text-content-secondary mb-4 text-sm">
          Puedes definir un script de shell (ej: .bat o .sh) que se ejecutará automáticamente después de crear la estructura de un proyecto nuevo. El script recibirá como variables de entorno <code>PROJECT_PATH</code> y <code>PROJECT_NAME</code>.
        </p>
        
        <div className="flex flex-col gap-2 mb-4">
          <input
            type="text"
            placeholder="Ruta al script (ej. C:\scripts\init_premiere.bat o /Users/user/scripts/init.sh)"
            value={settings.post_creation_script || ''}
            onChange={(e) => updateSettings({ ...settings, post_creation_script: e.target.value })}
            className="bg-surface-1 border border-border-subtle text-content-primary rounded-md px-3 py-2 w-full font-mono text-sm"
          />
        </div>
      </div>

      <div className="bg-surface-0 border border-border-subtle rounded-lg p-6 mb-8">
        <h2 className="text-xl font-semibold mb-4 text-content-primary">Patrón de Expresión Regular (Avanzado)</h2>
        <p className="text-content-secondary mb-4 text-sm">
          Modifica la Expresión Regular principal para validar y parsear nombres de archivo. Utiliza <code>{'{valid_types}'}</code> como comodín para inyectar los tipos de archivos permitidos.
        </p>
        
        <div className="flex flex-col gap-2 mb-4">
          <textarea
            placeholder="Ej: ^(?P<fecha>\d{8})_(?P<proyecto>[A-Z0-9]{1,5})_.*$"
            value={settings.custom_pattern_regex || ''}
            onChange={(e) => updateSettings({ ...settings, custom_pattern_regex: e.target.value })}
            className="bg-surface-1 border border-border-subtle text-content-primary rounded-md px-3 py-2 w-full font-mono text-sm h-24"
          />
          <button
            onClick={() => updateSettings({ ...settings, custom_pattern_regex: null })}
            className="bg-surface-2 hover:bg-surface-3 text-content-primary px-4 py-2 rounded-md font-medium border border-border-subtle self-start"
          >
            Restaurar por defecto
          </button>
        </div>
      </div>

      <div className="bg-surface-0 border border-border-subtle rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4 text-content-primary">Reglas de Nomenclatura (Tipos)</h2>
        <p className="text-content-secondary mb-4 text-sm">
          Define los tipos de archivo válidos que la aplicación reconocerá (ej. RAW, PRJ, CLIP).
        </p>
        
        <div className="flex gap-2 mb-6">
          <input
            type="text"
            placeholder="Código (ej. VFX)"
            value={newType}
            onChange={(e) => setNewType(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))}
            className="bg-surface-1 border border-border-subtle text-content-primary rounded-md px-3 py-2 w-32"
          />
          <input
            type="text"
            placeholder="Descripción (ej. Efectos Visuales)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="bg-surface-1 border border-border-subtle text-content-primary rounded-md px-3 py-2 flex-1"
          />
          <button
            onClick={handleAddType}
            disabled={!newType || !newDesc}
            className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-2 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Añadir
          </button>
        </div>

        <div className="space-y-2">
          {settings.valid_types.map((type) => (
            <div key={type} className="flex justify-between items-center bg-surface-1 p-3 rounded-md border border-border-subtle">
              <div>
                <span className="font-bold text-accent-primary mr-3 w-12 inline-block">{type}</span>
                <span className="text-content-secondary">{settings.type_descriptions[type] || 'Sin descripción'}</span>
              </div>
              <button
                onClick={() => handleRemoveType(type)}
                disabled={settings.valid_types.length <= 1}
                className="text-state-danger hover:text-red-400 disabled:opacity-50 text-sm font-medium"
              >
                Eliminar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
