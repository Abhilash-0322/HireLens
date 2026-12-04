import React from 'react';
import { AudioLines, CircleHelp, FileBarChart, History, Home, LayoutGrid, Sparkles, X } from 'lucide-react';
import { initials } from '../lib/utils.js';

export function Sidebar({ view, setView, user, onSignOut, onHelp }) {
  return <aside className="sidebar">
    <a className="brand" href="/" aria-label="HireLens home">
      <span className="brand-icon"><AudioLines size={22} strokeWidth={2.5} /></span>
      <span>Hire<span className="brand-accent">Lens</span></span>
    </a>
    <div className="workspace-label">WORKSPACE</div>
    <nav aria-label="Workspace">
      <a className="nav-item nav-item-home" href="/"><Home size={17} /> Home</a>
      <button type="button" className={view === 'workspace' ? 'nav-item current' : 'nav-item'} onClick={() => setView('workspace')}><LayoutGrid size={17} /> Interview room</button>
      <button type="button" className={view === 'report' ? 'nav-item current' : 'nav-item'} onClick={() => setView('report')}><FileBarChart size={17} /> Candidate report</button>
      <button type="button" className={view === 'history' ? 'nav-item current' : 'nav-item'} onClick={() => setView('history')}><History size={17} /> Past interviews</button>
      <button type="button" className={view === 'ask' ? 'nav-item current' : 'nav-item'} onClick={() => setView('ask')}><Sparkles size={17} /> Ask AI</button>
    </nav>
    <div className="sidebar-bottom">
      <button type="button" className="nav-item" onClick={onHelp}><CircleHelp size={17} /> Capture guide</button>
      <div className="workspace-profile">
        <span className="profile-avatar">{initials(user.name)}</span>
        <span className="account-name"><strong>{user.name}</strong><small>{user.email}</small></span>
        <button type="button" className="icon-button logout-button" onClick={onSignOut} aria-label="Sign out" title="Sign out"><X size={15} /></button>
      </div>
    </div>
  </aside>;
}