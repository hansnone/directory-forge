import { useState } from 'react';
import { X, Check } from 'lucide-react';
import { NameForm } from './NameForm';

interface NameGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (generatedName: string) => void;
  initialExtension?: string;
}

export function NameGeneratorModal({ isOpen, onClose, onApply, initialExtension = '' }: NameGeneratorModalProps) {
  const [generatedName, setGeneratedName] = useState('');

  const handleApply = () => {
    if (generatedName) {
      onApply(generatedName);
      setGeneratedName('');
      onClose();
    }
  };

  const handleClose = () => {
    setGeneratedName('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-surface-0 border border-border-subtle rounded-lg w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-4 border-b border-border-subtle bg-surface-1 rounded-t-lg">
          <h2 className="text-lg font-semibold text-content-primary">Generador de Nombres</h2>
          <button onClick={handleClose} className="text-content-secondary hover:text-content-primary">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-5 overflow-y-auto space-y-5">
          <NameForm 
            initialExtension={initialExtension}
            buttonText="Previsualizar Nombre"
            onGenerated={setGeneratedName}
          />

          {generatedName && (
            <div className="bg-surface-2 border border-accent-primary/30 rounded-lg p-4 text-center mt-2">
              <p className="text-xs text-content-secondary mb-2">Nombre Generado:</p>
              <div className="text-lg font-mono text-content-primary bg-surface-0 border border-border-subtle py-2 px-3 rounded mb-4 break-all">
                {generatedName}
              </div>
              <button 
                onClick={handleApply}
                className="inline-flex items-center gap-2 bg-state-success hover:bg-state-success/80 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
              >
                <Check className="w-4 h-4" />
                Aplicar Nombre
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
