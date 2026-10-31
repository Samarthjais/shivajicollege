/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ERPWorkspace } from '../types/erp';

export type AppearanceMode = 'light' | 'dark' | 'system';

export type ModuleThemeId =
  | 'dashboard'
  | 'students'
  | 'admissions'
  | 'attendance'
  | 'academics'
  | 'examinations'
  | 'fees_finance'
  | 'library'
  | 'hr_staff'
  | 'transport'
  | 'hostel'
  | 'placements'
  | 'inventory'
  | 'reports_analytics'
  | 'settings';

export interface ModuleThemeScale {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
  950: string;
}

export interface ModuleThemeConfig {
  id: ModuleThemeId;
  label: string;
  colorName: string;
  description: string;
  scale: ModuleThemeScale;
  chartPrimary: string;
  chartSecondary: string;
  chartTertiary: string;
}

export const MODULE_THEMES: Record<ModuleThemeId, ModuleThemeConfig> = {
  dashboard: {
    id: 'dashboard',
    label: 'Dashboard',
    colorName: 'Blue',
    description: 'Executive & Student Command Desk',
    scale: {
      50: '#EFF6FF',
      100: '#DBEAFE',
      200: '#BFDBFE',
      300: '#93C5FD',
      400: '#60A5FA',
      500: '#3B82F6',
      600: '#2563EB',
      700: '#1D4ED8',
      800: '#1E40AF',
      900: '#1E3A8A',
      950: '#172554',
    },
    chartPrimary: '#2563EB',
    chartSecondary: '#60A5FA',
    chartTertiary: '#93C5FD',
  },
  students: {
    id: 'students',
    label: 'Students',
    colorName: 'Indigo',
    description: 'Student Directory, Profiles & Account Management',
    scale: {
      50: '#EEF2FF',
      100: '#E0E7FF',
      200: '#C7D2FE',
      300: '#A5B4FC',
      400: '#818CF8',
      500: '#6366F1',
      600: '#4F46E5',
      700: '#4338CA',
      800: '#3730A3',
      900: '#312E81',
      950: '#1E1B4B',
    },
    chartPrimary: '#4F46E5',
    chartSecondary: '#818CF8',
    chartTertiary: '#A5B4FC',
  },
  admissions: {
    id: 'admissions',
    label: 'Admissions',
    colorName: 'Teal',
    description: 'Applicant Evaluation & Enrollment Pipeline',
    scale: {
      50: '#F0FDFA',
      100: '#CCFBF1',
      200: '#99F6E4',
      300: '#5EEAD4',
      400: '#2DD4BF',
      500: '#14B8A6',
      600: '#0D9488',
      700: '#0F766E',
      800: '#115E59',
      900: '#134E4A',
      950: '#042F2E',
    },
    chartPrimary: '#0D9488',
    chartSecondary: '#2DD4BF',
    chartTertiary: '#5EEAD4',
  },
  attendance: {
    id: 'attendance',
    label: 'Attendance',
    colorName: 'Green',
    description: 'Daily Lecture Attendance & DU Ordinance VIII Compliance',
    scale: {
      50: '#F0FDF4',
      100: '#DCFCE7',
      200: '#BBF7D0',
      300: '#86EFAC',
      400: '#4ADE80',
      500: '#22C55E',
      600: '#16A34A',
      700: '#15803D',
      800: '#166534',
      900: '#14532D',
      950: '#052E16',
    },
    chartPrimary: '#16A34A',
    chartSecondary: '#4ADE80',
    chartTertiary: '#86EFAC',
  },
  academics: {
    id: 'academics',
    label: 'Academics & Timetable',
    colorName: 'Purple',
    description: 'Courses, NEP-UGCF Curriculum, Timetable & Circulars',
    scale: {
      50: '#FAF5FF',
      100: '#F3E8FF',
      200: '#E9D5FF',
      300: '#D8B4FE',
      400: '#C084FC',
      500: '#A855F7',
      600: '#9333EA',
      700: '#7E22CE',
      800: '#6B21A8',
      900: '#581C87',
      950: '#3B0764',
    },
    chartPrimary: '#9333EA',
    chartSecondary: '#C084FC',
    chartTertiary: '#D8B4FE',
  },
  examinations: {
    id: 'examinations',
    label: 'Examinations & Results',
    colorName: 'Violet',
    description: 'Internal Assessment, End-Sem Grading & Official Transcripts',
    scale: {
      50: '#F5F3FF',
      100: '#EDE9FE',
      200: '#DDD6FE',
      300: '#C4B5FD',
      400: '#A78BFA',
      500: '#8B5CF6',
      600: '#7C3AED',
      700: '#6D28D9',
      800: '#5B21B6',
      900: '#4C1D95',
      950: '#2E1065',
    },
    chartPrimary: '#7C3AED',
    chartSecondary: '#A78BFA',
    chartTertiary: '#C4B5FD',
  },
  fees_finance: {
    id: 'fees_finance',
    label: 'Fees & Finance',
    colorName: 'Emerald',
    description: 'Tuition Invoicing, Online Fee Payment & General Ledger',
    scale: {
      50: '#ECFDF5',
      100: '#D1FAE5',
      200: '#A7F3D0',
      300: '#6EE7B7',
      400: '#34D399',
      500: '#10B981',
      600: '#059669',
      700: '#047857',
      800: '#065F46',
      900: '#064E3B',
      950: '#022C22',
    },
    chartPrimary: '#059669',
    chartSecondary: '#34D399',
    chartTertiary: '#6EE7B7',
  },
  library: {
    id: 'library',
    label: 'Library',
    colorName: 'Amber',
    description: 'Central Library Catalogue, Circulation & Book Loans',
    scale: {
      50: '#FFFBEB',
      100: '#FEF3C7',
      200: '#FDE68A',
      300: '#FCD34D',
      400: '#FBBF24',
      500: '#F59E0B',
      600: '#D97706',
      700: '#B45309',
      800: '#92400E',
      900: '#78350F',
      950: '#451A03',
    },
    chartPrimary: '#D97706',
    chartSecondary: '#FBBF24',
    chartTertiary: '#FCD34D',
  },
  hr_staff: {
    id: 'hr_staff',
    label: 'HR & Staff',
    colorName: 'Cyan',
    description: 'Faculty Roster, Administration, Leave & 7th CPC Payroll',
    scale: {
      50: '#ECFEFF',
      100: '#CFFAFE',
      200: '#A5F3FC',
      300: '#67E8F9',
      400: '#22D3EE',
      500: '#06B6D4',
      600: '#0891B2',
      700: '#0E7490',
      800: '#155E75',
      900: '#164E63',
      950: '#083344',
    },
    chartPrimary: '#0891B2',
    chartSecondary: '#22D3EE',
    chartTertiary: '#67E8F9',
  },
  transport: {
    id: 'transport',
    label: 'Transport',
    colorName: 'Orange',
    description: 'University Bus Fleet, Routes & Commuter Passes',
    scale: {
      50: '#FFF7ED',
      100: '#FFEDD5',
      200: '#FED7AA',
      300: '#FDBA74',
      400: '#FB923C',
      500: '#F97316',
      600: '#EA580C',
      700: '#C2410C',
      800: '#9A3412',
      900: '#7C2D12',
      950: '#431407',
    },
    chartPrimary: '#EA580C',
    chartSecondary: '#FB923C',
    chartTertiary: '#FDBA74',
  },
  hostel: {
    id: 'hostel',
    label: 'Hostel',
    colorName: 'Pink',
    description: 'Student Residential Halls, Room Allocation & Warden Desk',
    scale: {
      50: '#FDF2F8',
      100: '#FCE7F3',
      200: '#FBCFE8',
      300: '#F9A8D4',
      400: '#F472B6',
      500: '#EC4899',
      600: '#DB2777',
      700: '#BE185D',
      800: '#9D174D',
      900: '#831843',
      950: '#500724',
    },
    chartPrimary: '#DB2777',
    chartSecondary: '#F472B6',
    chartTertiary: '#F9A8D4',
  },
  placements: {
    id: 'placements',
    label: 'Placements',
    colorName: 'Deep Blue',
    description: 'Campus Recruitment Drives, Career Cell & Offers',
    scale: {
      50: '#EFF6FF',
      100: '#DBEAFE',
      200: '#BFDBFE',
      300: '#93C5FD',
      400: '#3B82F6',
      500: '#2563EB',
      600: '#1D4ED8',
      700: '#1E40AF',
      800: '#1E3A8A',
      900: '#172554',
      950: '#0F172A',
    },
    chartPrimary: '#1D4ED8',
    chartSecondary: '#3B82F6',
    chartTertiary: '#93C5FD',
  },
  inventory: {
    id: 'inventory',
    label: 'Inventory',
    colorName: 'Slate',
    description: 'Laboratories, Scientific Instrumentation & Campus Assets',
    scale: {
      50: '#F8FAFC',
      100: '#F1F5F9',
      200: '#E2E8F0',
      300: '#CBD5E1',
      400: '#94A3B8',
      500: '#64748B',
      600: '#475569',
      700: '#334155',
      800: '#1E293B',
      900: '#0F172A',
      950: '#020617',
    },
    chartPrimary: '#475569',
    chartSecondary: '#64748B',
    chartTertiary: '#94A3B8',
  },
  reports_analytics: {
    id: 'reports_analytics',
    label: 'Reports & Analytics',
    colorName: 'Blue-Green',
    description: 'NAAC / NIRF Accreditation Analytics & Statutory Audit Reports',
    scale: {
      50: '#ECFEFF',
      100: '#CCFBF1',
      200: '#99F6E4',
      300: '#5EEAD4',
      400: '#2DD4BF',
      500: '#0D9488',
      600: '#0E7490',
      700: '#0F766E',
      800: '#115E59',
      900: '#134E4A',
      950: '#042F2E',
    },
    chartPrimary: '#0E7490',
    chartSecondary: '#0D9488',
    chartTertiary: '#2DD4BF',
  },
  settings: {
    id: 'settings',
    label: 'Settings',
    colorName: 'Neutral Grey',
    description: 'University Master Configuration & System Appearance',
    scale: {
      50: '#FAFAFA',
      100: '#F4F4F5',
      200: '#E4E4E7',
      300: '#D4D4D8',
      400: '#A1A1AA',
      500: '#71717A',
      600: '#52525B',
      700: '#3F3F46',
      800: '#27272A',
      900: '#18181B',
      950: '#09090B',
    },
    chartPrimary: '#52525B',
    chartSecondary: '#71717A',
    chartTertiary: '#A1A1AA',
  },
};

/**
 * Resolves the active ModuleThemeId from the current ERPWorkspace and optional active sub-tab.
 */
export function resolveModuleThemeId(
  workspace: ERPWorkspace,
  subTab?: string | null
): ModuleThemeId {
  switch (workspace) {
    case 'desk':
    case 'parent_portal':
      return 'dashboard';

    case 'students':
      if (subTab === 'admissions') return 'admissions';
      if (subTab === 'attendance') return 'attendance';
      return 'students';

    case 'student_management':
    case 'bulk_student_edit':
      return 'students';

    case 'academics':
      if (subTab === 'grading' || subTab === 'transcripts') return 'examinations';
      return 'academics';

    case 'notifications':
      return 'academics';

    case 'fees':
    case 'accounting':
      return 'fees_finance';

    case 'faculty':
      return 'hr_staff';

    case 'operations':
      if (subTab === 'hostel') return 'hostel';
      if (subTab === 'transport') return 'transport';
      if (subTab === 'placements') return 'placements';
      return 'library';

    case 'assets':
      return 'inventory';

    case 'governance':
      if (subTab === 'exam_moderation') return 'examinations';
      return 'reports_analytics';

    case 'settings':
    case 'feature_control':
      return 'settings';

    default:
      return 'dashboard';
  }
}

/**
 * Applies the active module theme tokens and appearance mode ('light' | 'dark') to document.documentElement
 * so CSS variables and Tailwind utilities update immediately without flicker.
 */
export function applyThemeTokensToDOM(
  theme: ModuleThemeConfig,
  effectiveAppearance: 'light' | 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  root.dataset.moduleTheme = theme.id;
  root.dataset.appearance = effectiveAppearance;
  if (effectiveAppearance === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.style.setProperty('--theme-50', theme.scale[50]);
  root.style.setProperty('--theme-100', theme.scale[100]);
  root.style.setProperty('--theme-200', theme.scale[200]);
  root.style.setProperty('--theme-300', theme.scale[300]);
  root.style.setProperty('--theme-400', theme.scale[400]);
  root.style.setProperty('--theme-500', theme.scale[500]);
  root.style.setProperty('--theme-600', theme.scale[600]);
  root.style.setProperty('--theme-700', theme.scale[700]);
  root.style.setProperty('--theme-800', theme.scale[800]);
  root.style.setProperty('--theme-900', theme.scale[900]);
  root.style.setProperty('--theme-950', theme.scale[950]);
  root.style.setProperty('--theme-chart-primary', theme.chartPrimary);
  root.style.setProperty('--theme-chart-secondary', theme.chartSecondary);
  root.style.setProperty('--theme-chart-tertiary', theme.chartTertiary);
}
