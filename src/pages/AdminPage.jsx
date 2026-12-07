import React, { useEffect, useState } from 'react';
import {
  Bot, Copy, Database, ExternalLink, Gift, Heart, Mic, Pause, Play, Plus, Radio, RefreshCw,
  RotateCcw, Save, Search, SkipForward, Sliders, Smartphone, Trash2, Upload, Users, Volume2, Wifi, WifiOff, AlertTriangle, Edit3
} from 'lucide-react';

const LETTERS = ['A', 'B', 'C', 'D'];
const GAME_MODE_META = [
  { id: 'mixed', label: 'Đấu Trí Online (4 trong 1)', badge: '4 trong 1', summary: 'Bốc ngẫu nhiên cả 4 game • Quà đồng nhất: x2 • x3 • 🛡️ Khiên • x5 ⭐' },
  { id: 'quiz', label: 'Trắc nghiệm A/B/C/D', badge: 'Quiz', summary: '50/50 (Tim) • Quà: x2 • x3 • 🛡️ Khiên • x5' },
  { id: 'word_scramble', label: 'Sắp xếp từ', badge: 'Ghép chữ', summary: '+10 tim mở chữ • Quà: x2 • x3 • 🛡️ Khiên • x5' },
  { id: 'vi_to_en', label: 'Dịch Việt → Anh', badge: 'Việt-Anh', summary: '+10 tim mở chữ • Quà: x2 • x3 • 🛡️ Khiên • x5' },
  { id: 'hidden_word', label: 'Lật ô chữ', badge: 'Ô chữ ẩn', summary: 'Tự lật theo giây & +10 tim mở chữ • Quà: x2 • x3 • 🛡️ Khiên • x5' }
];
const QUESTION_TYPE_META = GAME_MODE_META.filter(m => m.id !== 'mixed');

function makeEmptyQuestion(type = 'quiz', category = 'Kiến thức chung') {
  return {
    type,
    category,
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    answer: '',
    hint: '',
    promptVi: '',
    partOfSpeech: ''
  };
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Yêu cầu thất bại');
  return data;
}

export default function AdminPage() {
  const [tiktok, setTiktok] = useState({ connected: false, connecting: false, username: '', viewerCount: 0, error: null });
  const [usernameInput, setUsernameInput] = useState('');
  const [game, setGame] = useState(null);
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  const [categoriesByMode, setCategoriesByMode] = useState({});
  const [questionCountsByMode, setQuestionCountsByMode] = useState({});
  const [questions, setQuestions] = useState([]);
  const [botEnabled, setBotEnabled] = useState(false);
  const [botAllowGifts, setBotAllowGifts] = useState(true);
  const [botStatus, setBotStatus] = useState(null);
  const [musicTracks, setMusicTracks] = useState([]);
  const [speaker, setSpeaker] = useState({ activeId: null, count: 0 });
  const [lanIps, setLanIps] = useState([]);
  const [logs, setLogs] = useState([]);

  const [simName, setSimName] = useState('');
  const [simWordComment, setSimWordComment] = useState('');
  const [voiceTestText, setVoiceTestText] = useState('^Xin chào các bạn đang xem livestream! | Hãy tham gia bình luận để giành top 1 ngay nào!');
  const [searchQ, setSearchQ] = useState('');
  const [questionModeFilter, setQuestionModeFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('live');
  const [editingVoiceMode, setEditingVoiceMode] = useState('quiz');
  const [ttsLocalStatus, setTtsLocalStatus] = useState(null);
  const [deletedLiveIds, setDeletedLiveIds] = useState(() => new Set());
  const [toast, setToast] = useState(null);

  // Add/Edit Question state
  const [newQ, setNewQ] = useState(() => makeEmptyQuestion('quiz', 'Kiến thức chung'));
  const [editingQ, setEditingQ] = useState(null);

  // Import state
  const [importFormat, setImportFormat] = useState('csv');
  const [importText, setImportText] = useState('');
  const [importResult, setImportResult] = useState('');

  const notify = (msg, isError = false) => {
    setToast({ msg, isError, id: Date.now() });
    setTimeout(() => setToast(prev => (prev?.msg === msg ? null : prev)), 2800);
  };

  const refreshTtsStatus = async () => {
    try {
      const st = await api('/api/tts/status');
      setTtsLocalStatus(st?.local || null);
    } catch {
      setTtsLocalStatus(null);
    }
  };

  const loadAll = async () => {
    try {
      const [st, qd] = await Promise.all([api('/api/state'), api('/api/questions')]);
      void refreshTtsStatus();
      setTiktok(st.tiktok);
      setGame(st.game);
      setSettings(st.settings);
      setBotEnabled(st.botCrowdEnabled);
      setBotAllowGifts(st.botCrowdGifts !== false);
      setBotStatus(st.botStatus || null);
      setMusicTracks(st.musicTracks || []);
      setSpeaker(st.speaker || { activeId: null, count: 0 });
      setLanIps(st.lanIps || []);
      setLogs(st.logs || []);
      setQuestions(qd.questions || []);
      setCategories(qd.categories || []);
      setCategoriesByMode(qd.categoriesByMode || st.categoriesByMode || {});
      setQuestionCountsByMode(qd.questionCountsByMode || st.questionCountsByMode || {});
      if (st.settings?.gameMode) {
        setEditingVoiceMode(st.settings.gameMode);
      }
    } catch (err) {
      notify(err.message, true);
    }
  };

  useEffect(() => {
    loadAll();
    let ws;
    let timer;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}`);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'tiktok_status') setTiktok(msg.data);
          else if (msg.type === 'bot_status') {
            setBotEnabled(msg.data.enabled);
            if (typeof msg.data.allowGifts === 'boolean') setBotAllowGifts(msg.data.allowGifts);
            setBotStatus(msg.data);
          }
          else if (msg.type === 'speaker') setSpeaker(msg.data);
          else if (msg.type === 'state') setGame(msg.data);
          else if (msg.type === 'log') setLogs(prev => [msg.data, ...prev].slice(0, 50));
        } catch {}
      };
      ws.onclose = () => { if (!disposed) timer = setTimeout(connect, 2000); };
    };
    connect();
    return () => {
      disposed = true;
      clearTimeout(timer);
      try { ws?.close(); } catch {}
    };
  }, []);

  const copyLink = (host) => {
    const port = window.location.port ? `:${window.location.port}` : '';
    const url = `http://${host}${port}/play`;
    navigator.clipboard?.writeText(url).then(() => notify(`Đã copy: ${url}`)).catch(() => notify(url));
  };

  const handleConnect = async () => {
    if (!usernameInput.trim()) return notify('Vui lòng nhập @username TikTok', true);
    try {
      await api('/api/tiktok/connect', { method: 'POST', body: JSON.stringify({ username: usernameInput.trim() }) });
      notify(`Đã kết nối @${usernameInput.trim()}`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleControl = async (action) => {
    try {
      await api('/api/game/control', { method: 'POST', body: JSON.stringify({ action }) });
      notify('Đã gửi lệnh điều khiển');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSimulate = async (type, payload = {}) => {
    try {
      const res = await api('/api/simulate', { method: 'POST', body: JSON.stringify({ type, payload }) });
      if (type === 'botCrowd') {
        setBotEnabled(res.botCrowdEnabled);
        if (typeof res.botCrowdGifts === 'boolean') setBotAllowGifts(res.botCrowdGifts);
      }
      if (res.botStatus) setBotStatus(res.botStatus);
      if (type === 'voiceTest') notify('Đã phát giọng MC tới màn hình /play');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveSettings = async () => {
    try {
      const updated = await api('/api/settings', { method: 'PUT', body: JSON.stringify(settings) });
      setSettings(updated);
      notify('Đã lưu cài đặt Game & Âm thanh!');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleUpdateEnabledModes = async (nextEnabled) => {
    if (!settings || nextEnabled.length === 0) return;
    const nextGameMode = nextEnabled.length > 1 ? 'mixed' : nextEnabled[0];
    try {
      const updated = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabledGameModes: nextEnabled,
          gameMode: nextGameMode,
          enabledCategories: []
        })
      });
      setSettings(updated);
      setEditingVoiceMode(nextGameMode);
      setQuestionModeFilter(nextGameMode);
      setNewQ(makeEmptyQuestion(nextEnabled.length === 1 ? nextEnabled[0] : 'quiz', newQ.category || 'Kiến thức chung'));
      if (nextEnabled.length === 1) {
        const modeLabel = GAME_MODE_META.find(m => m.id === nextEnabled[0])?.label || nextEnabled[0];
        notify(`Đã chuyển sang chế độ đơn: ${modeLabel}`);
      } else {
        notify(`Đã bật ${nextEnabled.length} game (Đấu Trí Online)`);
      }
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleToggleGameMode = (modeId) => {
    const playableIds = GAME_MODE_META.filter(m => m.id !== 'mixed').map(m => m.id);
    const current = Array.isArray(settings?.enabledGameModes) && settings.enabledGameModes.length > 0
      ? settings.enabledGameModes.filter(id => playableIds.includes(id))
      : (activeGameMode === 'mixed' ? playableIds : [activeGameMode]);

    if (current.includes(modeId)) {
      if (current.length <= 1) {
        notify('Phải chọn ít nhất 1 game để chơi!', true);
        return;
      }
      handleUpdateEnabledModes(current.filter(id => id !== modeId));
    } else {
      handleUpdateEnabledModes(playableIds.filter(id => current.includes(id) || id === modeId));
    }
  };

  const handleSelectAllGameModes = () => {
    const playableIds = GAME_MODE_META.filter(m => m.id !== 'mixed').map(m => m.id);
    handleUpdateEnabledModes(playableIds);
  };

  const refreshQuestionBank = async () => {
    const qd = await api('/api/questions');
    setQuestions(qd.questions || []);
    setCategories(qd.categories || []);
    setCategoriesByMode(qd.categoriesByMode || {});
    setQuestionCountsByMode(qd.questionCountsByMode || {});
  };

  const buildQuestionPayload = (form) => {
    const t = form.type || 'quiz';
    if (t === 'word_scramble' || t === 'hidden_word') {
      return {
        type: t,
        category: form.category,
        answer: form.answer,
        hint: form.hint || ''
      };
    }
    if (t === 'vi_to_en') {
      return {
        type: 'vi_to_en',
        category: form.category,
        promptVi: form.promptVi,
        partOfSpeech: form.partOfSpeech || '',
        answer: form.answer
      };
    }
    return {
      type: 'quiz',
      category: form.category,
      question: form.question,
      options: form.options,
      correctIndex: form.correctIndex
    };
  };

  const handleAddQuestion = async () => {
    try {
      const payload = buildQuestionPayload(newQ);
      await api('/api/questions', { method: 'POST', body: JSON.stringify(payload) });
      await refreshQuestionBank();
      setNewQ(makeEmptyQuestion(payload.type, newQ.category));
      notify('Đã thêm câu hỏi mới!');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingQ) return;
    try {
      const payload = buildQuestionPayload(editingQ);
      await api(`/api/questions/${encodeURIComponent(editingQ.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      await refreshQuestionBank();
      setEditingQ(null);
      notify('Đã cập nhật câu hỏi!');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteQuestion = async (id, { fromLive = false } = {}) => {
    try {
      await api(`/api/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshQuestionBank();
      setDeletedLiveIds(prev => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      notify(fromLive ? 'Đã xóa vĩnh viễn khỏi kho — màn Play vẫn chạy hết lượt câu này' : 'Đã xóa câu hỏi');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleImport = async () => {
    if (!importText.trim()) return notify('Vui lòng dán hoặc chọn file CSV/JSON', true);
    try {
      const res = await api('/api/questions/import', {
        method: 'POST',
        body: JSON.stringify({ format: importFormat, content: importText })
      });
      const errMsg = res.errors?.length ? ` | Lỗi: ${res.errors.slice(0, 3).join('; ')}` : '';
      setImportResult(`Đã nhập ${res.added} câu, bỏ qua ${res.skipped} dòng lỗi.${errMsg}`);
      await refreshQuestionBank();
      notify(res.added > 0 ? `Nhập thành công ${res.added} câu!` : 'Không có câu hỏi hợp lệ nào!', res.added === 0);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const PLAYABLE_MODES = GAME_MODE_META.filter(m => m.id !== 'mixed');
  const activeGameMode = settings?.gameMode || game?.gameMode || 'quiz';
  const selectedGameModes = Array.isArray(settings?.enabledGameModes) && settings.enabledGameModes.length > 0
    ? settings.enabledGameModes.filter(id => PLAYABLE_MODES.some(m => m.id === id))
    : (activeGameMode === 'mixed' ? PLAYABLE_MODES.map(m => m.id) : [activeGameMode]);
  const hasWordModeEnabled = selectedGameModes.some(m => m !== 'quiz');
  const hasHiddenModeEnabled = selectedGameModes.includes('hidden_word');
  const hasQuizModeEnabled = selectedGameModes.includes('quiz');
  const isMixedActive = selectedGameModes.length > 1;
  const modeSwitchBlocked = Boolean(game?.running && !['IDLE', 'LOBBY'].includes(game?.phase));
  const activeModeCategories = categoriesByMode[activeGameMode] || categories;

  const filteredQuestions = questions.filter(q => {
    const qType = q.type || 'quiz';
    if (questionModeFilter !== 'all' && qType !== questionModeFilter) return false;
    if (!searchQ.trim()) return true;
    const needle = searchQ.toLowerCase();
    const haystack = [
      q.id,
      q.category,
      q.question,
      q.answer,
      q.hint,
      q.promptVi
    ].filter(Boolean).join(' ').toLowerCase();
    return haystack.includes(needle);
  });

  return (
    <div className="min-h-screen bg-[#0c0e18] text-slate-100 pb-12">
      {/* Topbar */}
      <header className="bg-[#131726] border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
            🎮 TikTok Live Kahoot! — Bảng Quản Trị
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Kết nối TikTok Live v2.5 • Giọng MC Neural tự nhiên • Giao diện 9:16 React + Motion
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/play"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg"
          >
            <ExternalLink className="w-4 h-4" /> Mở màn hình 9:16
          </a>
          {lanIps.length > 0 && (
            <button
              onClick={() => copyLink(lanIps[0])}
              className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold px-3.5 py-2 rounded-lg cursor-pointer"
              title={`Mở trên Safari iPhone/iPad cùng Wi-Fi: http://${lanIps[0]}:${window.location.port || '3000'}/play`}
            >
              <Smartphone className="w-4 h-4" /> Copy link iPhone ({lanIps[0]})
            </button>
          )}
          <button
            onClick={() => copyLink('lvh.me')}
            className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold px-3.5 py-2 rounded-lg cursor-pointer"
          >
            <Copy className="w-4 h-4 text-amber-400" /> Copy link LIVE Studio (lvh.me)
          </button>
          <button
            onClick={() => api('/api/stage/reload', { method: 'POST' }).then(() => notify('Đã tải lại màn hình live'))}
            className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold px-3.5 py-2 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-cyan-400" /> Tải lại trang live
          </button>
        </div>
      </header>

      {/* Multi-stage audio warning */}
      {speaker.count > 1 && (
        <div className="max-w-[1400px] mx-auto px-5 mt-4">
          <div className="flex items-center gap-3 bg-amber-500/15 border border-amber-400/50 text-amber-200 px-4 py-3 rounded-xl text-sm font-semibold">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            Đang mở {speaker.count} màn hình /play cùng lúc. Hệ thống tự động chỉ cho màn hình mở sau cùng phát tiếng để tránh vang 2 giọng.
          </div>
        </div>
      )}

      {/* Functional Navigation Tabs */}
      <nav className="max-w-[1400px] mx-auto px-5 mt-4">
        <div className="inline-flex flex-wrap gap-2 bg-[#151929] border border-slate-800 rounded-2xl p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'live'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Radio className="w-4 h-4" />
            Điều hành Live
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              tiktok.connected ? 'bg-emerald-500/25 text-emerald-200' : 'bg-slate-800 text-slate-300'
            }`}>
              {game?.phase || 'IDLE'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Cài đặt Game &amp; Âm thanh
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800/80 text-violet-200">
              {GAME_MODE_META.find(m => m.id === activeGameMode)?.badge || activeGameMode}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'questions'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Database className="w-4 h-4" />
            Kho Câu Hỏi
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800/80 text-cyan-200">
              {questions.length.toLocaleString('vi-VN')}
            </span>
          </button>
        </div>
      </nav>

      <main className="max-w-[1400px] mx-auto px-5 mt-4">
        {activeTab === 'live' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column (6 cols): TikTok Connect + Game Loop Controls */}
            <div className="lg:col-span-6 flex flex-col gap-5">
          {/* 1. TikTok Connect */}
          <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-extrabold text-sm">1. Kết nối TikTok Live</h2>
              <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${
                tiktok.connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700/60 text-slate-300'
              }`}>
                {tiktok.connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {tiktok.connected ? `@${tiktok.username} (${tiktok.viewerCount} mắt)` : tiktok.connecting ? 'Đang kết nối...' : 'Chưa kết nối'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                value={usernameInput}
                onChange={e => setUsernameInput(e.target.value)}
                placeholder="Nhập @username đang live..."
                className="flex-1 bg-[#0c0f1a] border border-slate-700 rounded-lg px-3 py-2 text-sm"
              />
              <button onClick={handleConnect} className="bg-violet-600 hover:bg-violet-500 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer">
                Kết nối
              </button>
              <button
                onClick={() => api('/api/tiktok/disconnect', { method: 'POST' }).then(() => notify('Đã ngắt kết nối'))}
                className="bg-rose-600 hover:bg-rose-500 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer"
              >
                Ngắt
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-2">
              {tiktok.error ? `⚠️ ${tiktok.error}` : 'Mẹo: Dùng link lvh.me trong TikTok LIVE Studio để tránh lỗi cache localhost.'}
            </p>
          </div>

          {/* 2. Game Loop Controls */}
          <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-extrabold text-sm">2. Điều khiển vòng lặp</h2>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300">
                {game ? (game.paused ? 'Đang tạm dừng' : `Trận ${game.matchNumber} • Câu ${game.questionNumber}/${game.questionsPerMatch} (${game.phase})`) : '—'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {game?.phase === 'LOBBY' ? (
                <button onClick={() => handleControl('start')} className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                  <Play className="w-3.5 h-3.5" /> Bắt đầu game ({game.lobby?.players ?? 0} người)
                </button>
              ) : (
                <button onClick={() => handleControl('lobby')} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                  <Users className="w-3.5 h-3.5" /> Về màn chờ
                </button>
              )}
              <button onClick={() => handleControl('pause')} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                <Pause className="w-3.5 h-3.5" /> Tạm dừng
              </button>
              <button onClick={() => handleControl('resume')} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                <Play className="w-3.5 h-3.5" /> Tiếp tục
              </button>
              <button onClick={() => handleControl('skip')} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                <SkipForward className="w-3.5 h-3.5" /> Qua pha kế
              </button>
              <button onClick={() => handleControl('resetMatch')} className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" /> Reset trận mới
              </button>
            </div>

            {game?.question && (() => {
              const liveQ = game.question;
              const liveFullQ = questions.find(q => q.id === liveQ.id);
              const liveType = liveQ.type || game.gameMode || 'quiz';
              const liveCorrectIdx = liveFullQ?.correctIndex ?? liveQ.correctIndex;
              const isDeletedLive = deletedLiveIds.has(liveQ.id) || (questions.length > 0 && !liveFullQ);
              return (
                <div className="mt-4 bg-[#101423] border border-amber-500/40 rounded-xl p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                          Đang phát live ({game.phase}{game.phase === 'QUESTION' && game.totalMs ? ` • ${Math.round(game.totalMs / 1000)}s` : ''})
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300">{liveType}</span>
                        <span className="text-violet-400">{liveQ.category} • {liveQ.id}</span>
                      </div>
                      {liveType === 'quiz' ? (
                        <>
                          <div className="text-sm font-bold text-white mt-1.5">{liveQ.question}</div>
                          <div className="text-xs text-slate-300 mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                            {liveQ.options?.map((opt, idx) => (
                              <span key={idx} className={idx === liveCorrectIdx ? 'text-emerald-400 font-bold' : ''}>
                                {LETTERS[idx]}. {opt}
                              </span>
                            ))}
                          </div>
                        </>
                      ) : liveType === 'vi_to_en' ? (
                        <>
                          <div className="text-sm font-bold text-white mt-1.5">
                            “{liveQ.promptVi}” {liveQ.partOfSpeech ? `(${liveQ.partOfSpeech})` : ''}
                          </div>
                          <div className="text-xs text-emerald-400 font-bold mt-1">
                            Đáp án: {liveFullQ?.answer || liveQ.answer || '—'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-emerald-400 mt-1.5">
                            Từ khóa: {liveFullQ?.answer || liveQ.answer || '—'}
                          </div>
                          {liveQ.hint && <div className="text-xs text-slate-300 mt-1">Gợi ý: {liveQ.hint}</div>}
                        </>
                      )}
                    </div>
                    {isDeletedLive ? (
                      <span className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 text-amber-300 text-[11px] font-bold">
                        Đã xóa khỏi kho (đang chạy hết lượt)
                      </span>
                    ) : (
                      <button
                        onClick={() => handleDeleteQuestion(liveQ.id, { fromLive: true })}
                        className="shrink-0 inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
                        title="Xóa vĩnh viễn khỏi kho câu hỏi (màn Play vẫn chạy hết lượt câu này)"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa vĩnh viễn
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
          </div>

          {/* Right Column (6 cols): Simulator, Bot Crowd & Live Event Log */}
          <div className="lg:col-span-6 flex flex-col gap-5">
          {/* 3. Simulator & Bot Crowd */}
          <div className="bg-[#151929] border border-violet-500/50 rounded-2xl p-5 shadow-[0_0_25px_rgba(124,58,237,0.12)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-extrabold text-sm">3. Bộ Giả Lập & Bot Khán Giả</h2>
              <button
                onClick={() => handleSimulate('botCrowd', { enabled: !botEnabled, allowGifts: botAllowGifts })}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black cursor-pointer ${
                  botEnabled ? 'bg-rose-600 text-white' : 'bg-amber-400 text-slate-950'
                }`}
              >
                <Bot className="w-4 h-4" />
                {botEnabled ? 'Tắt Bot Khán Giả' : 'Bật Bot Khán Giả'}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 mb-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={botAllowGifts}
                onChange={e => handleSimulate('botCrowd', { allowGifts: e.target.checked })}
              />
              🎁 Cho phép Bot tự động tặng quà
            </label>

            {settings && (
              <div className="mb-3 bg-[#0c0f1a] border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor="bot-zero-threshold" className="text-slate-300 font-semibold">
                    📉 Tự giảm dần về 0 bot khi đủ (người thật):
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="bot-zero-threshold"
                      type="number"
                      min={0}
                      max={10000}
                      value={settings.botZeroAtPlayers ?? 15}
                      onChange={e => setSettings({ ...settings, botZeroAtPlayers: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-20 bg-[#151929] border border-slate-700 rounded-lg px-2 py-1 text-slate-100 text-xs font-bold text-center"
                    />
                    <button
                      onClick={handleSaveSettings}
                      className="bg-violet-600 hover:bg-violet-500 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Lưu
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Số người thật càng tăng thì bot tự giảm dần theo tỷ lệ; đạt mốc này sẽ về <strong className="text-slate-200">0 bot</strong> (nhập <code>0</code> để tắt tự giảm).
                </p>
                {botEnabled && botStatus && (
                  <div className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border ${
                    botStatus.pausedByCrowd
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : botStatus.zeroAt > 0 && botStatus.realCount > 0
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  }`}>
                    {botStatus.pausedByCrowd
                      ? `✅ Đủ người thật (${botStatus.realCount}/${botStatus.zeroAt}) → Đang ở 0 bot`
                      : botStatus.zeroAt > 0
                        ? `🤖 Đang chạy tối đa ${botStatus.maxBotAnswers} bot/câu • ${botStatus.realCount}/${botStatus.zeroAt} người thật`
                        : `🤖 Đang chạy tối đa ${botStatus.maxBotAnswers} bot/câu (tắt tự giảm)`}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">Tên giả lập &amp; Comment đáp án:</label>
                <input
                  value={simName}
                  onChange={e => setSimName(e.target.value)}
                  placeholder="Tên người xem (để trống = ngẫu nhiên)"
                  className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-3 py-1.5 text-xs mb-2"
                />
                {((game?.question?.type || activeGameMode) === 'quiz') ? (
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { l: 'A', cls: 'bg-[#e21b3c]' },
                      { l: 'B', cls: 'bg-[#1368ce]' },
                      { l: 'C', cls: 'bg-[#d89e00] text-slate-950' },
                      { l: 'D', cls: 'bg-[#26890c]' }
                    ].map(o => (
                      <button
                        key={o.l}
                        onClick={() => handleSimulate('comment', { nickname: simName.trim() || undefined, comment: o.l })}
                        className={`${o.cls} py-2 rounded-lg text-xs font-black cursor-pointer`}
                      >
                        Chọn {o.l}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={simWordComment}
                      onChange={e => setSimWordComment(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && simWordComment.trim()) {
                          handleSimulate('comment', { nickname: simName.trim() || undefined, comment: simWordComment.trim() });
                          setSimWordComment('');
                        }
                      }}
                      placeholder={activeGameMode === 'vi_to_en' ? 'Gõ từ tiếng Anh...' : 'Gõ từ khóa đáp án...'}
                      className="flex-1 bg-[#0c0f1a] border border-slate-700 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => {
                        if (!simWordComment.trim()) return;
                        handleSimulate('comment', { nickname: simName.trim() || undefined, comment: simWordComment.trim() });
                        setSimWordComment('');
                      }}
                      className="bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer"
                    >
                      Gửi đáp án
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleSimulate('like', { likeCount: activeGameMode === 'quiz' ? 25 : Math.max(1, Math.floor((settings?.wordLikeStep ?? 10) / 2)) })}
                  className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5 text-rose-400" /> +{activeGameMode === 'quiz' ? 25 : Math.max(1, Math.floor((settings?.wordLikeStep ?? 10) / 2))} Tim
                </button>
                <button
                  onClick={() => handleSimulate('like', { likeCount: activeGameMode === 'quiz' ? 100 : (settings?.wordLikeStep ?? 10) })}
                  className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                >
                  🔥 +{activeGameMode === 'quiz' ? 100 : (settings?.wordLikeStep ?? 10)} Tim ({activeGameMode === 'quiz' ? '50/50' : 'Mở 1 chữ'})
                </button>
                <button onClick={() => handleSimulate('member', { nickname: simName.trim() || undefined })} className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  👋 Người mới vào
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={() => handleSimulate('gift', { nickname: simName.trim() || undefined, giftName: 'Hoa hồng', diamondCount: 1 })} className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  <Gift className="w-3.5 h-3.5 text-pink-400" /> Hoa hồng (x2)
                </button>
                <button onClick={() => handleSimulate('gift', { nickname: simName.trim() || undefined, giftName: 'Gấu bông', diamondCount: 25 })} className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  🧸 Gấu (x3)
                </button>
                <button onClick={() => handleSimulate('gift', { nickname: simName.trim() || undefined, giftName: 'Khiên bảo vệ', diamondCount: settings?.giftShieldDiamonds ?? 50 })} className="bg-sky-700 hover:bg-sky-600 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  🛡️ Quà Khiên
                </button>
                <button onClick={() => handleSimulate('gift', { nickname: simName.trim() || undefined, giftName: 'Sư tử', diamondCount: 200 })} className="bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer">
                  🦁 Sư tử (x5)
                </button>
              </div>

              <div className="pt-2 border-t border-slate-800">
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">Thử giọng MC trực tiếp (dùng ^ để hô to, | để ngắt nhịp):</label>
                <div className="flex gap-2">
                  <input
                    value={voiceTestText}
                    onChange={e => setVoiceTestText(e.target.value)}
                    className="flex-1 bg-[#0c0f1a] border border-slate-700 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={() => handleSimulate('voiceTest', { text: voiceTestText })}
                    className="inline-flex items-center gap-1 bg-violet-600 hover:bg-violet-500 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" /> Đọc ngay
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Live Event Log */}
          <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
            <h2 className="font-extrabold text-sm mb-2">Nhật ký sự kiện</h2>
            <div className="h-48 overflow-y-auto bg-[#0a0d16] border border-slate-800 rounded-xl p-3 font-mono text-xs space-y-1">
              {logs.map((l, i) => (
                <div key={i} className={
                  l.type === 'gift' ? 'text-amber-300 font-bold' :
                  l.type === 'error' ? 'text-rose-400' :
                  l.type === 'system' ? 'text-cyan-400' : 'text-slate-300'
                }>
                  [{l.time}] {l.text}
                </div>
              ))}
            </div>
          </div>
        </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-[1060px] mx-auto flex flex-col gap-5">
          {/* 4. Settings */}
          {settings && (
            <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-extrabold text-sm">4. Cài đặt Game, Âm thanh & Giọng MC</h2>
                <button onClick={handleSaveSettings} className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer">
                  <Save className="w-3.5 h-3.5" /> Lưu cài đặt
                </button>
              </div>

              {/* Game Mode Selector */}
              <div className="mb-4 bg-[#0c0f1a] border border-slate-800 rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div>
                    <span className="text-xs font-extrabold text-violet-300">🎯 Chọn game được chơi (chọn 1 hoặc nhiều)</span>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {isMixedActive
                        ? `Đang bật ${selectedGameModes.length}/${PLAYABLE_MODES.length} game → Đấu Trí Online (xoay vòng các game đã chọn)`
                        : `Đang bật 1 game → Chế độ đơn (${PLAYABLE_MODES.find(m => m.id === selectedGameModes[0])?.label || selectedGameModes[0]})`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={modeSwitchBlocked || selectedGameModes.length === PLAYABLE_MODES.length}
                      onClick={handleSelectAllGameModes}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-violet-500/40 bg-violet-600/20 text-violet-200 hover:bg-violet-600/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                    >
                      ✨ Chọn tất cả ({PLAYABLE_MODES.length} game)
                    </button>
                  </div>
                </div>
                {modeSwitchBlocked && (
                  <div className="mb-2.5 text-[11px] font-bold text-amber-300">
                    ⚠️ Đang trong trận ({game?.phase}) — hãy bấm "Về màn chờ" trước khi đổi game
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PLAYABLE_MODES.map(m => {
                    const checked = selectedGameModes.includes(m.id);
                    const count = questionCountsByMode[m.id] ?? questions.filter(q => (q.type || 'quiz') === m.id).length;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={checked}
                        disabled={modeSwitchBlocked}
                        onClick={() => handleToggleGameMode(m.id)}
                        className={`text-left rounded-xl p-3 border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          checked
                            ? 'bg-violet-600/20 border-violet-400 text-white'
                            : 'bg-[#151929] border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-xs font-black">
                            <span className={`inline-flex items-center justify-center w-4 h-4 rounded border text-[10px] ${
                              checked
                                ? 'bg-violet-500 border-violet-300 text-white'
                                : 'bg-[#0c0f1a] border-slate-600 text-transparent'
                            }`}>
                              ✓
                            </span>
                            {m.label}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            count > 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {count} câu
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">{m.summary}</div>
                      </button>
                    );
                  })}
                </div>
                {hasWordModeEnabled && (
                  <label className="mt-3 flex items-start gap-2.5 text-xs text-slate-200 font-semibold bg-[#151929] border border-violet-500/30 rounded-lg px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={settings.wordDynamicDuration !== false}
                      onChange={e => setSettings({ ...settings, wordDynamicDuration: e.target.checked })}
                    />
                    <span className="leading-relaxed">
                      ⚡ Tự co giãn thời gian hỏi theo độ dài từ / thành ngữ
                      <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                        Từ ngắn (~3–5 chữ): ~15–18s • Từ vừa (~7–12 chữ): ~20–30s • Cụm dài & thành ngữ (~16–32 chữ): ~36–60s.
                      </span>
                    </span>
                  </label>
                )}
                {hasHiddenModeEnabled && (
                  <label className="mt-2.5 flex items-center justify-between gap-3 text-xs text-slate-300 font-semibold bg-[#151929] border border-slate-800 rounded-lg px-3 py-2">
                    <span>⏱️ Tự lật mở 1 ô chữ mỗi (giây):</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={settings.hiddenRevealIntervalSec ?? 10}
                      onChange={e => setSettings({ ...settings, hiddenRevealIntervalSec: Number(e.target.value) })}
                      className="w-20 bg-[#0c0f1a] border border-slate-700 rounded-lg px-2 py-1 text-slate-100 text-center font-bold"
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  [
                    'questionDurationSec',
                    hasWordModeEnabled && settings.wordDynamicDuration !== false
                      ? 'Hỏi cố định (khi tắt co giãn)'
                      : 'Hỏi (giây)',
                    5,
                    120
                  ],
                  ['revealDurationSec', 'Mở đáp án (giây)', 2, 30],
                  ['streamDelaySec', 'Độ trễ live nhận đáp án (giây, 0 = tắt)', 0, 30],
                  ['leaderboardDurationSec', 'BXH (giây)', 2, 30],
                  ['podiumDurationSec', 'Vinh danh Top 3 / Podium (giây)', 3, 60],
                  ['intermissionDurationSec', 'Chờ sang trận mới (giây, 0 = tắt)', 0, 300],
                  ['spinDurationSec', 'Vòng quay chủ đề (giây, 0 = tắt)', 0, 30],
                  ...(isMixedActive
                    ? [['modeAnnounceDurationSec', 'Báo loại game trước câu (giây, 0 = tắt)', 0, 10]]
                    : []),
                  ['lobbyMinPlayers', 'Màn chờ: đủ người tự chạy (0 = chờ bấm)', 0, 10000],
                  ['questionsPerMatch', 'Số câu/trận', 1, 50],
                  ...(hasQuizModeEnabled
                    ? [['likeTarget', isMixedActive ? 'Mốc tim 50/50 (Trắc nghiệm)' : 'Mốc tim 50/50 (1 lần/câu)', 5, 100000]]
                    : []),
                  ...(hasWordModeEnabled
                    ? [['wordLikeStep', isMixedActive ? 'Cứ +X tim mở 1 chữ (Game chữ)' : 'Cứ +X tim mở 1 chữ', 1, 10000]]
                    : []),
                  ['giftMediumDiamonds', 'Xu Quà vừa (x3)', 2, 10000],
                  ['giftShieldDiamonds', 'Xu Quà Khiên (🛡️)', 3, 100000],
                  ['giftLargeDiamonds', 'Xu Quà lớn (x5)', 5, 100000]
                ].map(([key, label, min, max]) => (
                  <label key={key} className="flex flex-col justify-between gap-1 text-slate-400 font-semibold">
                    <span>{label}</span>
                    <input
                      type="number"
                      min={min}
                      max={max}
                      value={settings[key] ?? ''}
                      onChange={e => setSettings({ ...settings, [key]: Number(e.target.value) })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-slate-400">
                ⏱️ Thứ tự luồng trận: <span className="text-slate-300">Vòng quay → Hỏi → Mở đáp án → BXH → (Hết trận) Vinh danh Top 3 → Chờ sang trận mới (0–300s) → Trận mới</span>.
              </p>
              <label className="mt-3 flex items-center gap-2 text-xs text-slate-300 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.lobbyEnabled !== false}
                  onChange={e => setSettings({ ...settings, lobbyEnabled: e.target.checked })}
                />
                Hiện màn chờ khi khởi động server (tắt = vào câu hỏi ngay, tránh màn hình tĩnh đầu live)
              </label>

              <label className="mt-2.5 flex items-start gap-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={settings.tiktokSafeMode !== false}
                  onChange={e => setSettings({ ...settings, tiktokSafeMode: e.target.checked })}
                />
                <span>
                  <strong className="text-emerald-300 block">🛡️ Chế độ An toàn TikTok (Khuyên bật khi live thật)</strong>
                  <span className="text-slate-400">Chuyển lời đọc MC cảm ơn quà sang câu cảm ơn tự nhiên, tránh bị bóp đề xuất (vẫn giữ bảng chú thích tính năng quà tặng trên màn hình cho người chơi biết luật).</span>
                </span>
              </label>

              <div className="mt-5 pt-4 border-t border-slate-800 space-y-3">
                <div className="text-xs font-extrabold text-violet-300 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4" /> Âm thanh & Giọng MC Neural tiếng Việt
                </div>

                {[
                  ['bgmEnabled', 'bgmVolume', 'Nhạc nền (BGM)'],
                  ['sfxEnabled', 'sfxVolume', 'Nhạc hiệu ứng (SFX)'],
                  ['ttsEnabled', 'ttsVolume', 'Giọng đọc MC (TTS)']
                ].map(([enKey, volKey, label]) => (
                  <div key={enKey} className="grid grid-cols-[190px_1fr_42px] items-center gap-3 text-xs">
                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(settings.audio[enKey])}
                        onChange={e => setSettings({ ...settings, audio: { ...settings.audio, [enKey]: e.target.checked } })}
                      />
                      {label}
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.audio[volKey]}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, [volKey]: Number(e.target.value) } })}
                    />
                    <span className="text-right text-slate-400">{Math.round(settings.audio[volKey] * 100)}%</span>
                  </div>
                ))}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                    Mức độ MC nói (chống bị nhận diện bot lặp)
                    <select
                      value={settings.audio.ttsLevel || 'low'}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsLevel: e.target.value } })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="low">Ít — Chỉ điểm nhấn (Podium, 50/50, Quà vừa/lớn, đổi ngôi đầu) ⭐</option>
                      <option value="normal">Vừa — Đọc đầy đủ với nhiều mẫu câu xoay vòng</option>
                      <option value="off">Tắt — MC im lặng hoàn toàn (tự dẫn bằng mic thật)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                    Nguồn nhạc nền ({musicTracks.length} bài trong thư mục music/)
                    <select
                      value={settings.audio.bgmSource || 'files'}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, bgmSource: e.target.value } })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="files">File MP3 dài trong thư mục music/ (An toàn nhất) ⭐</option>
                      <option value="synth">Nhạc tổng hợp Web Audio (biến tấu 64 bước)</option>
                      <option value="off">Tắt nhạc trong web (dùng nhạc LIVE Studio)</option>
                    </select>
                  </label>
                </div>
                {settings.audio.bgmSource === 'files' && musicTracks.length === 0 && (
                  <p className="text-[11px] text-amber-300/90">
                    💡 Thư mục <code>music/</code> hiện chưa có file <code>.mp3</code> nào (nhạc web đang giữ im lặng an toàn). Hãy thả 2–5 bài nhạc lofi/không bản quyền vào thư mục <code>music/</code> rồi tải lại trang live.
                  </p>
                )}

                <div className="bg-[#0c0f1a] border border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-violet-300">🎙️ Chế độ nguồn giọng đọc (Giải phóng RAM / Chạy song song)</span>
                    <button
                      type="button"
                      onClick={refreshTtsStatus}
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full cursor-pointer ${
                        ttsLocalStatus?.online
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                      title="Bấm để kiểm tra lại cổng CIT Voice Studio 127.0.0.1:8001"
                    >
                      {ttsLocalStatus?.online
                        ? '🟢 CIT Local đang bật (8001)'
                        : '⚪ CIT Local đang tắt (0 tốn RAM)'}
                    </button>
                  </div>
                  <select
                    value={settings.audio.ttsEngine || 'edge'}
                    onChange={e => {
                      const nextEngine = e.target.value;
                      setSettings({ ...settings, audio: { ...settings.audio, ttsEngine: nextEngine } });
                      void refreshTtsStatus();
                    }}
                    className="w-full bg-[#151929] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100 font-semibold"
                  >
                    <option value="edge">☁️ Edge Neural Online — Nhẹ máy, 0 MB RAM (Tắt hẳn CIT Local được) ⭐</option>
                    <option value="hybrid">⚡ Song song (Local + Edge) — Điểm nhấn dùng Local, câu thường/lúc bận chạy Edge</option>
                    <option value="local">🖥️ Ưu tiên Local CIT Voice Studio (127.0.0.1:8001 — Tự dự phòng sang Edge nếu tắt)</option>
                    <option value="browser">🌐 Giọng hệ thống Trình duyệt (Web Speech — Siêu nhẹ, không cần mạng)</option>
                  </select>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {(settings.audio.ttsEngine || 'edge') === 'edge' && '💡 Đang dùng 100% đám mây Edge Neural: bạn có thể tắt hẳn ứng dụng CIT Voice Studio dưới máy để giải phóng vài GB RAM.'}
                    {settings.audio.ttsEngine === 'hybrid' && '⚡ Chế độ Song song: các câu quan trọng (Top 3, Vinh danh, Quà tặng) đọc bằng CIT Local khi rảnh; các câu thường hoặc câu gối nhau chạy song song trên Edge Online để giảm tải CPU/RAM và không bao giờ trễ nhịp.'}
                    {settings.audio.ttsEngine === 'local' && '🖥️ Ưu tiên gọi CIT Voice Studio cổng 8001 cho mọi câu; nếu bạn tắt CIT giữa chừng, hệ thống tự chuyển sang Edge Online để không bị mất tiếng.'}
                    {settings.audio.ttsEngine === 'browser' && '🌐 Đọc trực tiếp bằng giọng tiếng Việt có sẵn của macOS/Windows trên trình duyệt, không tốn RAM và không tốn băng thông.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold sm:col-span-2">
                    Giọng MC chính {(settings.audio.ttsEngine || 'edge') === 'edge' ? '(Tự ánh xạ Nữ Hoài My / Nam Minh)' : '(CIT Local + Ánh xạ Edge)'}
                    <select
                      value={settings.audio.ttsVoice || 'Mỹ Duyên'}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsVoice: e.target.value } })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    >
                      <optgroup label="Giọng Edge Neural Online (Nhẹ máy · 0 RAM)">
                        <option value="vi-VN-HoaiMyNeural">Nữ — Hoài My Neural (Edge Online)</option>
                        <option value="vi-VN-NamMinhNeural">Nam — Nam Minh Neural (Edge Online)</option>
                      </optgroup>
                      <optgroup label="Giọng CIT Voice Studio (Tự sang Nữ/Nam Edge khi chạy Online)">
                        <option value="Mỹ Duyên">Nữ — Mỹ Duyên (Miền Nam · Đọc truyện)</option>
                        <option value="Hải Đăng">Nam — Hải Đăng (Miền Bắc · Tự nhiên)</option>
                        <option value="Ngọc Huyền">Nữ — Ngọc Huyền (Miền Bắc · Tự nhiên)</option>
                        <option value="Thục Đoan">Nữ — Thục Đoan (Miền Nam · Kể chuyện)</option>
                        <option value="Minh Triết">Nam — Minh Triết (Miền Nam · Tin tức)</option>
                        <option value="Đức Trí">Nam — Đức Trí (Miền Nam · Đọc truyện)</option>
                        <option value="Trúc Ly">Nữ — Trúc Ly (Miền Bắc · Tự nhiên)</option>
                        <option value="Mai Anh">Nữ — Mai Anh (Miền Bắc · Tin tức)</option>
                      </optgroup>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                    Tốc độ đọc ({settings.audio.ttsRate ?? 1.3}x)
                    <input
                      type="range"
                      min="0.75"
                      max="1.5"
                      step="0.05"
                      value={settings.audio.ttsRate ?? 1.3}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsRate: Number(e.target.value) } })}
                      className="mt-1.5"
                    />
                  </label>
                  {(settings.audio.ttsEngine || 'edge') === 'edge' ? (
                    <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                      Cao độ Edge ({settings.audio.ttsPitch || '-4%'})
                      <select
                        value={settings.audio.ttsPitch || '-4%'}
                        onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsPitch: e.target.value } })}
                        className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
                      >
                        <option value="-8%">Trầm ấm (-8%)</option>
                        <option value="-4%">Tự nhiên (-4%)</option>
                        <option value="+0%">Chuẩn (0%)</option>
                        <option value="+4%">Tươi sáng (+4%)</option>
                      </select>
                    </label>
                  ) : (
                    <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                      Temperature CIT ({settings.audio.ttsTemperature ?? 1.0})
                      <input
                        type="range"
                        min="0.1"
                        max="1.5"
                        step="0.05"
                        value={settings.audio.ttsTemperature ?? 1.0}
                        onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsTemperature: Number(e.target.value) } })}
                        className="mt-1.5"
                      />
                    </label>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">
                    Bấm lưu để áp dụng ngay giọng đọc, tốc độ &amp; âm lượng sang màn Play.
                  </span>
                  <button
                    onClick={handleSaveSettings}
                    className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" /> Lưu giọng đọc &amp; âm thanh
                  </button>
                </div>

                {/* Câu MC cài sẵn theo từng chế độ */}
                {(() => {
                  const voicePack = settings.audio.modeLines?.[editingVoiceMode] || {
                    intermissionLines: settings.audio.intermissionLines || [],
                    randomMatchLines: settings.audio.randomMatchLines || []
                  };
                  const updateVoicePack = (field, nextLines) => {
                    const nextModeLines = {
                      ...(settings.audio.modeLines || {}),
                      [editingVoiceMode]: {
                        ...voicePack,
                        [field]: nextLines
                      }
                    };
                    const audioNext = {
                      ...settings.audio,
                      modeLines: nextModeLines
                    };
                    if (editingVoiceMode === 'quiz') {
                      audioNext[field] = nextLines;
                    }
                    setSettings({ ...settings, audio: audioNext });
                  };
                  return (
                    <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-cyan-300">
                          💬 Câu MC cài sẵn theo chế độ
                        </span>
                        <button
                          onClick={handleSaveSettings}
                          className="inline-flex items-center gap-1 bg-violet-600 hover:bg-violet-500 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          <Save className="w-3 h-3" /> Lưu câu MC
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {GAME_MODE_META.map(m => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setEditingVoiceMode(m.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                              editingVoiceMode === m.id
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-[#0c0f1a] border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Mỗi dòng là 1 câu (MC tự chọn ngẫu nhiên không lặp liên tiếp). Hỗ trợ <code>{'{match}'}</code> = số trận, <code>{'{likeTarget}'}</code> = mốc tim, <code>^</code> hô to, <code>|</code> ngắt nhịp.
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-slate-300 font-bold">
                              ⏳ Câu nói lúc chờ sang trận mới ({(voicePack.intermissionLines || []).filter(s => s.trim()).length} câu)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const list = (voicePack.intermissionLines || []).map(s => s.trim()).filter(Boolean);
                                if (!list.length) return notify('Chưa có câu chờ trận mới nào', true);
                                const sample = list[Math.floor(Math.random() * list.length)]
                                  .replace(/\{match\}/gi, String((game?.matchNumber || 1) + 1))
                                  .replace(/\{likeTarget\}/gi, String(settings.likeTarget || 100));
                                handleSimulate('voiceTest', { text: sample });
                              }}
                              className="text-[11px] text-violet-300 hover:text-violet-200 font-bold cursor-pointer"
                            >
                              🔊 Đọc thử
                            </button>
                          </div>
                          <textarea
                            rows={5}
                            value={(voicePack.intermissionLines || []).join('\n')}
                            onChange={e => updateVoicePack('intermissionLines', e.target.value.split('\n'))}
                            placeholder="Nhập mỗi câu 1 dòng..."
                            className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100 text-xs leading-relaxed resize-y"
                          />
                          <span className="text-[11px] text-slate-500">
                            Đọc ngay khi vào màn chờ trận mới (nếu chờ ≥ 22 giây sẽ đọc thêm 1 câu giữa chừng).
                          </span>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-slate-300 font-bold">
                              🎲 Câu nói ngẫu nhiên trong trận ({(voicePack.randomMatchLines || []).filter(s => s.trim()).length} câu)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const list = (voicePack.randomMatchLines || []).map(s => s.trim()).filter(Boolean);
                                if (!list.length) return notify('Chưa có câu ngẫu nhiên nào', true);
                                const sample = list[Math.floor(Math.random() * list.length)]
                                  .replace(/\{match\}/gi, String(game?.matchNumber || 1))
                                  .replace(/\{likeTarget\}/gi, String(settings.likeTarget || 100));
                                handleSimulate('voiceTest', { text: sample });
                              }}
                              className="text-[11px] text-violet-300 hover:text-violet-200 font-bold cursor-pointer"
                            >
                              🔊 Đọc thử
                            </button>
                          </div>
                          <textarea
                            rows={5}
                            value={(voicePack.randomMatchLines || []).join('\n')}
                            onChange={e => updateVoicePack('randomMatchLines', e.target.value.split('\n'))}
                            placeholder="Nhập mỗi câu 1 dòng..."
                            className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100 text-xs leading-relaxed resize-y"
                          />
                          <label className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-semibold">
                            <span>Tần suất nói trong trận (mỗi bao nhiêu câu, 0 = tắt):</span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              value={settings.audio.randomLineEveryQuestions ?? 3}
                              onChange={e => setSettings({
                                ...settings,
                                audio: { ...settings.audio, randomLineEveryQuestions: Math.max(0, Number(e.target.value) || 0) }
                              })}
                              className="w-16 bg-[#0c0f1a] border border-slate-700 rounded-lg px-2 py-1 text-slate-100 text-center font-bold"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="text-xs font-bold text-slate-300 mb-2">
                  Chủ đề đang bật cho chế độ hiện tại (không chọn = chơi tất cả):
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeModeCategories.length === 0 ? (
                    <span className="text-xs text-amber-300">Chưa có chủ đề nào cho chế độ này — hãy thêm câu hỏi ở mục Kho Câu Hỏi bên dưới.</span>
                  ) : activeModeCategories.map(cat => {
                    const checked = (settings.enabledCategories || []).includes(cat);
                    return (
                      <label key={cat} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border cursor-pointer ${
                        checked ? 'bg-violet-600/30 border-violet-400 text-white' : 'bg-[#0c0f1a] border-slate-700 text-slate-300'
                      }`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? settings.enabledCategories.filter(c => c !== cat)
                              : [...(settings.enabledCategories || []), cat];
                            setSettings({ ...settings, enabledCategories: next });
                          }}
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          </div>
        )}

        {activeTab === 'questions' && (
          <div className="max-w-[1240px] mx-auto flex flex-col gap-5">
          {/* 5. Question Bank */}
          <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-extrabold text-sm">5. Kho Câu Hỏi Nội Bộ ({questions.length} câu)</h2>
              <span className="text-xs font-semibold text-slate-400">
                Đang hiển thị {filteredQuestions.length}/{questions.length} câu
              </span>
            </div>

            {/* Mode filter tabs */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              <button
                type="button"
                onClick={() => setQuestionModeFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer border ${
                  questionModeFilter === 'all'
                    ? 'bg-violet-600/30 border-violet-400 text-white'
                    : 'bg-[#0c0f1a] border-slate-800 text-slate-400'
                }`}
              >
                Tất cả ({questions.length})
              </button>
              {QUESTION_TYPE_META.map(m => {
                const cnt = questionCountsByMode[m.id] ?? questions.filter(q => (q.type || 'quiz') === m.id).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setQuestionModeFilter(m.id);
                      setNewQ(makeEmptyQuestion(m.id, newQ.category));
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer border ${
                      questionModeFilter === m.id
                        ? 'bg-violet-600/30 border-violet-400 text-white'
                        : 'bg-[#0c0f1a] border-slate-800 text-slate-400'
                    }`}
                  >
                    {m.badge} ({cnt})
                  </button>
                );
              })}
            </div>

            {/* Add Question */}
            <details className="bg-[#101423] border border-slate-800 rounded-xl mb-2.5">
              <summary className="px-3.5 py-2.5 text-xs font-bold cursor-pointer flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-400" /> Thêm câu hỏi mới
              </summary>
              <div className="px-3.5 pb-3.5 space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newQ.type}
                    onChange={e => setNewQ(makeEmptyQuestion(e.target.value, newQ.category))}
                    className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5"
                  >
                    {QUESTION_TYPE_META.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <input value={newQ.category} onChange={e => setNewQ({ ...newQ, category: e.target.value })} placeholder="Chủ đề" className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                </div>

                {newQ.type === 'quiz' ? (
                  <>
                    <select value={newQ.correctIndex} onChange={e => setNewQ({ ...newQ, correctIndex: Number(e.target.value) })} className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5">
                      {LETTERS.map((l, i) => <option key={l} value={i}>Đáp án đúng: {l}</option>)}
                    </select>
                    <input value={newQ.question} onChange={e => setNewQ({ ...newQ, question: e.target.value })} placeholder="Nội dung câu hỏi..." className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                    <div className="grid grid-cols-2 gap-2">
                      {[0, 1, 2, 3].map(i => (
                        <input
                          key={i}
                          value={newQ.options[i]}
                          onChange={e => {
                            const opts = [...newQ.options];
                            opts[i] = e.target.value;
                            setNewQ({ ...newQ, options: opts });
                          }}
                          placeholder={`Đáp án ${LETTERS[i]}`}
                          className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5"
                        />
                      ))}
                    </div>
                  </>
                ) : newQ.type === 'vi_to_en' ? (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <input value={newQ.promptVi} onChange={e => setNewQ({ ...newQ, promptVi: e.target.value })} placeholder="Từ tiếng Việt (VD: Kiên nhẫn)" className="col-span-2 bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                      <input value={newQ.partOfSpeech} onChange={e => setNewQ({ ...newQ, partOfSpeech: e.target.value })} placeholder="Từ loại (adj/n)" className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                    </div>
                    <input value={newQ.answer} onChange={e => setNewQ({ ...newQ, answer: e.target.value })} placeholder="Đáp án tiếng Anh cố định (VD: patient)" className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                  </>
                ) : (
                  <>
                    <input value={newQ.answer} onChange={e => setNewQ({ ...newQ, answer: e.target.value })} placeholder="Từ khóa đáp án (2–40 ký tự, VD: HẢI CẨU)" className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                    <input value={newQ.hint} onChange={e => setNewQ({ ...newQ, hint: e.target.value })} placeholder="Gợi ý ngắn (không bắt buộc)..." className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                  </>
                )}

                <button onClick={handleAddQuestion} className="bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 rounded-lg font-bold cursor-pointer">
                  Thêm vào kho
                </button>
              </div>
            </details>

            {/* Import CSV/JSON */}
            <details className="bg-[#101423] border border-slate-800 rounded-xl mb-3">
              <summary className="px-3.5 py-2.5 text-xs font-bold cursor-pointer flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-cyan-400" /> Nhập hàng loạt (CSV / JSON)
              </summary>
              <div className="px-3.5 pb-3.5 space-y-2 text-xs">
                <div className="flex gap-2 items-center">
                  <select value={importFormat} onChange={e => setImportFormat(e.target.value)} className="w-28 bg-[#0c0f1a] border border-slate-700 rounded-lg px-2 py-1.5">
                    <option value="csv">CSV</option>
                    <option value="json">JSON</option>
                  </select>
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setImportFormat(f.name.endsWith('.json') ? 'json' : 'csv');
                      const r = new FileReader();
                      r.onload = () => setImportText(String(r.result || ''));
                      r.readAsText(f, 'utf-8');
                    }}
                    className="text-slate-300"
                  />
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  CSV hỗ trợ: <code>type,category,answer,hint</code> (word_scramble / hidden_word) •{' '}
                  <code>type,category,promptVi,partOfSpeech,answer</code> (vi_to_en) •{' '}
                  hoặc <code>category,question,optionA,optionB,optionC,optionD,correct</code> (quiz).
                </p>
                <textarea
                  rows={3}
                  value={importText}
                  onChange={e => setImportText(e.target.value)}
                  placeholder="type,category,answer,hint&#10;word_scramble,Động vật,HẢI CẨU,Sống ở biển lạnh"
                  className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg p-2 font-mono"
                />
                <button onClick={handleImport} className="bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 rounded-lg font-bold cursor-pointer">
                  Nhập câu hỏi
                </button>
                {importResult && <p className="text-slate-300">{importResult}</p>}
              </div>
            </details>

            {/* Search */}
            <div className="relative mb-2.5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                placeholder="Tìm kiếm câu hỏi, từ khóa hoặc chủ đề..."
                className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs"
              />
            </div>

            {/* List */}
            <div className="max-h-[65vh] overflow-y-auto space-y-2 pr-1">
              {filteredQuestions.map(q => {
                const qType = q.type || 'quiz';
                return (
                  <div key={q.id} className="bg-[#101423] border border-slate-800 rounded-xl p-3 flex justify-between gap-3 items-start">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-violet-400 flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">{qType}</span>
                        <span>{q.category} • {q.id}</span>
                      </div>
                      {qType === 'quiz' ? (
                        <>
                          <div className="text-xs font-bold mt-0.5">{q.question}</div>
                          <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            {(q.options || []).map((opt, idx) => (
                              <span key={idx} className={idx === q.correctIndex ? 'text-emerald-400 font-bold' : ''}>
                                {LETTERS[idx]}. {opt}
                              </span>
                            ))}
                          </div>
                        </>
                      ) : qType === 'vi_to_en' ? (
                        <>
                          <div className="text-xs font-bold mt-0.5">
                            {q.promptVi} {q.partOfSpeech ? <span className="text-slate-400">({q.partOfSpeech})</span> : null}
                          </div>
                          <div className="text-[11px] text-emerald-400 font-bold mt-1">
                            → {q.answer || q.acceptedAnswers?.[0] || ''}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-bold text-emerald-400 mt-0.5">{q.answer}</div>
                          {q.hint && <div className="text-[11px] text-slate-400 mt-0.5">Gợi ý: {q.hint}</div>}
                        </>
                      )}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => setEditingQ({
                          ...makeEmptyQuestion(qType, q.category),
                          ...q,
                          type: qType,
                          answer: q.answer || q.acceptedAnswers?.[0] || '',
                          options: q.options ? [...q.options] : ['', '', '', '']
                        })}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                        title="Sửa"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                      </button>
                      <button onClick={() => handleDeleteQuestion(q.id)} className="p-1.5 bg-rose-600/80 hover:bg-rose-600 rounded-lg cursor-pointer" title="Xóa">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        )}
      </main>

      {/* Edit Question Modal */}
      {editingQ && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#151929] border border-slate-700 rounded-2xl p-5 w-full max-w-lg space-y-3 text-xs">
            <h3 className="text-sm font-black">✏️ Sửa câu hỏi ({editingQ.id} · {editingQ.type || 'quiz'})</h3>
            <div className="grid grid-cols-2 gap-2">
              <input value={editingQ.category} onChange={e => setEditingQ({ ...editingQ, category: e.target.value })} placeholder="Chủ đề" className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
              {(editingQ.type || 'quiz') === 'quiz' && (
                <select value={editingQ.correctIndex} onChange={e => setEditingQ({ ...editingQ, correctIndex: Number(e.target.value) })} className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2">
                  {LETTERS.map((l, i) => <option key={l} value={i}>Đáp án đúng: {l}</option>)}
                </select>
              )}
            </div>
            {(editingQ.type || 'quiz') === 'quiz' ? (
              <>
                <input value={editingQ.question} onChange={e => setEditingQ({ ...editingQ, question: e.target.value })} className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1, 2, 3].map(i => (
                    <input
                      key={i}
                      value={editingQ.options[i]}
                      onChange={e => {
                        const opts = [...editingQ.options];
                        opts[i] = e.target.value;
                        setEditingQ({ ...editingQ, options: opts });
                      }}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2"
                    />
                  ))}
                </div>
              </>
            ) : editingQ.type === 'vi_to_en' ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <input value={editingQ.promptVi} onChange={e => setEditingQ({ ...editingQ, promptVi: e.target.value })} placeholder="Từ tiếng Việt" className="col-span-2 bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
                  <input value={editingQ.partOfSpeech} onChange={e => setEditingQ({ ...editingQ, partOfSpeech: e.target.value })} placeholder="Từ loại" className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
                </div>
                <input
                  value={editingQ.answer || ''}
                  onChange={e => setEditingQ({ ...editingQ, answer: e.target.value })}
                  placeholder="Đáp án tiếng Anh cố định (VD: patient)"
                  className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2"
                />
              </>
            ) : (
              <>
                <input value={editingQ.answer} onChange={e => setEditingQ({ ...editingQ, answer: e.target.value })} placeholder="Từ khóa đáp án" className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
                <input value={editingQ.hint} onChange={e => setEditingQ({ ...editingQ, hint: e.target.value })} placeholder="Gợi ý" className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingQ(null)} className="bg-slate-700 px-4 py-2 rounded-lg font-bold cursor-pointer">Hủy</button>
              <button onClick={handleSaveEdit} className="bg-violet-600 px-4 py-2 rounded-lg font-bold cursor-pointer">Lưu thay đổi</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-black shadow-2xl ${
          toast.isError ? 'bg-rose-600 text-white' : 'bg-emerald-400 text-emerald-950'
        }`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
