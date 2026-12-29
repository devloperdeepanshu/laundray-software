import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bot,
  Send,
  Sparkles,
  Printer,
  ArrowUpRight,
  Mic,
  MicOff,
  RotateCcw,
  Settings,
  User,
  Wallet,
  ShoppingBag,
} from 'lucide-react';
import { agentApi, settingsApi } from '../../services/api';
import { formatCurrency, formatDate } from '../../config/constants';
import StatusBadge from '../../components/common/StatusBadge';
import GarmentVisual from '../../components/common/GarmentVisual';
import { useToast } from '../../context/ToastContext';

const QUICK_PROMPTS = [
  "Show today's orders",
  'Pending payment orders',
  "Today's revenue & summary",
  'Ready for pickup orders',
  'Price of saree steam iron and lehenga dry clean',
  'Create order for Rahul 9876543210 with 2 shirt wash & iron and 1 blazer dry clean',
];

function renderFormattedText(text) {
  return String(text || '')
    .split('\n')
    .map((line, idx) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
      return (
        <div key={idx} className={line === '' ? 'h-2' : 'leading-relaxed'}>
          {parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={i} className="font-extrabold text-slate-900 dark:text-white">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            if (part.startsWith('`') && part.endsWith('`')) {
              return (
                <code
                  key={i}
                  className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[11px] font-mono"
                >
                  {part.slice(1, -1)}
                </code>
              );
            }
            return <span key={i}>{part}</span>;
          })}
        </div>
      );
    });
}

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text:
    'Namaste! I am your **Xpress ChatGPT-Style AI Agent**.\n' +
    'Chat naturally in **English or Hinglish** to **create orders**, **find orders**, **read order lists**, **update statuses**, **collect payments**, or **check revenue**.\n' +
    'Connect a free **Groq** or **Google Gemini** key in **Settings** anytime for full ChatGPT-level reasoning (with automatic in-house fallback).',
};

export default function AiAgentPage() {
  const { showToast } = useToast();
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [agentContext, setAgentContext] = useState(null);
  const [activeEngine, setActiveEngine] = useState('Xpress NLP Engine');
  const [listening, setListening] = useState(false);
  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    let active = true;
    settingsApi
      .get()
      .then((res) => {
        if (!active || !res?.settings) return;
        const s = res.settings;
        if (s.aiProvider && s.aiProvider !== 'inhouse') {
          setActiveEngine(s.aiModel ? `${s.aiProvider} · ${s.aiModel}` : s.aiProvider);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const submitPrompt = async (promptText) => {
    const clean = String(promptText || input).trim();
    if (!clean || sending) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const history = messages
      .filter((m) => m.id !== 'welcome' && m.text)
      .slice(-8)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await agentApi.sendPrompt(clean, {
        ...(agentContext || {}),
        history,
      });
      setAgentContext(res.context || null);
      if (res.providerUsed) {
        setActiveEngine(
          res.modelUsed && res.providerUsed !== 'inhouse'
            ? `${res.providerUsed} · ${res.modelUsed}`
            : res.modelUsed || res.providerUsed
        );
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          intent: res.intent,
          text: res.reply,
          data: res.data || null,
        },
      ]);
    } catch (err) {
      showToast(err.message || 'AI Agent request failed.', 'error');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: `Error: ${err.message || 'Could not process request.'}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = () => {
    if (!SpeechRecognition) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setAgentContext(null);
    setInput('');
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-9.5rem)] lg:h-[calc(100dvh-7rem)] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-soft overflow-hidden">
      {/* Agent Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-[#0F2557]/5 via-blue-50/40 to-teal-50/40 dark:from-slate-900 dark:to-slate-900">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0F2557] to-blue-600 text-lime-300 flex items-center justify-center shadow">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Xpress AI Agent
              </h1>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {activeEngine}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Create orders, search orders, read lists, update status & collect payments via prompt
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/admin/settings"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Configure Free AI API Key"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI Key</span>
          </Link>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F8FAFD] dark:bg-[#0B1120]/40">
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="w-8 h-8 rounded-xl bg-[#0F2557] text-lime-300 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4" />
              </div>
            )}

            <div
              className={`max-w-[88%] sm:max-w-[78%] space-y-3 ${
                msg.role === 'user'
                  ? 'bg-[#1D4ED8] text-white px-4 py-3 rounded-2xl rounded-tr-sm shadow-sm text-xs sm:text-sm font-medium'
                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-4 py-3.5 rounded-2xl rounded-tl-sm shadow-soft text-xs sm:text-sm text-slate-700 dark:text-slate-200'
              }`}
            >
              <div>{msg.role === 'user' ? msg.text : renderFormattedText(msg.text)}</div>

              {/* Structured Order Card */}
              {msg.data?.order && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-[#0F2557] dark:text-sky-300">
                        {msg.data.order.orderId}
                      </span>
                      <StatusBadge status={msg.data.order.status} size="xs" />
                      <StatusBadge status={msg.data.order.paymentStatus} size="xs" />
                    </div>
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {formatCurrency(msg.data.order.totalBill)}
                    </span>
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {msg.data.order.customerName} ({msg.data.order.customerMobile}) · Due{' '}
                    {formatDate(msg.data.order.expectedDeliveryDate)}
                  </div>

                  <div className="space-y-1.5">
                    {(msg.data.order.items || []).map((item, idx) => (
                      <div
                        key={item._id || idx}
                        className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GarmentVisual category={item.category} size="sm" />
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 dark:text-slate-100 truncate block">
                              {item.quantity}x {item.name}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {item.serviceType} · {item.status}
                            </span>
                          </div>
                        </div>
                        <span className="font-bold shrink-0">
                          {formatCurrency(item.totalPrice)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to={`/admin/orders/${msg.data.order.orderId}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F2557] text-white text-xs font-bold"
                    >
                      <span>Open Order</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to={`/admin/orders/${msg.data.order.orderId}?printTags=1`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 text-xs font-bold border border-blue-200 dark:border-blue-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Tags</span>
                    </Link>
                  </div>
                </div>
              )}

              {/* Structured Orders List */}
              {Array.isArray(msg.data?.orders) &&
                msg.data.orders.length > 0 &&
                (!msg.data.order || msg.data.orders.length > 1) && (
                  <div className="space-y-2">
                    {msg.data.orders.map((ord) => (
                      <div
                        key={ord._id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-xs text-[#0F2557] dark:text-sky-300">
                              {ord.orderId}
                            </span>
                            <StatusBadge status={ord.status} size="xs" />
                            <StatusBadge status={ord.paymentStatus} size="xs" />
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {ord.customerName} ({ord.customerMobile}) · {ord.items?.length || 0}{' '}
                            item(s) · Due {formatDate(ord.expectedDeliveryDate)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right mr-1">
                            <div className="text-xs font-extrabold">
                              {formatCurrency(ord.totalBill)}
                            </div>
                            {ord.remainingPayment > 0 && (
                              <div className="text-[10px] font-bold text-rose-600">
                                Due {formatCurrency(ord.remainingPayment)}
                              </div>
                            )}
                          </div>
                          <Link
                            to={`/admin/orders/${ord.orderId}?printTags=1`}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-600"
                            title="Print Tags"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to={`/admin/orders/${ord.orderId}`}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0F2557] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            Open <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              {/* Structured Customers List */}
              {Array.isArray(msg.data?.customers) && msg.data.customers.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {msg.data.customers.map((c) => (
                    <Link
                      key={c._id}
                      to={`/admin/customers/${c.customerId}`}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-blue-400 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-blue-600" />
                          {c.name}
                        </span>
                        <span className="text-[10px] font-bold text-blue-600">{c.customerId}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {c.mobile} · {c.totalOrders || 0} orders · Spent{' '}
                        {formatCurrency(c.totalSpent)}
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {/* Structured Dashboard Stats Card */}
              {msg.data?.stats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                    <div className="text-[10px] font-bold text-blue-600">Today&apos;s Revenue</div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(msg.data.stats.todaysRevenue)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
                    <div className="text-[10px] font-bold text-teal-600">Monthly Revenue</div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(msg.data.stats.monthlyRevenue)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                    <div className="text-[10px] font-bold text-amber-600 flex items-center gap-1">
                      <ShoppingBag className="w-3 h-3" /> Ready Pickup
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {msg.data.stats.readyForPickup}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                    <div className="text-[10px] font-bold text-rose-600 flex items-center gap-1">
                      <Wallet className="w-3 h-3" /> Pending Due
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(msg.data.stats.pendingPayments)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 pl-2">
            <Sparkles className="w-4 h-4 text-blue-600 animate-spin" />
            <span>AI Agent is processing your request...</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Prompt Chips */}
      <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => submitPrompt(q)}
            className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-[11px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Prompt Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt();
        }}
        className="p-3 sm:p-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
      >
        {SpeechRecognition && (
          <button
            type="button"
            onClick={toggleVoice}
            className={`p-3 rounded-xl border transition-colors shrink-0 ${
              listening
                ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title={listening ? 'Stop voice input' : 'Speak prompt'}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            agentContext?.pendingAction === 'CREATE_ORDER'
              ? 'Reply with the missing info (or say "cancel")...'
              : 'Ask AI Agent: e.g. "Create order for Aarav 9876543210 2 shirt wash & iron" or "Today\'s orders"...'
          }
          className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
        />

        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="px-4 sm:px-5 py-3 rounded-xl bg-gradient-to-r from-[#0F2557] to-blue-600 hover:from-blue-700 hover:to-blue-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-glow disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
