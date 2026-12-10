import React, { useState } from 'react';
import { Server, RotateCcw, Check } from 'lucide-react';
import Modal from './Modal';
import { getApiBaseUrl, setApiBaseUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export default function ServerConfigModal({ isOpen, onClose }) {
  const { showToast } = useToast();
  const [url, setUrl] = useState(() => getApiBaseUrl());

  const handleSave = (e) => {
    e.preventDefault();
    setApiBaseUrl(url);
    showToast('Backend API URL updated.');
    onClose();
  };

  const handleReset = () => {
    setApiBaseUrl('');
    const fallback = getApiBaseUrl();
    setUrl(fallback);
    showToast('Reset API URL to default.');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="API Server Configuration"
      subtitle="Configure the backend endpoint for Web or Capacitor Android APK"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Backend Base URL
          </label>
          <div className="relative">
            <Server className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="http://192.168.1.10:5000"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            On an Android device running the APK, enter your computer&apos;s LAN IP (e.g.{' '}
            <code className="text-blue-600 dark:text-sky-400">http://192.168.1.50:5000</code>) or your
            deployed HTTPS API domain.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-glow"
          >
            <Check className="w-4 h-4" />
            Save Endpoint
          </button>
        </div>
      </form>
    </Modal>
  );
}
