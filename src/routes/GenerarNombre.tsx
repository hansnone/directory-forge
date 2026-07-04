import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Copy, CheckCircle2, AlertCircle } from 'lucide-react';

export function GenerarNombre() {
  const [project, setProject] = useState('');
  const [description, setDescription] = useState('');
  const [tipo, setTipo] = useState('RAW');
  const [ext, setExt] = useState('mp4');
  const [version, setVersion] = useState('');
  const [date, setDate] = useState('');
  
  const [generatedName, setGeneratedName] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    setError('');
    setCopied(false);
    
    if (!project || !description) {
      setError('El acrónimo del proyecto y la descripción son obligatorios.');
      return;
    }

    try {
      const name: string = await invoke('generate_name', {
        project,
        description,
        tipo,
        ext,
        version: version || null,
        date: date || null
      });
      setGeneratedName(name);
    } catch (err: any) {
      setError(err.toString());
    }
  };

  const handleCopy = async () => {
    if (generatedName) {
      await navigator.clipboard.writeText(generatedName);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-content-primary mb-2">Generador de Nombres</h1>
        <p className="text-content-secondary text-sm">Crea nombres estandarizados para tus archivos finales siguiendo la regla de nomenclatura.</p>
      </div>

      <div className="space-y-6">
        <div className="bg-surface-1 border border-border-subtle rounded-lg p-6 space-y-5">
          <div className="grid grid-cols-2 gap-5">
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
                <option value="RAW">RAW - Material bruto, metraje original</option>
                <option value="PRJ">PRJ - Archivos de proyecto (Premiere, AE, etc)</option>
                <option value="CLIP">CLIP - Clips procesados o intermedios</option>
                <option value="AUD">AUD - Archivos de audio (WAV, MP3)</option>
                <option value="KOK">KOK - Gráficos y elementos visuales (GFX)</option>
                <option value="TXT">TXT - Documentos de texto o guiones</option>
                <option value="MIN">MIN - Miniaturas de YouTube/Redes</option>
                <option value="EXP">EXP - Exportaciones finales / Másters</option>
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
        </div>

        <div className="flex justify-end">
          <button 
            onClick={handleGenerate}
            className="bg-accent-primary hover:bg-accent-hover text-white px-6 py-2 rounded-md text-sm font-medium transition-colors"
          >
            Generar Nombre
          </button>
        </div>

        {error && (
          <div className="bg-state-danger/10 border border-state-danger/20 text-state-danger px-4 py-3 rounded-md flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {generatedName && (
          <div className="mt-8 bg-surface-2 border border-accent-primary/30 rounded-lg p-6 text-center">
            <p className="text-sm text-content-secondary mb-2">Nombre Final Generado:</p>
            <div className="text-xl font-mono text-content-primary bg-surface-0 border border-border-subtle py-3 px-4 rounded mb-4 break-all">
              {generatedName}
            </div>
            
            <button 
              onClick={handleCopy}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                copied 
                  ? 'bg-state-success text-white' 
                  : 'bg-surface-3 hover:bg-surface-3/80 text-content-primary border border-border-subtle'
              }`}
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  ¡Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copiar al Portapapeles
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
