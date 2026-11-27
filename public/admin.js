const LETTERS = ['A', 'B', 'C', 'D'];
let allQuestions = [];
let allCategories = [];
let botEnabled = false;

const $ = (id) => document.getElementById(id);

function showToast(msg, isError = false) {
  const t = $('toast');
  t.textContent = msg;
  t.style.background = isError ? '#ef4444' : '#22c55e';
  t.style.color = isError ? '#fff' : '#052e16';
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 2600);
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

function renderTikTokStatus(s) {
  const badge = $('tiktokStatusBadge');
  const txt = $('tiktokStatusText');
  if (s.connected) {
    badge.textContent = `Đã kết nối @${s.username} (${s.viewerCount} mắt)`;
    badge.className = 'status-badge online';
    txt.textContent = `Đang lắng nghe bình luận, thả tim và quà tặng từ @${s.username}.`;
  } else if (s.connecting) {
    badge.textContent = 'Đang kết nối...';
    badge.className = 'status-badge info';
    txt.textContent = `Đang kết nối tới @${s.username}...`;
  } else {
    badge.textContent = 'Chưa kết nối';
    badge.className = 'status-badge offline';
    txt.textContent = s.error ? `Lỗi: ${s.error}` : 'Nhập @username TikTok đang phát trực tiếp để kết nối.';
  }
}

function renderBotStatus(enabled) {
  botEnabled = Boolean(enabled);
  const btn = $('toggleBotBtn');
  btn.textContent = botEnabled ? '🛑 Tắt Bot Khán Giả' : '🤖 Bật Bot Khán Giả';
  btn.className = botEnabled ? 'btn btn-danger' : 'btn btn-accent';
}

function renderSettings(settings, categories) {
  $('setQuestionSec').value = settings.questionDurationSec;
  $('setRevealSec').value = settings.revealDurationSec;
  $('setLbSec').value = settings.leaderboardDurationSec;
  $('setPodiumSec').value = settings.podiumDurationSec;
  $('setQuestionsPerMatch').value = settings.questionsPerMatch;
  $('setLikeTarget').value = settings.likeTarget;
  $('setGiftMed').value = settings.giftMediumDiamonds;
  $('setGiftLarge').value = settings.giftLargeDiamonds;

  const a = settings.audio || {};
  $('setBgmEnabled').checked = Boolean(a.bgmEnabled);
  $('setBgmVol').value = a.bgmVolume ?? 0.35;
  $('setSfxEnabled').checked = Boolean(a.sfxEnabled);
  $('setSfxVol').value = a.sfxVolume ?? 0.75;
  $('setTtsEnabled').checked = Boolean(a.ttsEnabled);
  $('setTtsVol').value = a.ttsVolume ?? 0.95;
  $('setTtsVoice').value = a.ttsVoice || 'vi-VN-HoaiMyNeural';
  $('setJoinCooldown').value = a.joinCooldownSec ?? 8;

  const enabled = new Set(settings.enabledCategories || []);
  $('categoryCheckboxes').innerHTML = (categories || []).map(cat => `
    <label class="cat-chip">
      <input type="checkbox" value="${escapeHtml(cat)}" ${enabled.has(cat) ? 'checked' : ''} />
      <span>${escapeHtml(cat)}</span>
    </label>
  `).join('');
}

function renderQuestions() {
  const query = $('searchQInput').value.trim().toLowerCase();
  const filtered = query
    ? allQuestions.filter(q =>
        q.question.toLowerCase().includes(query) ||
        q.category.toLowerCase().includes(query)
      )
    : allQuestions;

  $('questionCountLabel').textContent = String(allQuestions.length);
  $('questionList').innerHTML = filtered.slice(0, 120).map(q => `
    <div class="q-item">
      <div>
        <div class="q-meta">${escapeHtml(q.category)} • ${escapeHtml(q.id)}</div>
        <div class="q-title">${escapeHtml(q.question)}</div>
        <div class="q-opts">
          ${q.options.map((opt, idx) =>
            `<span class="${idx === q.correctIndex ? 'correct' : ''}">${LETTERS[idx]}. ${escapeHtml(opt)}</span>`
          ).join(' &nbsp;|&nbsp; ')}
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        <button class="btn btn-secondary" style="padding:5px 9px;font-size:11px" data-edit-id="${escapeHtml(q.id)}">Sửa</button>
        <button class="btn btn-danger" style="padding:5px 9px;font-size:11px" data-del-id="${escapeHtml(q.id)}">Xóa</button>
      </div>
    </div>
  `).join('');
}

function appendLog(entry) {
  const box = $('logBox');
  const div = document.createElement('div');
  div.className = `log-line ${entry.type || ''}`;
  div.textContent = `[${entry.time}] ${entry.text}`;
  box.prepend(div);
  while (box.children.length > 50) box.lastElementChild.remove();
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

async function loadInitial() {
  const [stateData, qData] = await Promise.all([api('/api/state'), api('/api/questions')]);
  allQuestions = qData.questions || [];
  allCategories = qData.categories || [];
  renderTikTokStatus(stateData.tiktok);
  renderBotStatus(stateData.botCrowdEnabled);
  renderSettings(stateData.settings, allCategories);
  renderQuestions();
  if (stateData.game) {
    $('gamePhaseBadge').textContent = stateData.game.paused
      ? 'Đang tạm dừng'
      : `Trận ${stateData.game.matchNumber} • ${stateData.game.phase}`;
  }
  (stateData.logs || []).reverse().forEach(appendLog);
}

// Event Listeners
$('copyPlayUrlBtn').addEventListener('click', () => {
  const url = `${location.origin}/play`;
  navigator.clipboard?.writeText(url);
  showToast(`Đã copy: ${url}`);
});

$('connectBtn').addEventListener('click', async () => {
  const username = $('tiktokUsername').value.trim();
  if (!username) return showToast('Vui lòng nhập @username', true);
  try {
    await api('/api/tiktok/connect', { method: 'POST', body: JSON.stringify({ username }) });
    showToast(`Đã kết nối @${username}`);
  } catch (err) {
    showToast(err.message, true);
  }
});

$('disconnectBtn').addEventListener('click', async () => {
  await api('/api/tiktok/disconnect', { method: 'POST' });
  showToast('Đã ngắt kết nối TikTok Live');
});

for (const [id, action] of [['pauseBtn', 'pause'], ['resumeBtn', 'resume'], ['skipBtn', 'skip'], ['resetBtn', 'resetMatch']]) {
  $(id).addEventListener('click', async () => {
    await api('/api/game/control', { method: 'POST', body: JSON.stringify({ action }) });
    showToast('Đã thực hiện lệnh điều khiển');
  });
}

$('toggleBotBtn').addEventListener('click', async () => {
  const res = await api('/api/simulate', {
    method: 'POST',
    body: JSON.stringify({ type: 'botCrowd', payload: { enabled: !botEnabled } })
  });
  renderBotStatus(res.botCrowdEnabled);
});

document.querySelectorAll('[data-sim-comment]').forEach(btn => {
  btn.addEventListener('click', async () => {
    const nickname = $('simName').value.trim() || undefined;
    await api('/api/simulate', {
      method: 'POST',
      body: JSON.stringify({ type: 'comment', payload: { nickname, comment: btn.dataset.simComment } })
    });
  });
});

document.querySelectorAll('[data-sim-like]').forEach(btn => {
  btn.addEventListener('click', async () => {
    await api('/api/simulate', {
      method: 'POST',
      body: JSON.stringify({ type: 'like', payload: { likeCount: Number(btn.dataset.simLike) } })
    });
  });
});

document.querySelectorAll('[data-sim-gift]').forEach(btn => {
  btn.addEventListener('click', async () => {
    const [giftName, diamonds] = btn.dataset.simGift.split('|');
    const nickname = $('simName').value.trim() || undefined;
    await api('/api/simulate', {
      method: 'POST',
      body: JSON.stringify({ type: 'gift', payload: { nickname, giftName, diamondCount: Number(diamonds) } })
    });
  });
});

$('simMemberBtn').addEventListener('click', async () => {
  const nickname = $('simName').value.trim() || undefined;
  await api('/api/simulate', { method: 'POST', body: JSON.stringify({ type: 'member', payload: { nickname } }) });
});

$('simVoiceBtn').addEventListener('click', async () => {
  await api('/api/simulate', { method: 'POST', body: JSON.stringify({ type: 'voiceTest' }) });
  showToast('Đã phát thử giọng MC tới màn hình /play');
});

$('saveSettingsBtn').addEventListener('click', async () => {
  const enabledCategories = [...$('categoryCheckboxes').querySelectorAll('input:checked')].map(i => i.value);
  const payload = {
    questionDurationSec: Number($('setQuestionSec').value),
    revealDurationSec: Number($('setRevealSec').value),
    leaderboardDurationSec: Number($('setLbSec').value),
    podiumDurationSec: Number($('setPodiumSec').value),
    questionsPerMatch: Number($('setQuestionsPerMatch').value),
    likeTarget: Number($('setLikeTarget').value),
    giftMediumDiamonds: Number($('setGiftMed').value),
    giftLargeDiamonds: Number($('setGiftLarge').value),
    enabledCategories,
    audio: {
      bgmEnabled: $('setBgmEnabled').checked,
      bgmVolume: Number($('setBgmVol').value),
      sfxEnabled: $('setSfxEnabled').checked,
      sfxVolume: Number($('setSfxVol').value),
      ttsEnabled: $('setTtsEnabled').checked,
      ttsVolume: Number($('setTtsVol').value),
      ttsVoice: $('setTtsVoice').value,
      joinCooldownSec: Number($('setJoinCooldown').value)
    }
  };
  await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
  showToast('Đã lưu cài đặt game & âm thanh!');
});

$('addQuestionBtn').addEventListener('click', async () => {
  try {
    const created = await api('/api/questions', {
      method: 'POST',
      body: JSON.stringify({
        category: $('newQCat').value.trim(),
        question: $('newQText').value.trim(),
        options: [0, 1, 2, 3].map(i => $(`newQOpt${i}`).value.trim()),
        correctIndex: Number($('newQCorrect').value)
      })
    });
    allQuestions.push(created);
    if (!allCategories.includes(created.category)) allCategories.push(created.category);
    $('newQText').value = '';
    [0, 1, 2, 3].forEach(i => { $(`newQOpt${i}`).value = ''; });
    renderQuestions();
    showToast('Đã thêm câu hỏi mới!');
  } catch (err) {
    showToast(err.message, true);
  }
});

$('importFileInput').addEventListener('change', (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  if (file.name.endsWith('.json')) $('importFormat').value = 'json';
  else $('importFormat').value = 'csv';
  const reader = new FileReader();
  reader.onload = () => { $('importText').value = String(reader.result || ''); };
  reader.readAsText(file, 'utf-8');
});

$('importBtn').addEventListener('click', async () => {
  try {
    const format = $('importFormat').value;
    const content = $('importText').value.trim();
    if (!content) return showToast('Vui lòng dán hoặc chọn file câu hỏi', true);
    const res = await api('/api/questions/import', {
      method: 'POST',
      body: JSON.stringify({ format, content })
    });
    const errPreview = (res.errors && res.errors.length > 0)
      ? ` Lỗi: ${res.errors.slice(0, 3).join('; ')}${res.errors.length > 3 ? '...' : ''}`
      : '';
    $('importResult').textContent = `Đã nhập ${res.added} câu hỏi, bỏ qua ${res.skipped} dòng lỗi.${errPreview}`;
    const qData = await api('/api/questions');
    allQuestions = qData.questions || [];
    allCategories = qData.categories || [];
    renderQuestions();
    if (res.added > 0) {
      showToast(`Nhập thành công ${res.added} câu hỏi!`);
    } else {
      showToast('Không có câu hỏi hợp lệ nào được nhập!', true);
    }
  } catch (err) {
    showToast(err.message, true);
  }
});

$('searchQInput').addEventListener('input', renderQuestions);

$('questionList').addEventListener('click', async (ev) => {
  const editBtn = ev.target.closest('[data-edit-id]');
  if (editBtn) {
    const q = allQuestions.find(item => item.id === editBtn.dataset.editId);
    if (!q) return;
    const question = prompt('Sửa nội dung câu hỏi:', q.question);
    if (question === null) return;
    const category = prompt('Sửa chủ đề:', q.category);
    if (category === null) return;
    const optA = prompt('Đáp án A:', q.options[0]);
    if (optA === null) return;
    const optB = prompt('Đáp án B:', q.options[1]);
    if (optB === null) return;
    const optC = prompt('Đáp án C:', q.options[2]);
    if (optC === null) return;
    const optD = prompt('Đáp án D:', q.options[3]);
    if (optD === null) return;
    const corr = prompt('Đáp án đúng (A, B, C hoặc D):', LETTERS[q.correctIndex]);
    if (corr === null) return;
    try {
      const updated = await api(`/api/questions/${encodeURIComponent(q.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          category: category.trim(),
          question: question.trim(),
          options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
          correctIndex: corr.trim().toUpperCase()
        })
      });
      const idx = allQuestions.findIndex(item => item.id === q.id);
      if (idx !== -1) allQuestions[idx] = updated;
      renderQuestions();
      showToast('Đã cập nhật câu hỏi!');
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }

  const btn = ev.target.closest('[data-del-id]');
  if (!btn) return;
  const id = btn.dataset.delId;
  await api(`/api/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  allQuestions = allQuestions.filter(q => q.id !== id);
  renderQuestions();
  showToast('Đã xóa câu hỏi');
});

// Live WebSocket updates for Admin
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);
  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'tiktok_status') renderTikTokStatus(msg.data);
      else if (msg.type === 'bot_status') renderBotStatus(msg.data.enabled);
      else if (msg.type === 'log') appendLog(msg.data);
      else if (msg.type === 'state') {
        $('gamePhaseBadge').textContent = msg.data.paused
          ? 'Đang tạm dừng'
          : `Trận ${msg.data.matchNumber} • Câu ${msg.data.questionNumber}/${msg.data.questionsPerMatch} (${msg.data.phase})`;
      }
    } catch {
      // ignore
    }
  };
  ws.onclose = () => setTimeout(connectWs, 2000);
}

loadInitial();
connectWs();
