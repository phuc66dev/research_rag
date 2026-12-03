import { LuX, LuBell, LuBookOpen, LuCircleHelp, LuEllipsis, LuFileText, LuHistory, LuLogOut, LuSettings, LuUser } from 'react-icons/lu';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { HistoryView } from '../features/history/HistoryView';
import { DocumentsView } from '../features/documents/DocumentsView';
import { WorkspacesView } from '../features/workspaces/WorkspacesView';
import { StudyView } from '../features/study/StudyView';

export type NavItem = 'workspaces' | 'documents' | 'history';

interface AppShellProps {
  children?: React.ReactNode;
  activeNav?: NavItem;
  onNavigate?: (item: NavItem) => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  activeNav: controlledNav,
  onNavigate,
}) => {
  const { user, logout } = useAuth();
  const [internalNav, setInternalNav] = useState<NavItem>('workspaces');
  const activeItem = controlledNav ?? internalNav;
  const [documentWorkspaceId, setDocumentWorkspaceId] = useState<string>();
  const [startCreatingWorkspace, setStartCreatingWorkspace] = useState(false);

  // Selected session to resume in workspace
  const [openedSession, setOpenedSession] = useState<{
    workspaceId: string;
    sessionId: string;
    title: string;
  } | null>(() => {
    if (!window.location.hash.startsWith('#study?')) return null;
    const params = new URLSearchParams(window.location.hash.slice(7));
    const workspaceId = params.get('workspace');
    return workspaceId ? { workspaceId, sessionId: params.get('session') || '', title: '' } : null;
  });

  // Account Menu & Modal State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'profile' | 'notifications' | 'settings' | 'help' | null>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        setActiveModal(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleNavClick = (item: NavItem) => {
    setOpenedSession(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setStartCreatingWorkspace(false);
    if (onNavigate) {
      onNavigate(item);
    } else {
      setInternalNav(item);
    }
  };

  const handleOpenSessionFromHistory = (workspaceId: string, sessionId: string, title: string) => {
    setOpenedSession({ workspaceId, sessionId, title });
    window.history.replaceState(null, '', `#study?${new URLSearchParams({ workspace: workspaceId, session: sessionId })}`);
    if (onNavigate) {
      onNavigate('workspaces');
    } else {
      setInternalNav('workspaces');
    }
  };

  const getInitials = (name?: string, username?: string): string => {
    const text = (name && name.trim()) || username || 'U';
    const words = text.trim().split(/\s+/);
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return text.substring(0, 2).toUpperCase();
  };

  return (
    <div className="app-shell-layout">
      {/* Sidebar */}
      <aside className="app-sidebar">
        {/* Brand */}
        <div className="sidebar-brand">
          <div className="brand-icon">
            <LuBookOpen size={22} aria-hidden="true" />
          </div>
          <div className="brand-info">
            <span className="brand-name">EduRAG-VN</span>
            <span className="brand-badge">P0 Workspace</span>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="sidebar-nav">
          <div className="nav-group-label">HỌC TẬP</div>
          <button
            type="button"
            className={`nav-item-btn ${activeItem === 'workspaces' ? 'active' : ''}`}
            onClick={() => handleNavClick('workspaces')}
          >
            <span className="nav-icon">
              <LuBookOpen size={18} aria-hidden="true" />
            </span>
            <span className="nav-label">Sổ tay môn học</span>
          </button>

          <button
            type="button"
            className={`nav-item-btn ${activeItem === 'documents' ? 'active' : ''}`}
            onClick={() => handleNavClick('documents')}
          >
            <span className="nav-icon">
              <LuFileText size={18} aria-hidden="true" />
            </span>
            <span className="nav-label">Tài liệu của tôi</span>
          </button>

          <button
            type="button"
            className={`nav-item-btn ${activeItem === 'history' ? 'active' : ''}`}
            onClick={() => handleNavClick('history')}
          >
            <span className="nav-icon">
              <LuHistory size={18} aria-hidden="true" />
            </span>
            <span className="nav-label">Lịch sử hỏi AI</span>
          </button>
        </nav>

        {/* User Account footer with Popover Menu & 3-dots */}
        <div className="sidebar-account-wrap" ref={accountWrapRef}>
          {isMenuOpen && (
            <div className="sidebar-account-menu" role="menu" aria-label="Tùy chọn tài khoản">
              <div className="account-menu-head">
                <strong>{user?.full_name || user?.username || 'Người dùng'}</strong>
                <span className="account-menu-email">{user?.email || ''}</span>
              </div>
              <div className="account-menu-divider" />

              <button
                type="button"
                role="menuitem"
                className="account-menu-item"
                onClick={() => {
                  setIsMenuOpen(false);
                  setActiveModal('profile');
                }}
              >
                <span className="menu-icon">
                  <LuUser size={16} aria-hidden="true" />
                </span>
                <span>Hồ sơ tài khoản</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="account-menu-item"
                onClick={() => {
                  setIsMenuOpen(false);
                  setActiveModal('notifications');
                }}
              >
                <span className="menu-icon">
                  <LuBell size={16} aria-hidden="true" />
                </span>
                <span>Thông báo</span>
                <span className="menu-badge">3</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="account-menu-item"
                onClick={() => {
                  setIsMenuOpen(false);
                  setActiveModal('settings');
                }}
              >
                <span className="menu-icon">
                  <LuSettings size={16} aria-hidden="true" />
                </span>
                <span>Cài đặt</span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="account-menu-item"
                onClick={() => {
                  setIsMenuOpen(false);
                  setActiveModal('help');
                }}
              >
                <span className="menu-icon">
                  <LuCircleHelp size={16} aria-hidden="true" />
                </span>
                <span>Trợ giúp</span>
              </button>

              <div className="account-menu-divider" />

              <button
                type="button"
                role="menuitem"
                className="account-menu-item logout"
                onClick={logout}
              >
                <span className="menu-icon">
                  <LuLogOut size={16} aria-hidden="true" />
                </span>
                <span>Đăng xuất</span>
              </button>
            </div>
          )}

          {/* Account Trigger Row with 3-dots */}
          <div
            className={`sidebar-account-box ${isMenuOpen ? 'open' : ''}`}
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            role="button"
            tabIndex={0}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            title="Mở menu tùy chọn tài khoản"
          >
            <div className="account-avatar-box">
              {getInitials(user?.full_name, user?.username)}
            </div>
            <div className="account-info-col">
              <span className="account-user-name">{user?.full_name || user?.username || 'Người dùng'}</span>
              <span className="account-user-role">Sinh viên · {user?.email || ''}</span>
            </div>
            <button
              type="button"
              className="account-dots-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(!isMenuOpen);
              }}
              aria-label="Tùy chọn tài khoản"
            >
              <LuEllipsis size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="app-main-content">
        {children ? (
          children
        ) : (
          <div className="app-content-slot">
            {activeItem === 'workspaces' && (openedSession ? <StudyView
              key={`${openedSession.workspaceId}/${openedSession.sessionId}`}
              workspaceId={openedSession.workspaceId} initialSessionId={openedSession.sessionId || undefined}
              onBack={() => handleNavClick('workspaces')} onOpenDocuments={() => {
                setDocumentWorkspaceId(openedSession.workspaceId); handleNavClick('documents');
              }} /> :
              <WorkspacesView startCreating={startCreatingWorkspace}
              onOpenStudy={workspaceId => handleOpenSessionFromHistory(workspaceId, '', '')}
              onOpenDocuments={workspaceId => {
                setDocumentWorkspaceId(workspaceId);
                handleNavClick('documents');
              }} />
            )}

            {activeItem === 'documents' && (
              <DocumentsView initialWorkspaceId={documentWorkspaceId} onCreateWorkspace={() => {
                handleNavClick('workspaces');
                setStartCreatingWorkspace(true);
              }} />
            )}

            {activeItem === 'history' && (
              <HistoryView onOpenSession={handleOpenSessionFromHistory} />
            )}
          </div>
        )}
      </main>
      {/* Modal Dialog for Account Options */}
      {activeModal && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-dialog-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {activeModal === 'profile' && 'Hồ sơ tài khoản'}
                {activeModal === 'notifications' && 'Thông báo hệ thống'}
                {activeModal === 'settings' && 'Cài đặt'}
                {activeModal === 'help' && 'Trợ giúp & Hướng dẫn'}
              </h2>
              <button
                type="button"
                className="btn-close-modal"
                onClick={() => setActiveModal(null)}
                aria-label="Đóng hộp thoại"
              >
                <LuX size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="modal-body">
              {activeModal === 'profile' && (
                <div className="modal-profile-content">
                  <div className="profile-hero-card">
                    <div className="profile-avatar-large">
                      {getInitials(user?.full_name, user?.username)}
                    </div>
                    <div>
                      <h3 className="profile-display-name">{user?.full_name || user?.username}</h3>
                      <p className="profile-display-email">{user?.email}</p>
                    </div>
                  </div>
                  <div className="profile-details-table">
                    <div className="profile-detail-row">
                      <span>Tên đăng nhập:</span>
                      <strong>{user?.username}</strong>
                    </div>
                    <div className="profile-detail-row">
                      <span>Email:</span>
                      <strong>{user?.email}</strong>
                    </div>
                    <div className="profile-detail-row">
                      <span> User ID:</span>
                      <code className="profile-code">{user?.id}</code>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-modal-close-action"
                onClick={() => setActiveModal(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
