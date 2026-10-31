/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ShieldAlert, SlidersHorizontal, Clock } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE } from '../../services/featureControlRegistry';

interface FeatureUnavailableBannerProps {
  featureId: string;
  title?: string;
  compact?: boolean;
}

export const FeatureUnavailableBanner: React.FC<FeatureUnavailableBannerProps> = ({
  featureId,
  title,
  compact = false,
}) => {
  const { featureFlags, currentRole, navigateToModuleSubTab } = useERP();
  const item = featureFlags[featureId];
  const parent = item?.parentId ? featureFlags[item.parentId] : undefined;
  const isParentDisabled = Boolean(parent && !parent.enabled);

  if (compact) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="min-w-0">
            <span className="font-semibold">{title || item?.name || 'Feature'}: </span>
            <span>{FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE}</span>
            {isParentDisabled && parent && (
              <span className="ml-1.5 text-amber-700 dark:text-amber-300 font-mono text-[11px]">
                (Parent module &ldquo;{parent.name}&rdquo; is disabled)
              </span>
            )}
          </div>
        </div>
        {currentRole === 'super_admin' && (
          <button
            type="button"
            onClick={() => navigateToModuleSubTab('feature_control', null)}
            className="px-2.5 py-1 rounded-md bg-amber-900 text-white dark:bg-amber-600 font-semibold text-[11px] hover:opacity-90 transition-opacity shrink-0 cursor-pointer whitespace-nowrap"
          >
            Manage in Control Center
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="my-6 mx-auto max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-xs"
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="space-y-2 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {title || item?.name || 'Module'} Temporarily Unavailable
            </h3>
            <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
              {isParentDisabled ? 'Parent Module Disabled' : 'Globally Disabled'}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {FRIENDLY_FEATURE_UNAVAILABLE_MESSAGE}
          </p>
          {isParentDisabled && parent && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dependent on parent module: <span className="font-semibold text-slate-700 dark:text-slate-200">{parent.name}</span>
            </p>
          )}
          {item?.maintenanceUntil && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Scheduled restoration: {new Date(item.maintenanceUntil).toLocaleString('en-IN')}</span>
            </div>
          )}
          {currentRole === 'super_admin' && (
            <div className="pt-3">
              <button
                type="button"
                onClick={() => navigateToModuleSubTab('feature_control', null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Open Super Admin Feature Control Center</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
