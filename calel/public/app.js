const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  messages: [],
  busy: false,
  voiceReplies: localStorage.getItem('calel.voiceReplies') === 'true',
  recognition: null,
  listening: false,
  pendingTranscript: '',
  toastTimer: null,
  status: null
};

const els = {
  welcome: $('#welcomeView'), chat: $('#chatView'), thread: $('#chatThread'),
  input: $('#messageInput'), form: $('#composerForm'), send: $('#sendBtn'),
  mic: $('#micBtn'), voiceStatus: $('#voiceStatus'), voiceReplies: $('#voiceRepliesBtn'),
  connection: $('#connectionStatus'), connectionLabel: $('#connectionLabel'),
  memoryCount: $('#memoryCount'), memoryList: $('#memoryList'), memoryTotal: $('#memoryTotal'),
  memoryInput: $('#memoryInput'), memoryForm: $('#memoryForm'), modalBackdrop: $('#modalBackdrop'),
  memoryModal: $('#memoryModal'), setupModal: $('#setupModal'), infoModal: $('#infoModal'),
  toast: $('#toast'), breadcrumb: $('#breadcrumbCurrent'), composerHint: $('#composerHint')
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2800);
}

function updateVoiceButton() {
  els.voiceReplies.setAttribute('aria-pressed', String(state.voiceReplies));
  els.voiceReplies.querySelector('span').textContent = state.voiceReplies ? 'Voice replies on' : 'Voice replies off';
}

function updateConnection(status) {
  state.status = status;
  const connected = Boolean(status?.aiConfigured);
  els.connection.classList.toggle('connected', connected);
  els.connectionLabel.textContent = connected ? 'AI connected' : 'Preview mode';
  $('#webCapDot').classList.toggle('is-ready', Boolean(status?.webSearchConfigured));
  $('#webCapText').textContent = status?.webSearchConfigured ? 'Connected' : 'Connect search to enable';
  const setupState = $('#setupState');
  setupState.classList.toggle('connected', connected);
  setupState.querySelector('strong').textContent = connected ? 'AI connection detected' : 'Preview mode';
  setupState.querySelector('small').textContent = connected
    ? `${status.provider} · ${status.model}`
    : 'Connect an AI model to enable real conversations.';
}

async function refreshStatus() {
  try {
    const response = await fetch('/calel/api/status', { cache: 'no-store' });
    if (!response.ok) throw new Error('Status request failed.');
    updateConnection(await response.json());
  } catch {
    els.connectionLabel.textContent = 'Server unavailable';
  }
}

function persistMessages() {
  try { localStorage.setItem('calel.chatHistory', JSON.stringify(state.messages.slice(-30))); }
  catch { /* The chat still works when browser storage is unavailable. */ }
}

function showChatView() {
  els.welcome.classList.add('hidden');
  els.chat.classList.remove('hidden');
  els.breadcrumb.textContent = 'Conversation';
  els.composerHint.textContent = 'MESSAGE CALEL';
}

function showWelcomeView() {
  els.chat.classList.add('hidden');
  els.welcome.classList.remove('hidden');
  els.breadcrumb.textContent = 'Assistant';
  els.composerHint.textContent = 'MESSAGE CALEL';
}

function addSafeInlineText(container, text) {
  // Small markdown subset: links and bold text. All ordinary text is inserted as text nodes.
  const pattern = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) container.append(document.createTextNode(text.slice(cursor, index)));
    const token = match[0];
    if (token.startsWith('[')) {
      const splitAt = token.lastIndexOf('](');
      const label = token.slice(1, splitAt);
      const href = token.slice(splitAt + 2, -1);
      try {
        const url = new URL(href);
        if (url.protocol === 'http:' || url.protocol === 'https:') {
          const link = document.createElement('a');
          link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = label; container.append(link);
        } else container.append(document.createTextNode(label));
      } catch { container.append(document.createTextNode(label)); }
    } else {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2); container.append(strong);
    }
    cursor = index + token.length;
  }
  if (cursor < text.length) container.append(document.createTextNode(text.slice(cursor)));
}

function renderMessage(message, index) {
  const row = document.createElement('article');
  row.className = `message ${message.role}`;
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = message.role === 'assistant' ? 'C' : 'Y';
  const body = document.createElement('div');
  body.className = 'message-body';
  const meta = document.createElement('div');
  meta.className = 'message-meta';
  meta.textContent = message.role === 'assistant' ? 'CALEL  ·  RESPONSE' : 'YOU  ·  MESSAGE';
  const content = document.createElement('div');
  content.className = 'message-content';
  for (const [lineIndex, line] of message.content.split('\n').entries()) {
    if (lineIndex) content.append(document.createElement('br'));
    addSafeInlineText(content, line);
  }
  body.append(meta, content);
  if (message.role === 'assistant' && Array.isArray(message.tools) && message.tools.length) {
    const toolRow = document.createElement('div');
    toolRow.className = 'message-tools';
    const labels = { search_web: 'LIVE WEB RESEARCH', calculate: 'CALCULATION', get_current_time: 'CURRENT TIME', read_saved_memory: 'MEMORY CONTEXT' };
    [...new Set(message.tools)].forEach((name) => {
      const chip = document.createElement('span'); chip.className = 'tool-chip'; chip.textContent = labels[name] || name.toUpperCase(); toolRow.append(chip);
    });
    body.append(toolRow);
  }
  row.append(avatar, body);
  return row;
}

function renderAllMessages() {
  els.thread.replaceChildren(...state.messages.map(renderMessage));
  els.thread.scrollTop = els.thread.scrollHeight;
  const area = $('#contentArea');
  requestAnimationFrame(() => { area.scrollTop = area.scrollHeight; });
}

function addMessage(role, content, extra = {}) {
  const message = { role, content, ...extra, createdAt: new Date().toISOString() };
  state.messages.push(message);
  persistMessages();
  if (role === 'user' || role === 'assistant') {
    showChatView();
    els.thread.append(renderMessage(message, state.messages.length - 1));
    requestAnimationFrame(() => { $('#contentArea').scrollTo({ top: $('#contentArea').scrollHeight, behavior: 'smooth' }); });
  }
  return message;
}

function setBusy(value) {
  state.busy = value;
  els.send.disabled = value;
  els.input.disabled = value;
  els.send.innerHTML = value
    ? '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6" stroke-dasharray="24 14" /></svg>'
    : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 10h12M10 4.5 15.5 10 10 15.5" /></svg>';
}

function addTyping() {
  const row = document.createElement('article');
  row.className = 'message assistant'; row.id = 'typingRow';
  const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = 'C';
  const body = document.createElement('div'); body.className = 'message-body';
  const meta = document.createElement('div'); meta.className = 'message-meta'; meta.textContent = 'CALEL  ·  THINKING';
  const dots = document.createElement('div'); dots.className = 'typing-indicator';
  dots.innerHTML = '<i></i><i></i><i></i>';
  body.append(meta, dots); row.append(avatar, body); els.thread.append(row);
  $('#contentArea').scrollTo({ top: $('#contentArea').scrollHeight, behavior: 'smooth' });
}

function removeTyping() { $('#typingRow')?.remove(); }

async function sendMessage(rawText) {
  const text = String(rawText || '').trim();
  if (!text || state.busy) return;
  addMessage('user', text);
  els.input.value = ''; resizeInput();
  setBusy(true); addTyping();
  const history = state.messages.slice(0, -1).filter((m) => ['user', 'assistant'].includes(m.role)).slice(-12).map(({ role, content }) => ({ role, content }));
  try {
    const response = await fetch('/calel/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history, memories: readLocalMemories() })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    removeTyping();
    addMessage('assistant', data.text || 'I did not receive a response.', { tools: data.tools || [], preview: Boolean(data.preview) });
    if (state.voiceReplies) speak(data.text || '');
    if (data.preview) showToast('Preview mode · connect an AI model in setup.');
  } catch (error) {
    removeTyping();
    addMessage('assistant', `I couldn't complete that request. ${error.message || 'Check that the CALEL server is running.'}`);
  } finally {
    setBusy(false); els.input.focus();
  }
}

function resizeInput() {
  els.input.style.height = 'auto';
  els.input.style.height = `${Math.min(els.input.scrollHeight, 120)}px`;
}

function speak(text) {
  if (!('speechSynthesis' in window) || !text) {
    showToast('Spoken replies are not supported in this browser.'); return;
  }
  window.speechSynthesis.cancel();
  const clean = text.replace(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g, '$1').slice(0, 4500);
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.rate = 1.02; utterance.pitch = 1; utterance.volume = 0.9;
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find((voice) => /^en(-|_)/i.test(voice.lang) && /natural|premium|enhanced/i.test(voice.name)) || voices.find((voice) => /^en(-|_)/i.test(voice.lang));
  if (preferred) utterance.voice = preferred;
  window.speechSynthesis.speak(utterance);
}

function toggleVoiceReplies() {
  state.voiceReplies = !state.voiceReplies;
  localStorage.setItem('calel.voiceReplies', String(state.voiceReplies));
  updateVoiceButton();
  if (!state.voiceReplies && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  showToast(state.voiceReplies ? 'Spoken replies enabled.' : 'Spoken replies muted.');
}

function startListening() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('Voice input is not supported here. Try Chrome or Edge.'); return;
  }
  if (state.listening) { state.recognition?.stop(); return; }
  const recognition = new SpeechRecognition();
  state.recognition = recognition;
  state.pendingTranscript = '';
  recognition.lang = navigator.language || 'en-CA';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onstart = () => {
    state.listening = true; els.mic.classList.add('listening');
    els.voiceStatus.textContent = 'LISTENING…';
    els.input.placeholder = 'I’m listening. Speak naturally…';
  };
  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const transcript = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) state.pendingTranscript += `${transcript} `;
      else interim += transcript;
    }
    els.input.value = (state.pendingTranscript + interim).trim(); resizeInput();
  };
  recognition.onerror = (event) => {
    const explanation = event.error === 'not-allowed' ? 'Microphone permission was blocked.' : `Voice input issue: ${event.error}.`;
    showToast(explanation);
  };
  recognition.onend = () => {
    state.listening = false; els.mic.classList.remove('listening');
    els.voiceStatus.textContent = ''; els.input.placeholder = 'Ask anything. CALEL is listening…';
    const transcript = state.pendingTranscript.trim();
    state.pendingTranscript = '';
    if (transcript) sendMessage(transcript);
  };
  try { recognition.start(); }
  catch { showToast('Microphone could not start. Try again.'); }
}

function openModal(modal) {
  [els.memoryModal, els.setupModal, els.infoModal].forEach((item) => { item.hidden = item !== modal; });
  els.modalBackdrop.classList.remove('hidden');
  if (modal === els.memoryModal) loadMemories();
  requestAnimationFrame(() => $('.modal-close', modal)?.focus());
}
function closeModal() {
  els.modalBackdrop.classList.add('hidden');
  [els.memoryModal, els.setupModal, els.infoModal].forEach((item) => { item.hidden = true; });
}

function formatDate(iso) {
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso)); }
  catch { return ''; }
}

function readLocalMemories() {
  try {
    const items = JSON.parse(localStorage.getItem('calel.memories') || '[]');
    return Array.isArray(items) ? items.filter((item) => typeof item?.text === 'string').slice(-100) : [];
  } catch { return []; }
}

async function loadMemories() {
  const memories = readLocalMemories();
  els.memoryCount.textContent = memories.length;
  els.memoryTotal.textContent = `${memories.length} ITEM${memories.length === 1 ? '' : 'S'}`;
  if (!memories.length) {
    els.memoryList.innerHTML = '<div class="empty-memory">No saved memories yet. You choose what CALEL remembers.</div>';
    return;
  }
  els.memoryList.replaceChildren(...memories.slice().reverse().map((memory) => {
    const item = document.createElement('div'); item.className = 'memory-item';
    const text = document.createElement('div'); text.style.flex = '1';
    const paragraph = document.createElement('p'); paragraph.textContent = memory.text;
    const date = document.createElement('small'); date.textContent = `SAVED ${formatDate(memory.createdAt)}`;
    text.append(paragraph, date);
    const remove = document.createElement('button'); remove.className = 'delete-memory'; remove.type = 'button'; remove.setAttribute('aria-label', 'Delete memory'); remove.textContent = '×';
    remove.addEventListener('click', () => deleteMemory(memory.id));
    item.append(text, remove); return item;
  }));
}

async function saveMemory(event) {
  event.preventDefault();
  const text = els.memoryInput.value.trim();
  if (!text || text.length > 220) return;
  try {
    const memories = readLocalMemories();
    memories.push({ id: crypto.randomUUID(), text, createdAt: new Date().toISOString() });
    localStorage.setItem('calel.memories', JSON.stringify(memories.slice(-100)));
    els.memoryInput.value = '';
    await loadMemories();
    showToast('Memory saved in this browser.');
  } catch { showToast('Browser storage is unavailable.'); }
}

async function deleteMemory(id) {
  try {
    const memories = readLocalMemories().filter((memory) => memory.id !== id);
    localStorage.setItem('calel.memories', JSON.stringify(memories));
    await loadMemories(); showToast('Memory deleted from this browser.');
  } catch { showToast('Unable to update browser storage.'); }
}

function newConversation() {
  if (state.busy) return;
  state.messages = [];
  persistMessages();
  els.thread.replaceChildren();
  showWelcomeView();
  els.input.value = ''; resizeInput(); els.input.focus();
}

els.form.addEventListener('submit', (event) => { event.preventDefault(); sendMessage(els.input.value); });
els.input.addEventListener('input', resizeInput);
els.input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (!state.busy) sendMessage(els.input.value); }
});
els.voiceReplies.addEventListener('click', toggleVoiceReplies);
els.mic.addEventListener('click', startListening);
$('#newChatBtn').addEventListener('click', newConversation);
$('#memoryNavBtn').addEventListener('click', () => openModal(els.memoryModal));
$('#memoryQuickBtn').addEventListener('click', () => openModal(els.memoryModal));
$('#settingsNavBtn').addEventListener('click', () => openModal(els.setupModal));
$('#topSettingsBtn').addEventListener('click', () => openModal(els.setupModal));
$('#profileInfoBtn').addEventListener('click', () => openModal(els.infoModal));
els.memoryForm.addEventListener('submit', saveMemory);
$$('[data-close-modal]').forEach((button) => button.addEventListener('click', closeModal));
els.modalBackdrop.addEventListener('click', (event) => { if (event.target === els.modalBackdrop) closeModal(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModal();
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); newConversation(); }
});
$$('[data-prompt]').forEach((button) => button.addEventListener('click', () => sendMessage(button.dataset.prompt)));

async function initializeWorkspace() {
  updateVoiceButton();
  await refreshStatus();
  await loadMemories();
  setInterval(refreshStatus, 30_000);
  try {
    const saved = JSON.parse(localStorage.getItem('calel.chatHistory') || '[]');
    if (Array.isArray(saved)) {
      state.messages = saved.filter((item) => ['user', 'assistant'].includes(item?.role) && typeof item?.content === 'string').slice(-30);
      if (state.messages.length) { showChatView(); renderAllMessages(); }
    }
  } catch { state.messages = []; }
}

async function checkSession() {
  try {
    const response = await fetch('/calel/api/session', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data.authenticated) {
      document.body.classList.remove('is-authenticated');
      $('#authPassword').focus();
      return;
    }
    document.body.classList.add('is-authenticated');
    await initializeWorkspace();
  } catch {
    $('#authError').textContent = 'CALEL could not verify the session. Refresh the page and try again.';
  }
}

$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#authSubmit');
  const password = $('#authPassword').value;
  const error = $('#authError');
  button.disabled = true;
  button.textContent = 'Checking…';
  error.textContent = '';
  try {
    const response = await fetch('/calel/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.authenticated) throw new Error(data.error || 'Access was not granted.');
    $('#authPassword').value = '';
    document.body.classList.add('is-authenticated');
    await initializeWorkspace();
  } catch (loginError) {
    error.textContent = loginError.message || 'Unable to unlock CALEL.';
  } finally {
    button.disabled = false;
    button.innerHTML = 'Unlock CALEL <span aria-hidden="true">↗</span>';
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  try { await fetch('/calel/api/logout', { method: 'POST' }); } catch { /* local gate still locks */ }
  if (state.recognition && state.listening) state.recognition.stop();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  document.body.classList.remove('is-authenticated');
  $('#authPassword').value = '';
  $('#authError').textContent = '';
  $('#authPassword').focus();
});

checkSession();
