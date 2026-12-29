import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  KeyRound,
  UserPlus,
  Users,
  Save,
  CheckCircle2,
  MessageCircle,
  Send,
  QrCode,
  Wifi,
  WifiOff,
  RefreshCw,
  Bot,
  ExternalLink,
} from 'lucide-react';
import { authApi, settingsApi } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import ItemsManager from '../../components/common/ItemsManager';
import { SHOP_CONFIG } from '../../config/shopConfig';

export default function SettingsPage() {
  const { admin, refreshAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(admin?.name || '');
  const [phone, setPhone] = useState(admin?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'staff',
    phone: '',
  });
  const [addingStaff, setAddingStaff] = useState(false);

  // WhatsApp settings state
  const [waSettings, setWaSettings] = useState({
    shopName: SHOP_CONFIG.name,
    adminWhatsappNumber: '',
    defaultCountryCode: '91',
    whatsappEnabled: true,
    notifyOnOrderCreated: true,
    notifyOnOrderStatusChange: true,
    notifyOnItemStatusChange: true,
    whatsappProvider: 'whatsapp_web',
    metaPhoneNumberId: '',
    metaAccessToken: '',
    metaTemplateName: '',
    webhookUrl: '',
    webhookSecret: '',
    hasMetaAccessToken: false,
    hasWebhookSecret: false,
    aiProvider: 'inhouse',
    aiModel: '',
    aiApiKey: '',
    aiBaseUrl: '',
    hasAiApiKey: false,
  });
  const [savingAi, setSavingAi] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [waLive, setWaLive] = useState({
    state: 'disconnected',
    connected: false,
    qrDataUrl: null,
    linkedPhone: '',
    linkedName: '',
    lastError: '',
  });
  const [connectingQr, setConnectingQr] = useState(false);
  const [pairPhone, setPairPhone] = useState('');

  useEffect(() => {
    authApi
      .listStaff()
      .then((res) => setStaffList(res.staff || []))
      .catch(() => {});

    settingsApi
      .get()
      .then((res) => {
        if (res.settings) {
          setWaSettings((prev) => ({
            ...prev,
            ...res.settings,
            metaAccessToken: '',
            webhookSecret: '',
          }));
        }
      })
      .catch(() => {});

    settingsApi
      .getWhatsAppStatus()
      .then((res) => {
        if (res.whatsapp) setWaLive(res.whatsapp);
      })
      .catch(() => {});

    const socket = getSocket();
    socket.emit('join:admin');
    const onWaStatus = (status) => {
      if (status) {
        setWaLive(status);
        if (status.connected && status.linkedPhone) {
          setWaSettings((prev) =>
            prev.adminWhatsappNumber
              ? prev
              : { ...prev, adminWhatsappNumber: status.linkedPhone }
          );
        }
      }
    };
    socket.on('whatsapp:status', onWaStatus);
    return () => {
      socket.off('whatsapp:status', onWaStatus);
    };
  }, []);

  // Poll status while waiting for QR scan or connecting
  useEffect(() => {
    if (waLive.state !== 'qr' && waLive.state !== 'connecting') return undefined;
    const timer = setInterval(() => {
      settingsApi
        .getWhatsAppStatus()
        .then((res) => {
          if (res.whatsapp) setWaLive(res.whatsapp);
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [waLive.state]);

  const handleConnectQr = async (forceNew = false, phoneNumber = '') => {
    setConnectingQr(true);
    try {
      // Ensure provider is saved as whatsapp_web
      if (waSettings.whatsappProvider !== 'whatsapp_web') {
        const updated = { ...waSettings, whatsappProvider: 'whatsapp_web' };
        setWaSettings(updated);
        await settingsApi.update(updated);
      }
      const res = await settingsApi.connectWhatsApp(forceNew, phoneNumber);
      if (res.whatsapp) setWaLive(res.whatsapp);
    } catch (err) {
      showToast(err.message || 'Unable to generate WhatsApp QR.', 'error');
    } finally {
      setConnectingQr(false);
    }
  };

  const handleDisconnectQr = async () => {
    try {
      const res = await settingsApi.disconnectWhatsApp();
      if (res.whatsapp) setWaLive(res.whatsapp);
      showToast('Admin WhatsApp device unlinked.');
    } catch (err) {
      showToast(err.message || 'Failed to unlink WhatsApp.', 'error');
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = { name, phone };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await authApi.updateProfile(payload);
      refreshAdmin(res.admin);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Account settings updated successfully.');
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleWhatsAppSave = async (e) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      const res = await settingsApi.update(waSettings);
      if (res.settings) {
        setWaSettings((prev) => ({
          ...prev,
          ...res.settings,
          metaAccessToken: '',
          webhookSecret: '',
        }));
      }
      showToast('WhatsApp notification settings saved!');
    } catch (err) {
      showToast(err.message || 'Failed to save WhatsApp settings.', 'error');
    } finally {
      setSavingWa(false);
    }
  };

  const handleAiSave = async (e) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      const res = await settingsApi.update({
        aiProvider: waSettings.aiProvider,
        aiModel: waSettings.aiModel,
        aiApiKey: waSettings.aiApiKey,
        aiBaseUrl: waSettings.aiBaseUrl,
      });
      if (res.settings) {
        setWaSettings((prev) => ({
          ...prev,
          ...res.settings,
          aiApiKey: '',
        }));
      }
      showToast('AI Agent provider settings saved!');
    } catch (err) {
      showToast(err.message || 'Failed to save AI settings.', 'error');
    } finally {
      setSavingAi(false);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setAddingStaff(true);
    try {
      const res = await authApi.addStaff(staffForm);
      setStaffList((prev) => [res.staff, ...prev]);
      setStaffForm({ name: '', email: '', password: '', role: 'staff', phone: '' });
      showToast(`Added ${res.staff.name} (${res.staff.role}).`);
    } catch (err) {
      showToast(err.message || 'Could not add staff account.', 'error');
    } finally {
      setAddingStaff(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Shop & Account Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          {SHOP_CONFIG.name} · Configure WhatsApp alerts, password, and staff accounts
        </p>
      </div>

      {admin?.role !== 'staff' && <ItemsManager />}

      {/* WhatsApp Notification Settings Card */}
      <form
        onSubmit={handleWhatsAppSave}
        className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                WhatsApp Customer Notifications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Notify customers from the Admin&apos;s WhatsApp number whenever order status changes
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold">
            <input
              type="checkbox"
              checked={waSettings.whatsappEnabled}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, whatsappEnabled: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-emerald-600"
            />
            <span>Enable WhatsApp Alerts</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Admin&apos;s WhatsApp Number
            </label>
            <input
              type="tel"
              value={waSettings.adminWhatsappNumber}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, adminWhatsappNumber: e.target.value }))
              }
              placeholder="e.g. 9876543210"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Included in messages & Customer Portal contact button
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Country Code
            </label>
            <input
              type="text"
              value={waSettings.defaultCountryCode}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, defaultCountryCode: e.target.value }))
              }
              placeholder="91"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Delivery Mode
            </label>
            <select
              value={waSettings.whatsappProvider}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, whatsappProvider: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              <option value="whatsapp_web">Admin WhatsApp QR Link (Auto-Send Free)</option>
              <option value="direct">Admin WhatsApp App / Web (1-Tap Send)</option>
              <option value="meta_cloud">Meta WhatsApp Cloud API (Auto-Send)</option>
              <option value="webhook">Custom Webhook / Gateway (Auto-Send)</option>
            </select>
          </div>
        </div>

        {/* QR Code Link Panel for whatsapp_web */}
        {waSettings.whatsappProvider === 'whatsapp_web' && (
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 flex flex-col md:flex-row items-center justify-between gap-5">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                {waLive.connected ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
                    <Wifi className="w-3.5 h-3.5" />
                    Connected: +{waLive.linkedPhone} ({waLive.linkedName})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-xs font-bold">
                    <WifiOff className="w-3.5 h-3.5" />
                    {waLive.state === 'qr'
                      ? 'Scan QR Code with Admin WhatsApp'
                      : waLive.state === 'connecting'
                      ? 'Connecting to WhatsApp...'
                      : 'Not Linked Yet'}
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {waLive.connected
                  ? 'Automatic WhatsApp notifications are active! Customers will receive messages directly from this linked WhatsApp number whenever an order status updates.'
                  : 'Link your WhatsApp number once (WhatsApp on phone → Settings / 3-dots → Linked Devices → Link a Device) to send automatic background WhatsApp updates to customers.'}
              </p>

              {waLive.lastError && !waLive.connected && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {waLive.lastError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {!waLive.connected ? (
                  <button
                    type="button"
                    disabled={connectingQr}
                    onClick={() => handleConnectQr(waLive.state === 'qr')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-60"
                  >
                    {waLive.state === 'qr' ? (
                      <RefreshCw className="w-3.5 h-3.5" />
                    ) : (
                      <QrCode className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {connectingQr
                        ? 'Starting WhatsApp...'
                        : waLive.state === 'qr'
                        ? 'Refresh QR Code'
                        : 'Generate QR & Link Admin WhatsApp'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDisconnectQr}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    <WifiOff className="w-3.5 h-3.5" />
                    Unlink Admin WhatsApp
                  </button>
                )}
              </div>

              {!waLive.connected && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Or link with phone number (no QR)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="tel"
                      value={pairPhone}
                      onChange={(e) => setPairPhone(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                      placeholder="WhatsApp number"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                    />
                    <button
                      type="button"
                      disabled={connectingQr || pairPhone.replace(/\D/g, '').length < 10}
                      onClick={() => handleConnectQr(true, pairPhone)}
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-50"
                    >
                      Get Code
                    </button>
                  </div>
                  {waLive.pairingCode && (
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300">
                      <div className="text-2xl font-black tracking-[0.3em] text-slate-900 dark:text-white">
                        {waLive.pairingCode}
                      </div>
                      <p className="text-xs text-slate-500">
                        On the phone: Linked devices → Link a device → Link with phone number instead → enter this code.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {waLive.state === 'qr' && waLive.qrDataUrl && !waLive.connected && (
              <div className="bg-white p-3 rounded-2xl shadow-card border border-slate-200 shrink-0 text-center">
                <img
                  src={waLive.qrDataUrl}
                  alt="Scan with WhatsApp Linked Devices"
                  className="w-48 h-48 object-contain"
                />
                <span className="text-[11px] font-bold text-slate-600 block mt-1.5">
                  Scan via WhatsApp → Linked Devices
                </span>
              </div>
            )}
          </div>
        )}

        {/* Trigger Toggles */}
        <div className="flex flex-wrap items-center gap-5 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={waSettings.notifyOnOrderCreated !== false}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, notifyOnOrderCreated: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span>Notify on New Order Created (Order Confirmation)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={waSettings.notifyOnOrderStatusChange}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, notifyOnOrderStatusChange: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span>Notify on Order Status Change (Ready for Pickup, Delivered, etc.)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={waSettings.notifyOnItemStatusChange}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, notifyOnItemStatusChange: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span>Notify on Every Individual Garment Status Change</span>
          </label>
        </div>

        {/* Conditional Provider Credentials */}
        {waSettings.whatsappProvider === 'meta_cloud' && (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Meta Phone Number ID
              </label>
              <input
                type="text"
                value={waSettings.metaPhoneNumberId}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, metaPhoneNumberId: e.target.value }))
                }
                placeholder="e.g. 123456789012345"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Meta Access Token {waSettings.hasMetaAccessToken && '(Saved)'}
              </label>
              <input
                type="password"
                value={waSettings.metaAccessToken}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, metaAccessToken: e.target.value }))
                }
                placeholder={waSettings.hasMetaAccessToken ? 'Leave blank to keep existing' : 'EAAG...'}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Approved Template Name (Optional)
              </label>
              <input
                type="text"
                value={waSettings.metaTemplateName}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, metaTemplateName: e.target.value }))
                }
                placeholder="Blank = free-form text"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>
        )}

        {waSettings.whatsappProvider === 'webhook' && (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Webhook POST URL (Wati / Interakt / Twilio / n8n)
              </label>
              <input
                type="url"
                value={waSettings.webhookUrl}
                onChange={(e) => setWaSettings((s) => ({ ...s, webhookUrl: e.target.value }))}
                placeholder="https://your-gateway.example.com/whatsapp"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Webhook Secret / Bearer Token {waSettings.hasWebhookSecret && '(Saved)'}
              </label>
              <input
                type="password"
                value={waSettings.webhookSecret}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, webhookSecret: e.target.value }))
                }
                placeholder={waSettings.hasWebhookSecret ? 'Leave blank to keep existing' : 'Optional secret'}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            In <strong>1-Tap Send</strong> mode, changing order status opens a ready-to-send
            WhatsApp message directly from the admin&apos;s own WhatsApp app.
          </p>
          <button
            type="submit"
            disabled={savingWa}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md disabled:opacity-60 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{savingWa ? 'Saving...' : 'Save WhatsApp Settings'}</span>
          </button>
        </div>
      </form>

      {/* AI Agent Provider (ChatGPT-Style Assistant) */}
      <form
        onSubmit={handleAiSave}
        className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-400 flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                AI Agent Engine (ChatGPT-Style Assistant)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connect a free AI API (Groq / Google Gemini / OpenRouter / local Ollama) for ChatGPT-level conversation, with automatic in-house fallback
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/admin/agent')}
            className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline self-start sm:self-auto"
          >
            Open AI Agent →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              AI Provider
            </label>
            <select
              value={waSettings.aiProvider}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, aiProvider: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              <option value="groq">Groq — Llama 3.3 70B (Free & Ultra-Fast)</option>
              <option value="gemini">Google Gemini 2.5 Flash (Free Tier)</option>
              <option value="openrouter">OpenRouter (Free Models)</option>
              <option value="ollama">Ollama (Localhost Free — No Key)</option>
              <option value="inhouse">Built-In Xpress NLP (No External API)</option>
            </select>
          </div>

          {waSettings.aiProvider !== 'inhouse' && waSettings.aiProvider !== 'ollama' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Free API Key {waSettings.hasAiApiKey && '(Saved)'}
              </label>
              <input
                type="password"
                value={waSettings.aiApiKey}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, aiApiKey: e.target.value }))
                }
                placeholder={
                  waSettings.hasAiApiKey ? 'Leave blank to keep saved key' : 'Paste your free API key'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          )}

          {waSettings.aiProvider !== 'inhouse' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Model Name (Optional)
              </label>
              <input
                type="text"
                value={waSettings.aiModel}
                onChange={(e) =>
                  setWaSettings((s) => ({ ...s, aiModel: e.target.value }))
                }
                placeholder={
                  waSettings.aiProvider === 'groq'
                    ? 'llama-3.3-70b-versatile'
                    : waSettings.aiProvider === 'gemini'
                    ? 'gemini-2.5-flash'
                    : waSettings.aiProvider === 'openrouter'
                    ? 'meta-llama/llama-3.3-70b-instruct:free'
                    : 'llama3.2'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          )}
        </div>

        {(waSettings.aiProvider === 'ollama' || waSettings.aiProvider === 'openai_compatible') && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Base URL
            </label>
            <input
              type="url"
              value={waSettings.aiBaseUrl}
              onChange={(e) =>
                setWaSettings((s) => ({ ...s, aiBaseUrl: e.target.value }))
              }
              placeholder="http://127.0.0.1:11434"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Get a free key in 30s:</span>
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-sky-400 hover:underline"
            >
              Groq Free Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-sky-400 hover:underline"
            >
              Google Gemini Free Key <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-sky-400 hover:underline"
            >
              OpenRouter Free Key <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <button
            type="submit"
            disabled={savingAi}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2557] hover:bg-blue-700 text-white text-sm font-bold shadow-md disabled:opacity-60 shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{savingAi ? 'Saving...' : 'Save AI Settings'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Password */}
        <form
          onSubmit={handleProfileSave}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-sky-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Profile & Security
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Change your display name or update your login password
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Shop / staff mobile"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Current Password (to change password)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                New Password
              </label>
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-glow disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Staff Directory & Creation */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Staff Accounts ({staffList.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Team members with Admin Panel access
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {staffList.map((member) => (
              <div
                key={member._id || member.id}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{member.name}</div>
                  <div className="text-slate-500 dark:text-slate-400">{member.email}</div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-sky-300 font-bold capitalize">
                  <ShieldCheck className="w-3 h-3" />
                  {member.role}
                </span>
              </div>
            ))}
          </div>

          {admin?.role === 'owner' && (
            <form
              onSubmit={handleAddStaff}
              className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-teal-600" />
                Add New Staff Member
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  placeholder="Staff Name *"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  required
                />
                <input
                  type="email"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  placeholder="Staff Email *"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  required
                />
                <input
                  type="password"
                  minLength={6}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="Initial Password *"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  required
                />
                <select
                  value={staffForm.role}
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="staff">Counter Staff</option>
                  <option value="manager">Shop Manager</option>
                  <option value="owner">Co-Owner</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={addingStaff}
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {addingStaff ? 'Adding Staff...' : 'Create Staff Account'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Shop Rate Policy Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {SHOP_CONFIG.name} · {SHOP_CONFIG.fullLocation}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Free Pickup & Delivery within 5 KM · ₹100 within 10 KM · ₹50/KM Local · 24H Express
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0"
        >
          View Live Customer Rate Card
        </button>
      </div>
    </div>
  );
}
