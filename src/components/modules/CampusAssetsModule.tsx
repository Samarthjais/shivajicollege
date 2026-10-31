/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useERP } from '../../context/ERPContext';
import { CampusAsset } from '../../types/erp';
import { formatCurrency } from '../../utils/erpCalculations';
import {
  Cpu,
  Plus,
  Search,
  Wrench,
  CheckCircle2,
  Clock,
  Building,
  DollarSign,
  Layers,
  Sparkles,
  X,
  Filter,
} from 'lucide-react';

export const CampusAssetsModule: React.FC = () => {
  const { campusAssets, createCampusAsset, updateCampusAssetStatus, kpis, canEditOverall } = useERP();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // New Asset Form State
  const [assetName, setAssetName] = useState('');
  const [category, setCategory] = useState<CampusAsset['category']>('Laboratory Instrumentation');
  const [department, setDepartment] = useState('Computer Science & AI');
  const [location, setLocation] = useState('');
  const [valuation, setValuation] = useState(45000);
  const [status, setStatus] = useState<CampusAsset['status']>('Operational');

  const categories: CampusAsset['category'][] = [
    'Laboratory Instrumentation',
    'Computing Infrastructure',
    'Biotech Equipment',
    'AV & Multimedia',
    'Campus Facilities',
  ];

  const normalizedAssetQuery = (searchTerm || '').trim().toLowerCase();
  const filteredAssets = (campusAssets || []).filter((asset) => {
    if (!asset || typeof asset !== 'object') return false;
    const matchesSearch =
      !normalizedAssetQuery ||
      String(asset.asset_name || '').toLowerCase().includes(normalizedAssetQuery) ||
      String(asset.asset_code || '').toLowerCase().includes(normalizedAssetQuery) ||
      String(asset.department || '').toLowerCase().includes(normalizedAssetQuery) ||
      String(asset.location || '').toLowerCase().includes(normalizedAssetQuery);

    const matchesCategory = selectedCategory === 'all' || asset.category === selectedCategory;
    const matchesStatus = selectedStatus === 'all' || asset.status === selectedStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const operationalCount = campusAssets.filter((a) => a.status === 'Operational').length;
  const maintenanceCount = campusAssets.filter((a) => a.status === 'In Maintenance').length;
  const reservedCount = campusAssets.filter((a) => a.status === 'Reserved').length;
  const operationalRate = campusAssets.length > 0 ? Math.round((operationalCount / campusAssets.length) * 100) : 100;

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim() || !location.trim()) return;

    const numericValuation = Number(valuation);
    const safeValuation =
      Number.isFinite(numericValuation) && numericValuation > 0 ? Math.round(numericValuation) : 10000;

    createCampusAsset({
      asset_code: '', // will be auto-generated in context
      asset_name: assetName.trim(),
      category,
      department,
      location: location.trim(),
      status,
      valuation: safeValuation,
      purchase_date: new Date().toISOString().split('T')[0],
      last_inspection: new Date().toISOString().split('T')[0],
    });

    setAssetName('');
    setLocation('');
    setValuation(45000);
    setIsModalOpen(false);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Campus & Research Assets</h1>
            <span className="px-2 py-0.5 text-2xs font-semibold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Shivaji College Asset Master
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Supercomputing clusters, scientific instrumentation, lab equipment, and campus asset maintenance
          </p>
        </div>

        {canEditOverall ? (
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Register Lab Asset</span>
          </button>
        ) : (
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
            Asset Registry: Principal Only
          </span>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Asset Valuation</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(kpis.totalAssetsValuation)}
          </div>
          <p className="text-2xs text-slate-400 mt-1">Capitalized university equipment</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Operational Uptime</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{operationalRate}%</div>
          <p className="text-2xs text-emerald-600 mt-1 font-medium">{operationalCount} online & ready for research</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">In Maintenance</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{maintenanceCount}</div>
          <p className="text-2xs text-amber-600 mt-1 font-medium">Scheduled calibration or repair</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Reserved / Dedicated</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{reservedCount}</div>
          <p className="text-2xs text-indigo-600 mt-1 font-medium">Grant-funded specific projects</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by asset code, instrument name, department, or building..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Category:</span>
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Statuses</option>
            <option value="Operational">Operational</option>
            <option value="In Maintenance">In Maintenance</option>
            <option value="Reserved">Reserved</option>
          </select>
        </div>
      </div>

      {/* Assets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAssets.map((asset) => (
          <div
            key={asset.id}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-2xs font-mono font-medium text-slate-400">
                    {asset.asset_code}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {asset.asset_name}
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-2xs font-medium inline-flex items-center gap-1 ${
                    asset.status === 'Operational'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : asset.status === 'In Maintenance'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  }`}
                >
                  {asset.status === 'Operational' && <CheckCircle2 className="w-3 h-3" />}
                  {asset.status === 'In Maintenance' && <Wrench className="w-3 h-3" />}
                  {asset.status === 'Reserved' && <Clock className="w-3 h-3" />}
                  {asset.status}
                </span>
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span className="truncate">{asset.category}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span className="truncate">{asset.location}</span>
                </div>
                <div className="flex items-center gap-1.5 text-2xs text-slate-400">
                  <span>Dept: {asset.department}</span>
                  <span>•</span>
                  <span>Purchased: {asset.purchase_date}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-2xs text-slate-400 block">Valuation</span>
                <span className="text-xs font-semibold text-slate-900">
                  {formatCurrency(asset.valuation)}
                </span>
              </div>

              {/* Status Switcher Dropdown */}
              <select
                value={asset.status}
                onChange={(e) =>
                  updateCampusAssetStatus(asset.id, e.target.value as CampusAsset['status'])
                }
                className="text-2xs border border-slate-200 rounded px-2 py-1 bg-slate-50 text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="Operational">Set Operational</option>
                <option value="In Maintenance">Set Maintenance</option>
                <option value="Reserved">Set Reserved</option>
              </select>
            </div>
          </div>
        ))}

        {filteredAssets.length === 0 && (
          <div className="col-span-full py-12 text-center bg-white rounded-xl border border-dashed border-slate-300">
            <Cpu className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-700">No campus assets found</h4>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your search filter or register a new research instrument.
            </p>
          </div>
        )}
      </div>

      {/* Modal: Register New Lab Asset */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Register Campus Lab Asset</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAsset} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Asset / Equipment Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Nvidia DGX H100 AI Supercomputer Cluster"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CampusAsset['category'])}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Building & Room Location *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Turing Hall, Room 402"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valuation ($ USD) *
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    value={valuation}
                    onChange={(e) => setValuation(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CampusAsset['status'])}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="Operational">Operational</option>
                  <option value="In Maintenance">In Maintenance</option>
                  <option value="Reserved">Reserved</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Register Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
