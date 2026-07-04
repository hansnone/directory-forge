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

function App() {
  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-surface-0">
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        <SideNav />
        <main className="flex-1 overflow-y-auto bg-surface-0">
          <Routes>
            <Route path="/" element={<Navigate to="/crear" replace />} />
            <Route path="/crear" element={<CrearEstructura />} />
            <Route path="/nombres" element={<GenerarNombre />} />
            <Route path="/auditoria" element={<Auditoria />} />
            <Route path="/explorador" element={<Explorador />} />
            <Route path="/herramientas" element={<Herramientas />} />
            <Route path="/historial" element={<Historial />} />
          </Routes>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}

export default App;
