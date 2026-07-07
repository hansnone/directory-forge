import { NavLink } from 'react-router-dom';
import { FolderPlus, Tag, CheckSquare, Search, Wrench, History, Settings, Repeat, LayoutDashboard } from 'lucide-react';

const navItems = [
  { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/crear', icon: FolderPlus, label: 'Crear Estructura' },
  { path: '/nombres', icon: Tag, label: 'Generar Nombre' },
  { path: '/auditoria', icon: CheckSquare, label: 'Auditoría' },
  { path: '/explorador', icon: Search, label: 'Explorador' },
  { path: '/reorganizador', icon: Repeat, label: 'Reorganizador' },
  { path: '/herramientas', icon: Wrench, label: 'Herramientas' },
  { path: '/historial', icon: History, label: 'Historial' },
  { path: '/configuracion', icon: Settings, label: 'Configuración' },
];

export function SideNav() {
  return (
    <div className="w-64 bg-surface-0 border-r border-border-subtle flex flex-col py-4 h-full">
      <div className="px-3 pb-2 flex-1">
        <p className="text-xs font-semibold text-content-secondary uppercase tracking-wider px-3 mb-2">Herramientas</p>
        <div className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                  isActive
                    ? 'bg-accent-primary/10 text-accent-primary font-medium border-l-2 border-accent-primary'
                    : 'text-content-secondary hover:bg-surface-2 hover:text-content-primary border-l-2 border-transparent'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  );
}
