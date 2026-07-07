import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { useSettingsStore } from '../store/settings';

export interface NameFormProps {
  initialExtension?: string;
  buttonText: string;
  buttonIcon?: React.ReactNode;
  onGenerated: (name: string) => void;
}

export function NameForm({ initialExtension = 'mp4', buttonText, buttonIcon, onGenerated }: NameFormProps) {
  const { settings } = useSettingsStore();
  const [project, setProject] = useState('');
  const [description, setDescription] = useState('');
  const [tipo, setTipo] = useState(settings?.valid_types[0] || 'RAW');
  const [ext, setExt] = useState(initialExtension);
  const [version, setVersion] = useState('');
  const [date, setDate] = useState('');
  
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (initialExtension) {
      setExt(initialExtension);
    }
  }, [initialExtension]);

  useEffect(() => {
    if (settings && settings.valid_types.length > 0 && !settings.valid_types.includes(tipo)) {
      setTipo(settings.valid_types[0]);
    }
  }, [settings, tipo]);

  useEffect(() => {
    if (!project || !description || !ext) {
      setPreview('');
      setError('Faltan campos obligatorios');
      return;
    }
    
    // Real-time validation
    const fetchPreview = async () => {
      try {
        const name: string = await invoke('generate_name', {
          project,
          description,
          tipo,
          ext,
          version: version || null,
          date: date || null
        });
        setPreview(name);
        setError('');
      } catch (err: any) {
        setPreview('');
        setError(err.toString());
      }
    };
    
    fetchPreview();
  }, [project, description, tipo, ext, version, date]);

  const handleGenerate = () => {
    if (preview && !error) {
      onGenerated(preview);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Proyecto (Acrónimo)</label>
          <input 
            type="text" 
            value={project}
            onChange={(e) => setProject(e.target.value.toUpperCase())}
            placeholder="Ej. ADV"
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary uppercase"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Descripción</label>
          <input 
            type="text" 
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. Entrevista_Principal"
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Tipo de Archivo</label>
          <select 
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
          >
            {settings?.valid_types.map(t => (
              <option key={t} value={t}>
                {t} - {settings.type_descriptions[t] || 'Sin descripción'}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Extensión</label>
          <input 
            type="text" 
            value={ext}
            onChange={(e) => setExt(e.target.value)}
            placeholder="Ej. mp4"
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Versión (Opcional)</label>
          <input 
            type="text" 
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="Ej. v01"
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-content-primary mb-1.5">Fecha (Opcional)</label>
          <input 
            type="text" 
            value={date}
            onChange={(e) => setDate(e.target.value)}
            placeholder="Ej. 20261025"
            className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-sm text-content-primary outline-none focus:border-accent-primary"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {preview && (
          <div className="bg-state-success/10 border border-state-success/20 text-state-success px-4 py-3 rounded-md flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 shrink-0" />
              <span className="font-mono font-medium">{preview}</span>
            </div>
            <button 
              onClick={handleGenerate}
              className="bg-accent-primary hover:bg-accent-hover text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
            >
              {buttonIcon}
              {buttonText}
            </button>
          </div>
        )}
        
        {error && (
          <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md flex items-start gap-3 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}
