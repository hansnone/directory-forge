import { Routes, Route, Navigate } from 'react-router-dom';
import { TopBar } from './components/layout/TopBar';
import { SideNav } from './components/layout/SideNav';
import { StatusBar } from './components/layout/StatusBar';
import { CrearEstructura } from './routes/CrearEstructura';
import { GenerarNombre } from './routes/GenerarNombre';
import { Auditoria } from './routes/Auditoria';
import { Explorador } from './routes/Explorador';
import { Herramientas } from './routes/Herramientas';
import { Historial } from './routes/Historial';
import Configuracion from './routes/Configuracion';
import Reorganizador from './routes/Reorganizador';
import Dashboard from './routes/Dashboard';
import { useSettingsStore } from './store/settings';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

function App() {
  const { settings, fetchSettings } = useSettingsStore();
  const navigate = useNavigate();

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!settings) return;
    const isDark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings?.theme]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid triggering shortcuts if typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      
      if (e.ctrlKey || e.metaKey) {
        switch(e.key.toLowerCase()) {
          case '1': navigate('/crear'); e.preventDefault(); break;
          case '2': navigate('/nombres'); e.preventDefault(); break;
          case '3': navigate('/auditoria'); e.preventDefault(); break;
          case '4': navigate('/explorador'); e.preventDefault(); break;
          case '5': navigate('/reorganizador'); e.preventDefault(); break;
          case '6': navigate('/herramientas'); e.preventDefault(); break;
          case 'h': navigate('/historial'); e.preventDefault(); break;
          case ',': navigate('/configuracion'); e.preventDefault(); break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-surface-0">
      <Toaster 
        position="bottom-right"
        toastOptions={{
          className: 'bg-surface-1 text-content-primary border border-border-subtle',
          duration: 3000,
        }}
      />
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        <SideNav />
        <main className="flex-1 overflow-y-auto bg-surface-0">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/crear" element={<CrearEstructura />} />
            <Route path="/nombres" element={<GenerarNombre />} />
            <Route path="/auditoria" element={<Auditoria />} />
            <Route path="/explorador" element={<Explorador />} />
            <Route path="/herramientas" element={<Herramientas />} />
            <Route path="/reorganizador" element={<Reorganizador />} />
            <Route path="/historial" element={<Historial />} />
            <Route path="/configuracion" element={<Configuracion />} />
          </Routes>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}

export default App;
