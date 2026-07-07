import { useState } from 'react';
import { Copy, CheckCircle2 } from 'lucide-react';
import { NameForm } from '../components/NameForm';

export function GenerarNombre() {
  const [generatedName, setGeneratedName] = useState('');
  const [copied, setCopied] = useState(false);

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
        <div className="bg-surface-1 border border-border-subtle rounded-lg p-6">
          <NameForm 
            initialExtension="mp4"
            buttonText="Generar Nombre"
            onGenerated={(name) => {
              setGeneratedName(name);
              setCopied(false);
            }}
          />
        </div>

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
