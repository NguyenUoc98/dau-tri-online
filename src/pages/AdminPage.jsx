import React, { useEffect, useState } from 'react';
import {
  Bot, Copy, ExternalLink, Gift, Heart, Mic, Pause, Play, Plus, RefreshCw,
  RotateCcw, Save, Search, SkipForward, Trash2, Upload, Volume2, Wifi, WifiOff, AlertTriangle, Edit3
} from 'lucide-react';

const LETTERS = ['A', 'B', 'C', 'D'];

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
  const [questions, setQuestions] = useState([]);
  const [botEnabled, setBotEnabled] = useState(false);
  const [speaker, setSpeaker] = useState({ activeId: null, count: 0 });
  const [logs, setLogs] = useState([]);

  const [simName, setSimName] = useState('');
  const [voiceTestText, setVoiceTestText] = useState('^Xin chào các bạn đang xem livestream! | Bình luận A, B, C hoặc D để giành top 1 ngay nào!');
  const [searchQ, setSearchQ] = useState('');
  const [toast, setToast] = useState(null);

  // Add/Edit Question state
  const [newQ, setNewQ] = useState({ category: 'Kiến thức chung', question: '', options: ['', '', '', ''], correctIndex: 0 });
  const [editingQ, setEditingQ] = useState(null);

  // Import state
  const [importFormat, setImportFormat] = useState('csv');
  const [importText, setImportText] = useState('');
  const [importResult, setImportResult] = useState('');

  const notify = (msg, isError = false) => {
    setToast({ msg, isError, id: Date.now() });
    setTimeout(() => setToast(prev => (prev?.msg === msg ? null : prev)), 2800);
  };

  const loadAll = async () => {
    try {
      const [st, qd] = await Promise.all([api('/api/state'), api('/api/questions')]);
      setTiktok(st.tiktok);
      setGame(st.game);
      setSettings(st.settings);
      setBotEnabled(st.botCrowdEnabled);
      setSpeaker(st.speaker || { activeId: null, count: 0 });
      setLogs(st.logs || []);
      setQuestions(qd.questions || []);
      setCategories(qd.categories || []);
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
          else if (msg.type === 'bot_status') setBotEnabled(msg.data.enabled);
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
      if (type === 'botCrowd') setBotEnabled(res.botCrowdEnabled);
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

  const handleAddQuestion = async () => {
    try {
      const created = await api('/api/questions', { method: 'POST', body: JSON.stringify(newQ) });
      setQuestions(prev => [...prev, created]);
      if (!categories.includes(created.category)) setCategories(prev => [...prev, created.category]);
      setNewQ({ category: newQ.category, question: '', options: ['', '', '', ''], correctIndex: 0 });
      notify('Đã thêm câu hỏi mới!');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingQ) return;
    try {
      const updated = await api(`/api/questions/${encodeURIComponent(editingQ.id)}`, {
        method: 'PUT',
        body: JSON.stringify(editingQ)
      });
      setQuestions(prev => prev.map(q => (q.id === updated.id ? updated : q)));
      if (!categories.includes(updated.category)) setCategories(prev => [...prev, updated.category]);
      setEditingQ(null);
      notify('Đã cập nhật câu hỏi!');
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteQuestion = async (id) => {
    try {
      await api(`/api/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setQuestions(prev => prev.filter(q => q.id !== id));
      notify('Đã xóa câu hỏi');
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
      const qd = await api('/api/questions');
      setQuestions(qd.questions || []);
      setCategories(qd.categories || []);
      notify(res.added > 0 ? `Nhập thành công ${res.added} câu!` : 'Không có câu hỏi hợp lệ nào!', res.added === 0);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const filteredQuestions = searchQ.trim()
    ? questions.filter(q =>
        q.question.toLowerCase().includes(searchQ.toLowerCase()) ||
        q.category.toLowerCase().includes(searchQ.toLowerCase())
      )
    : questions;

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

      <main className="max-w-[1400px] mx-auto px-5 mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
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
          </div>

          {/* 3. Simulator & Bot Crowd */}
          <div className="bg-[#151929] border border-violet-500/50 rounded-2xl p-5 shadow-[0_0_25px_rgba(124,58,237,0.12)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-extrabold text-sm">3. Bộ Giả Lập & Bot Khán Giả</h2>
              <button
                onClick={() => handleSimulate('botCrowd', { enabled: !botEnabled })}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black cursor-pointer ${
                  botEnabled ? 'bg-rose-600 text-white' : 'bg-amber-400 text-slate-950'
                }`}
              >
                <Bot className="w-4 h-4" />
                {botEnabled ? 'Tắt Bot Khán Giả' : 'Bật Bot Khán Giả'}
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">Tên giả lập & Comment đáp án:</label>
                <input
                  value={simName}
                  onChange={e => setSimName(e.target.value)}
                  placeholder="Tên người xem (để trống = ngẫu nhiên)"
                  className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg px-3 py-1.5 text-xs mb-2"
                />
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
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={() => handleSimulate('like', { likeCount: 25 })} className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  <Heart className="w-3.5 h-3.5 text-rose-400" /> +25 Tim
                </button>
                <button onClick={() => handleSimulate('like', { likeCount: 100 })} className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">
                  🔥 +100 Tim (50/50)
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
                  🧸 Gấu (x3 +5s)
                </button>
                <button onClick={() => handleSimulate('gift', { nickname: simName.trim() || undefined, giftName: 'Sư tử', diamondCount: 200 })} className="bg-amber-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer">
                  🦁 Sư tử (x5 + Khiên)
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

        {/* Right Column (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 4. Settings */}
          {settings && (
            <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-extrabold text-sm">4. Cài đặt Game, Âm thanh & Giọng MC</h2>
                <button onClick={handleSaveSettings} className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer">
                  <Save className="w-3.5 h-3.5" /> Lưu cài đặt
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  ['questionDurationSec', 'Hỏi (giây)'],
                  ['revealDurationSec', 'Mở đáp án (giây)'],
                  ['leaderboardDurationSec', 'BXH (giây)'],
                  ['podiumDurationSec', 'Podium (giây)'],
                  ['questionsPerMatch', 'Số câu/trận'],
                  ['likeTarget', 'Mốc tim 50/50'],
                  ['giftMediumDiamonds', 'Xu Quà vừa'],
                  ['giftLargeDiamonds', 'Xu Quà lớn']
                ].map(([key, label]) => (
                  <label key={key} className="flex flex-col gap-1 text-slate-400 font-semibold">
                    {label}
                    <input
                      type="number"
                      value={settings[key]}
                      onChange={e => setSettings({ ...settings, [key]: Number(e.target.value) })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-800 space-y-3">
                <div className="text-xs font-extrabold text-violet-300 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4" /> Âm thanh & Giọng MC Neural tiếng Việt
                </div>

                {[
                  ['bgmEnabled', 'bgmVolume', 'Nhạc nền kiểu Kahoot!'],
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

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold sm:col-span-2">
                    Giọng MC chính
                    <select
                      value={settings.audio.ttsVoice}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsVoice: e.target.value } })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="vi-VN-HoaiMyNeural">Nữ — Hoài My (Neural 96kbps)</option>
                      <option value="vi-VN-NamMinhNeural">Nam — Nam Minh (Neural 96kbps)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                    Tốc độ đọc ({settings.audio.ttsRate}x)
                    <input
                      type="range"
                      min="0.8"
                      max="1.35"
                      step="0.05"
                      value={settings.audio.ttsRate ?? 1.05}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsRate: Number(e.target.value) } })}
                      className="mt-1.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-slate-400 font-semibold">
                    Cao độ giọng
                    <select
                      value={settings.audio.ttsPitch || '-4%'}
                      onChange={e => setSettings({ ...settings, audio: { ...settings.audio, ttsPitch: e.target.value } })}
                      className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="-6%">Trầm ấm (-6%)</option>
                      <option value="-4%">Tự nhiên (-4% — Khuyên dùng)</option>
                      <option value="+0%">Gốc (0%)</option>
                      <option value="+4%">Tươi sáng (+4%)</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="text-xs font-bold text-slate-300 mb-2">Chủ đề đang bật (không chọn = chơi tất cả):</div>
                <div className="flex flex-wrap gap-2">
                  {categories.map(cat => {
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

          {/* 5. Question Bank */}
          <div className="bg-[#151929] border border-slate-800 rounded-2xl p-5">
            <h2 className="font-extrabold text-sm mb-3">5. Kho Câu Hỏi Nội Bộ ({questions.length} câu)</h2>

            {/* Add Question */}
            <details className="bg-[#101423] border border-slate-800 rounded-xl mb-2.5">
              <summary className="px-3.5 py-2.5 text-xs font-bold cursor-pointer flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-400" /> Thêm câu hỏi mới
              </summary>
              <div className="px-3.5 pb-3.5 space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <input value={newQ.category} onChange={e => setNewQ({ ...newQ, category: e.target.value })} placeholder="Chủ đề" className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5" />
                  <select value={newQ.correctIndex} onChange={e => setNewQ({ ...newQ, correctIndex: Number(e.target.value) })} className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-1.5">
                    {LETTERS.map((l, i) => <option key={l} value={i}>Đáp án đúng: {l}</option>)}
                  </select>
                </div>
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
                <textarea
                  rows={3}
                  value={importText}
                  onChange={e => setImportText(e.target.value)}
                  placeholder="category,question,optionA,optionB,optionC,optionD,correct"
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
                placeholder="Tìm kiếm câu hỏi hoặc chủ đề..."
                className="w-full bg-[#0c0f1a] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs"
              />
            </div>

            {/* List */}
            <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
              {filteredQuestions.slice(0, 120).map(q => (
                <div key={q.id} className="bg-[#101423] border border-slate-800 rounded-xl p-3 flex justify-between gap-3 items-start">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-violet-400">{q.category} • {q.id}</div>
                    <div className="text-xs font-bold mt-0.5">{q.question}</div>
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      {q.options.map((opt, idx) => (
                        <span key={idx} className={idx === q.correctIndex ? 'text-emerald-400 font-bold' : ''}>
                          {LETTERS[idx]}. {opt}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button onClick={() => setEditingQ({ ...q, options: [...q.options] })} className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer" title="Sửa">
                      <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                    </button>
                    <button onClick={() => handleDeleteQuestion(q.id)} className="p-1.5 bg-rose-600/80 hover:bg-rose-600 rounded-lg cursor-pointer" title="Xóa">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Edit Question Modal */}
      {editingQ && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#151929] border border-slate-700 rounded-2xl p-5 w-full max-w-lg space-y-3 text-xs">
            <h3 className="text-sm font-black">✏️ Sửa câu hỏi ({editingQ.id})</h3>
            <div className="grid grid-cols-2 gap-2">
              <input value={editingQ.category} onChange={e => setEditingQ({ ...editingQ, category: e.target.value })} className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2" />
              <select value={editingQ.correctIndex} onChange={e => setEditingQ({ ...editingQ, correctIndex: Number(e.target.value) })} className="bg-[#0c0f1a] border border-slate-700 rounded-lg px-2.5 py-2">
                {LETTERS.map((l, i) => <option key={l} value={i}>Đáp án đúng: {l}</option>)}
              </select>
            </div>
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
