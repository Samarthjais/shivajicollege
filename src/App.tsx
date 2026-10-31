/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ERPProvider, useERP } from './context/ERPContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { DashboardView } from './components/desk/DashboardView';
import { StudentsModule } from './components/modules/StudentsModule';
import { StudentManagementModule } from './components/modules/StudentManagementModule';
import { BulkStudentEditModule } from './components/modules/BulkStudentEditModule';
import { NotificationsModule } from './components/modules/NotificationsModule';
import { AcademicsModule } from './components/modules/AcademicsModule';
import { FeesModule } from './components/modules/FeesModule';
import { FacultyModule } from './components/modules/FacultyModule';
import { CampusAssetsModule } from './components/modules/CampusAssetsModule';
import { AccountingModule } from './components/modules/AccountingModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { OperationsHubModule } from './components/modules/OperationsHubModule';
import { GovernanceModule } from './components/modules/GovernanceModule';
import { ParentPortalView } from './components/modules/ParentPortalView';
import { FeatureControlCenterModule } from './components/modules/FeatureControlCenterModule';
import { FeatureUnavailableBanner } from './components/common/FeatureUnavailableBanner';
import { AwesomebarModal } from './components/common/AwesomebarModal';
import { PrintFormatModal } from './components/common/PrintFormatModal';
import { AIAssistantDrawer } from './components/common/AIAssistantDrawer';
import { LoginPortalModal } from './components/auth/LoginPortalModal';
import { LoginGatewayView } from './components/auth/LoginGatewayView';

const AppContent: React.FC = () => {
  const {
    activeWorkspace,
    activeModuleSubTab,
    isAuthenticated,
    currentRole,
    themeMode,
    activeModuleTheme,
    canEditOverall,
    canManageStudentsAdmin,
    canBulkEditStudents,
    isFeatureEnabled,
    networkStatus,
    clearNetworkError,
  } = useERP();

  if (!isAuthenticated) {
    return <LoginGatewayView />;
  }

  // Resolve active workspace/sub-tab parent module feature ID for disabled state enforcement
  const resolveWorkspaceFeatureId = (): string | null => {
    if (activeWorkspace === 'desk' || activeWorkspace === 'feature_control') return null;
    if (activeWorkspace === 'students') {
      if (activeModuleSubTab === 'attendance') return 'module.attendance';
      if (activeModuleSubTab === 'admissions') return 'module.admissions';
      return currentRole === 'student' ? 'module.student_portal' : 'module.student_management';
    }
    if (activeWorkspace === 'student_management') return 'module.admissions';
    if (activeWorkspace === 'bulk_student_edit') return 'feature.student_management.bulk_edit';
    if (activeWorkspace === 'notifications') return 'module.notifications';
    if (activeWorkspace === 'academics') {
      if (activeModuleSubTab === 'grading' || activeModuleSubTab === 'transcripts') {
        return 'module.examinations';
      }
      return 'module.timetable';
    }
    if (activeWorkspace === 'fees') return 'module.fees';
    if (activeWorkspace === 'operations') {
      if (activeModuleSubTab === 'hostel') return 'module.hostel';
      if (activeModuleSubTab === 'transport') return 'module.transport';
      if (activeModuleSubTab === 'placements') return 'module.placements';
      return 'module.library';
    }
    if (activeWorkspace === 'faculty') return 'module.hr_staff';
    if (activeWorkspace === 'assets') return 'module.inventory';
    if (activeWorkspace === 'accounting') return 'module.finance_accounting';
    if (activeWorkspace === 'governance') return 'module.reports_analytics';
    if (activeWorkspace === 'settings') return 'module.settings';
    return null;
  };

  const activeWorkspaceFeatureId = resolveWorkspaceFeatureId();
  const isWorkspaceDisabled =
    activeWorkspaceFeatureId !== null && !isFeatureEnabled(activeWorkspaceFeatureId);

  return (
    <div
      data-module-theme={activeModuleTheme.id}
      className={`min-h-screen flex flex-col font-sans transition-colors duration-250 ${
        themeMode === 'dark' ? 'bg-[#0B0F19] text-[#F8FAFC]' : 'bg-[#F8FAFC] text-[#0F172A]'
      }`}
    >
      {/* Dynamic Module Theme Top Accent Line */}
      <div
        className="h-1 w-full shrink-0 transition-colors duration-250"
        style={{ backgroundColor: activeModuleTheme.scale[600] }}
      />

      <Navbar />

      {(networkStatus.isOffline || networkStatus.lastNetworkError) && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span>
              {networkStatus.lastNetworkError ||
                'Offline Mode Active: Changes are cached locally and will automatically sync when online.'}
            </span>
          </div>
          <button
            type="button"
            onClick={clearNetworkError}
            className="px-2.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <Sidebar />

        <main
          className={`flex-1 overflow-y-auto pb-12 transition-colors duration-250 ${
            themeMode === 'dark' ? 'bg-[#0B0F19]' : 'bg-[#F8FAFC]'
          }`}
        >
          {currentRole === 'super_admin' && activeWorkspace === 'feature_control' ? (
            <FeatureControlCenterModule />
          ) : isWorkspaceDisabled && activeWorkspaceFeatureId ? (
            <FeatureUnavailableBanner featureId={activeWorkspaceFeatureId} />
          ) : (
            <>
              {activeWorkspace === 'desk' && <DashboardView />}
              {activeWorkspace === 'parent_portal' && <ParentPortalView />}
              {currentRole !== 'accounts' && activeWorkspace === 'students' && <StudentsModule />}
              {canManageStudentsAdmin && activeWorkspace === 'student_management' && (
                <StudentManagementModule />
              )}
              {canBulkEditStudents && activeWorkspace === 'bulk_student_edit' && (
                <BulkStudentEditModule />
              )}
              {currentRole !== 'accounts' && activeWorkspace === 'notifications' && (
                <NotificationsModule />
              )}
              {currentRole !== 'accounts' && activeWorkspace === 'academics' && <AcademicsModule />}
              {activeWorkspace === 'fees' && <FeesModule />}
              {currentRole !== 'accounts' && activeWorkspace === 'operations' && <OperationsHubModule />}
              {currentRole !== 'student' && currentRole !== 'parent' && activeWorkspace === 'faculty' && (
                <FacultyModule />
              )}
              {currentRole !== 'student' &&
                currentRole !== 'parent' &&
                currentRole !== 'accounts' &&
                activeWorkspace === 'assets' && <CampusAssetsModule />}
              {currentRole !== 'student' && currentRole !== 'parent' && activeWorkspace === 'accounting' && (
                <AccountingModule />
              )}
              {currentRole !== 'student' &&
                currentRole !== 'parent' &&
                currentRole !== 'accounts' &&
                activeWorkspace === 'governance' && <GovernanceModule />}
              {canEditOverall && activeWorkspace === 'settings' && <SettingsModule />}
            </>
          )}
        </main>
      </div>

      {/* Global Modals & Drawers */}
      <AwesomebarModal />
      <PrintFormatModal />
      <LoginPortalModal />
      <AIAssistantDrawer />
    </div>
  );
};

export default function App() {
  return (
    <ERPProvider>
      <AppContent />
    </ERPProvider>
  );
}
