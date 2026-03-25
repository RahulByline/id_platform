import { Outlet, NavLink, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canAccess } from '../utils/permissions';

const STAGES = [
  { id: 'pre', label: 'Ingest', icon: '↑', desc: 'Upload & Analyse', path: 'wizard' },
  { id: 'stage1', label: 'Parameters', icon: '⚙', desc: '12 ID Inputs', path: 'stage1' },
  { id: 'stage2', label: 'IDD', icon: '≡', desc: 'Outline & Strategy', path: 'stage2' },
  { id: 'guidelines', label: 'Guidelines', icon: '⎘', desc: 'Upload Files', path: 'guidelines' },
  { id: 'stage3', label: 'Storyboard', icon: '▸', desc: 'Screen by Screen', path: 'stage3' },
  { id: 'stage4', label: 'Mockups', icon: '◇', desc: 'Visual Concepts', path: 'stage4' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { id } = useParams();
  const canCreateProject = canAccess(user, 'project.create');
  const projectIdNum = Number(id);
  const hasValidProjectId = Number.isInteger(projectIdNum) && projectIdNum > 0;

  return (
    <div className="min-h-screen grid grid-cols-[260px_1fr] grid-rows-[auto_1fr]">
      <header className="col-span-2 sticky top-0 z-20 bg-ink text-paper px-8 h-14 flex items-center justify-between border-b-2 border-sage">
        <div className="font-serif text-xl tracking-tight flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rust" />
          LEARN<span className="text-sage2">FORGE</span>
          <span className="font-mono text-xs text-mist/70 ml-1">ID Automation Platform</span>
        </div>
        <div className="font-mono text-xs text-mist flex items-center gap-5">
          <span>{user?.fullName}</span>
          <span className="bg-sage text-white px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider">
            {user?.role?.name?.replace('_', ' ')}
          </span>
          <button onClick={logout} className="hover:text-paper transition">
            Logout
          </button>
        </div>
      </header>

      <aside className="bg-ink text-paper py-8 border-r border-white/5 sticky top-14 h-[calc(100vh-56px)] overflow-y-auto flex flex-col">
        <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-mist px-6 pb-3 opacity-60">
          Navigation
        </div>
        <NavLink
          to="/"
          className={({ isActive }) =>
            `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
              isActive ? 'bg-sage/15 border-sage2 text-sage2' : 'border-transparent hover:bg-white/5'
            }`
          }
        >
          <span className="text-lg font-mono">▣</span>
          <span className="font-medium">Dashboard</span>
        </NavLink>
        {canCreateProject && (
          <NavLink
            to="/projects/new"
            className={({ isActive }) =>
              `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
                isActive ? 'bg-sage/15 border-sage2 text-sage2' : 'border-transparent hover:bg-white/5'
              }`
            }
          >
            <span className="text-lg font-mono">+</span>
            <span className="font-medium">New Project</span>
          </NavLink>
        )}
        {user?.role?.name === 'admin' && (
          <>
            <NavLink
              to="/admin/users"
              className={({ isActive }) =>
                `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
                  isActive ? 'bg-sage/15 border-sage2 text-sage2' : 'border-transparent hover:bg-white/5'
                }`
              }
            >
              <span className="text-lg font-mono">⚙</span>
              <span className="font-medium">Admin</span>
            </NavLink>
            <NavLink
              to="/ai-management"
              className={({ isActive }) =>
                `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
                  isActive ? 'bg-sage/15 border-sage2 text-sage2' : 'border-transparent hover:bg-white/5'
                }`
              }
            >
              <span className="text-lg font-mono">◇</span>
              <span className="font-medium">AI Management</span>
            </NavLink>

            <NavLink
              to="/saved-slides"
              className={({ isActive }) =>
                `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
                  isActive ? 'bg-sage/15 border-sage2 text-sage2' : 'border-transparent hover:bg-white/5'
                }`
              }
            >
              <span className="text-lg font-mono">▦</span>
              <span className="font-medium">Saved Slides</span>
            </NavLink>
          </>
        )}
        {hasValidProjectId && (
          <>
            <div className="h-px bg-white/5 mx-6 my-4" />
            <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-mist px-6 pb-3 opacity-60">
              Workflow Stages
            </div>
            {STAGES.map((stage) => (
              <NavLink
                key={stage.id}
                to={`/projects/${projectIdNum}/${stage.path}`}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-6 py-3 transition border-l-[3px] ${
                    isActive ? 'bg-sage/15 border-sage2' : 'border-transparent hover:bg-white/5'
                  }`
                }
              >
                <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-base flex-shrink-0">
                  {stage.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-semibold text-sm text-paper">{stage.label}</span>
                  <span className="block font-mono text-[10px] text-mist">{stage.desc}</span>
                </div>
              </NavLink>
            ))}
          </>
        )}
        <div className="mt-auto px-6 py-4">
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <span className="font-mono text-[9px] text-mist uppercase tracking-wider block mb-1">
              Current Project
            </span>
            <span className="text-sm font-semibold text-paper block">—</span>
            <span className="text-xs text-sage2 mt-0.5 block">Select a project</span>
          </div>
        </div>
      </aside>

      <main className="bg-paper overflow-y-auto min-h-0 h-full flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
