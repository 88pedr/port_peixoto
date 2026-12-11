(() => {
  'use strict';

  // --------------------------------------------------
  // Estado
  // --------------------------------------------------
  const state = {
    soundEnabled: true,
    audioCtx: null,
    masterGain: null,
    track: null,
    audioBlocked: false,
    audioUnavailable: false,
    audioUnavailableReason: '',

    catalog: null,
    catalogLoading: false,
    catalogReady: false,
    rankingMode: 'bytes',
    retryTimerId: null,
    catalogRefreshTimer: null,
    catalogRefreshAt: 0,
    lastTentarEm: null,

    entryStarted: false,
    entryDone: false,
    entryRunId: null,
    entrySkipped: false,
    visualsReady: false,
    restoring: false,
  };

  const events = {
    audio: [],
    visual: [],
    lifecycle: [],
  };

  function nowMs() { return performance.now(); }

  function recordVisual(label, extra) {
    const entry = { type: 'visual', label, at: nowMs(), ...(extra || {}) };
    events.visual.push(entry);
    return entry;
  }
  function recordAudio(label, extra) {
    const entry = { type: 'audio', label, at: nowMs(), ...(extra || {}) };
    events.audio.push(entry);
    return entry;
  }
  function recordLife(label, extra) {
    const entry = { type: 'lifecycle', label, at: nowMs(), ...(extra || {}) };
    events.lifecycle.push(entry);
    return entry;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getAudioState() {
    return {
      enabled: state.soundEnabled,
      blocked: state.audioBlocked,
      unavailable: state.audioUnavailable,
      unavailableReason: state.audioUnavailableReason,
      contextState: state.audioCtx ? state.audioCtx.state : 'none',
      masterGain: state.masterGain ? state.masterGain.gain.value : null,
      trackPlaying: !!(state.track && state.track.playing),
      trackInstanceId: state.track ? state.track.id : null,
    };
  }

  window.__portfolio = {
    audioEvents: events.audio,
    visualEvents: events.visual,
    lifecycleEvents: events.lifecycle,
    getAudioState,
    getState: () => ({
      entered: state.entryDone,
      entryStarted: state.entryStarted,
      soundEnabled: state.soundEnabled,
      rankingMode: state.rankingMode,
      hasCatalog: !!state.catalog,
      catalogReady: state.catalogReady,
      entryRunId: state.entryRunId,
    }),
  };

  // --------------------------------------------------
  // DOM
  // --------------------------------------------------
  const elEntrada = document.getElementById('entrada');
  const elEntradaCena = document.getElementById('entrada-cena');
  const elMoldura = document.getElementById('entrada-moldura');
  const btnPularEntrada = document.getElementById('btn-pular-entrada');
  const elAudioStatus = document.getElementById('audio-status');
  const elCanvas = document.getElementById('fx-canvas');
  const btnSom = document.getElementById('btn-som');
  const somTexto = document.getElementById('som-texto');
  const somIcone = document.getElementById('som-icone');
  const elPortfolio = document.getElementById('portfolio');
  const elPortfolioTitulo = document.getElementById('portfolio-titulo');

  const btnTentar = document.getElementById('btn-tentar');
  const statusBox = document.getElementById('catalogo-status');
  const statusTexto = document.getElementById('catalogo-status-texto');
  const statusDetalhe = document.getElementById('catalogo-status-detalhe');
  const projetosMeta = document.getElementById('projetos-meta');
  const projetosLista = document.getElementById('projetos-lista');
  const projetosVazio = document.getElementById('projetos-vazio');

  const btnRankingBytes = document.getElementById('btn-ranking-bytes');
  const btnRankingProjetos = document.getElementById('btn-ranking-projetos');
  const linguagensResumo = document.getElementById('linguagens-resumo');
  const linguagensLista = document.getElementById('linguagens-lista');
  const linguagensVazio = document.getElementById('linguagens-vazio');

  // --------------------------------------------------
  // Áudio
  // --------------------------------------------------
  function audioSupported() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  function setAudioStatus(message, isError) {
    elAudioStatus.textContent = message || '';
    elAudioStatus.classList.toggle('erro', !!isError);
  }

  function syncAudioButton() {
    // "Mostrar o som como ativo somente quando o contexto estiver em execução."
    const running = !!(state.audioCtx && state.audioCtx.state === 'running' && state.soundEnabled && !state.audioUnavailable);
    const showAsSilenceAction = running; // if active, button offers "Silenciar"
    btnSom.setAttribute('aria-pressed', showAsSilenceAction ? 'false' : 'true');
    btnSom.setAttribute('aria-label', showAsSilenceAction ? 'Silenciar som' : 'Ativar som');
    somTexto.textContent = showAsSilenceAction ? 'Silenciar' : 'Ativar som';
    somIcone.textContent = showAsSilenceAction ? '♫' : '🔇';
  }

  function ensureAudioContext() {
    if (state.audioUnavailable) return Promise.resolve(false);
    if (!audioSupported()) {
      state.audioUnavailable = true;
      state.audioUnavailableReason = 'no-api';
      setAudioStatus('Som indisponível: o áudio não está disponível neste navegador.', true);
      syncAudioButton();
      return Promise.resolve(false);
    }
    try {
      if (!state.audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        state.audioCtx = new Ctx();
        state.masterGain = state.audioCtx.createGain();
        state.masterGain.gain.value = state.soundEnabled ? 1 : 0;
        state.masterGain.connect(state.audioCtx.destination);
      }
    } catch (err) {
      state.audioUnavailable = true;
      state.audioUnavailableReason = 'constructor';
      setAudioStatus('Som indisponível neste navegador.', true);
      syncAudioButton();
      return Promise.resolve(false);
    }

    if (state.masterGain) {
      state.masterGain.gain.value = state.soundEnabled ? 1 : 0;
    }

    if (state.audioCtx.state === 'running') {
      state.audioBlocked = false;
      setAudioStatus('', false);
      syncAudioButton();
      return Promise.resolve(true);
    }

    // Suspended or closed
    if (state.audioCtx.state === 'closed') {
      state.audioUnavailable = true;
      state.audioUnavailableReason = 'closed';
      setAudioStatus('Som indisponível.', true);
      syncAudioButton();
      return Promise.resolve(false);
    }

    // Try to resume
    try {
      const p = state.audioCtx.resume();
      return Promise.resolve(p).then(() => {
        if (state.audioCtx && state.audioCtx.state === 'running') {
          state.audioBlocked = false;
          setAudioStatus('', false);
          syncAudioButton();
          return true;
        }
        // still suspended
        state.audioBlocked = true;
        setAudioStatus('Som bloqueado pelo navegador.', true);
        syncAudioButton();
        return false;
      }).catch(() => {
        // rejected or failed
        state.audioBlocked = true;
        // If it was an explicit user attempt to activate, caller will mark unavailable.
        syncAudioButton();
        return false;
      });
    } catch (err) {
      state.audioBlocked = true;
      syncAudioButton();
      return false;
    }
  }

  function markAudioBlocked() {
    state.audioBlocked = true;
    state.audioUnavailable = false;
    setAudioStatus('Som bloqueado pelo navegador. Use "Ativar som" para tentar novamente.', true);
    syncAudioButton();
  }

  function markAudioUnavailable(reason) {
    state.audioUnavailable = true;
    state.audioBlocked = false;
    state.audioUnavailableReason = reason || 'unknown';
    if (reason === 'no-api') {
      setAudioStatus('Som indisponível: o áudio não está disponível neste navegador.', true);
    } else {
      setAudioStatus('Som indisponível. Tente "Ativar som" novamente.', true);
    }
    syncAudioButton();
  }

  async function tryActivateAudioFromGesture() {
    // user gesture
    if (!audioSupported()) {
      markAudioUnavailable('no-api');
      return false;
    }
    state.soundEnabled = true;
    if (state.masterGain) state.masterGain.gain.value = 1;
    const ok = await ensureAudioContext();
    if (ok && state.audioCtx && state.audioCtx.state === 'running') {
      state.audioBlocked = false;
      state.audioUnavailable = false;
      state.audioUnavailableReason = '';
      setAudioStatus('', false);
      syncAudioButton();
      // Only start track after reveal; never replay cut.
      if (state.entryDone) startTrackIfNeeded();
      return true;
    }
    // rejected or still suspended
    if (!audioSupported()) {
      markAudioUnavailable('no-api');
    } else if (state.audioCtx && state.audioCtx.state === 'suspended') {
      // "Se rejeitado ou continuar suspenso, mostrar \"Som indisponível\"..."
      markAudioUnavailable('suspended');
    } else if (state.audioUnavailable) {
      // already marked
      syncAudioButton();
    } else {
      markAudioUnavailable('resume-failed');
    }
    return false;
  }

  function setSoundEnabled(enabled) {
    state.soundEnabled = !!enabled;
    if (state.masterGain) {
      state.masterGain.gain.value = state.soundEnabled ? 1 : 0;
    }
    syncAudioButton();
  }

  async function handleSoundButtonClick() {
    const running = !!(state.audioCtx && state.audioCtx.state === 'running');
    const active = running && state.soundEnabled && !state.audioUnavailable;
    if (active) {
      // Silence
      setSoundEnabled(false);
      setAudioStatus('Som silenciado.', false);
      // keep context running; gain is 0
      syncAudioButton();
      return;
    }
    // Activate
    await tryActivateAudioFromGesture();
  }

  function playImpactOnce() {
    // Only when enabled and context actually running
    if (!state.soundEnabled) {
      recordAudio('impacto', { kind: 'ignorado', reason: 'silenciado' });
      return false;
    }
    if (!state.audioCtx || !state.masterGain || state.audioCtx.state !== 'running') {
      recordAudio('impacto', { kind: 'ignorado', reason: 'contexto-nao-executando' });
      return false;
    }
    const ctx = state.audioCtx;
    const startAt = ctx.currentTime; // agora (mesmo momento do quadro)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(110, startAt);
    osc.frequency.exponentialRampToValueAtTime(42, startAt + 0.16);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.9, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.24);
    osc.connect(gain);
    gain.connect(state.masterGain);
    osc.start(startAt);
    osc.stop(startAt + 0.26);

    recordAudio('impacto', { kind: 'agendado', audioCtxTime: ctx.currentTime, startAt });
    return true;
  }

  // --------------------------------------------------
  // Trilha (uma instância)
  // --------------------------------------------------
  function createTrack() {
    return {
      id: Math.random().toString(36).slice(2),
      playing: false,
      timerId: null,
      nextNoteTime: 0,
      step: 0,
      lookaheadMs: 120,
      scheduleAheadSec: 0.2,
      melody: [
        330, 392, 440, 392, 330, 294, 330, 0,
        392, 440, 494, 440, 392, 330, 294, 0,
        262, 330, 392, 330, 262, 294, 330, 0,
        294, 330, 392, 440, 392, 330, 294, 0
      ],
      bass: [
        131, 0, 131, 0, 165, 0, 165, 0,
        196, 0, 196, 0, 165, 0, 131, 0,
        131, 0, 131, 0, 147, 0, 147, 0,
        165, 0, 196, 0, 165, 0, 131, 0
      ],
      tempoBpm: 112,
    };
  }

  function scheduleNote(freq, time, duration, type, volume) {
    const ctx = state.audioCtx;
    if (!ctx || !state.masterGain || !freq) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration - 0.02);
    osc.connect(gain);
    gain.connect(state.masterGain);
    osc.start(time);
    osc.stop(time + duration);
  }

  function scheduleTrackTick() {
    const track = state.track;
    const ctx = state.audioCtx;
    if (!track || !track.playing || !ctx || ctx.state !== 'running') return;
    const secondsPerStep = 60 / track.tempoBpm / 2;
    while (track.nextNoteTime < ctx.currentTime + track.scheduleAheadSec) {
      const i = track.step % track.melody.length;
      scheduleNote(track.melody[i], track.nextNoteTime, secondsPerStep * 0.85, 'square', 0.10);
      scheduleNote(track.bass[i % track.bass.length], track.nextNoteTime, secondsPerStep * 0.9, 'triangle', 0.08);
      track.nextNoteTime += secondsPerStep;
      track.step += 1;
    }
  }

  function startTrackIfNeeded() {
    if (!state.soundEnabled) return false;
    if (!state.audioCtx || !state.masterGain) return false;
    if (state.audioCtx.state !== 'running') return false;
    if (state.audioUnavailable) return false;
    if (!state.track) state.track = createTrack();
    if (state.track.playing) return true;
    state.track.playing = true;
    state.track.nextNoteTime = state.audioCtx.currentTime + 0.05;
    state.track.timerId = window.setInterval(scheduleTrackTick, state.track.lookaheadMs);
    return true;
  }

  function stopTrackScheduler() {
    if (state.track && state.track.timerId) {
      window.clearInterval(state.track.timerId);
      state.track.timerId = null;
    }
    if (state.track) state.track.playing = false;
  }

  // --------------------------------------------------
  // Canvas / animação
  // --------------------------------------------------
  function sizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = window.innerWidth;
    const h = window.innerHeight;
    elCanvas.width = Math.floor(w * dpr);
    elCanvas.height = Math.floor(h * dpr);
    elCanvas.style.width = w + 'px';
    elCanvas.style.height = h + 'px';
    const ctx = elCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    return { ctx, w, h, dpr };
  }

  function clearCanvas() {
    const { ctx, w, h } = sizeCanvas();
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawPixelRect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawPedro(ctx, cx, cy, pose, scale, frame) {
    // Pixel art original simples: Pedro com crachá TI
    const s = scale;
    const p = (dx, dy, w, h, color) => drawPixelRect(ctx, cx + dx * s, cy + dy * s, w * s, h * s, color);

    // cores
    const skin = '#f2c9a0';
    const hair = '#2b1b0f';
    const shirt = '#2f6fed';
    const pants = '#2b2f4a';
    const shoe = '#1a1a1a';
    const badge = '#f4f1de';
    const badgeText = '#1a1a1a';
    const eye = '#1a1a1a';
    const accent = '#7df9a6';

    // offsets por pose
    let armDx = 0;
    let armDy = 0;
    let legSpread = 0;
    let lean = 0;
    let bob = 0;
    let front = false;
    let mouthOpen = false;
    let eyesClosed = false;

    const f = frame || 0;

    if (pose === 'walk') {
      // 4 frames de caminhada
      const step = f % 4;
      if (step === 0) { legSpread = -2; armDx = 2; armDy = -1; bob = 0; lean = 0; }
      if (step === 1) { legSpread = 0; armDx = 0; armDy = 0; bob = -1; lean = 1; }
      if (step === 2) { legSpread = 2; armDx = -2; armDy = 1; bob = 0; lean = 0; }
      if (step === 3) { legSpread = 0; armDx = 0; armDy = 0; bob = -1; lean = 1; }
    } else if (pose === 'turn') {
      // frames de virada (perfil -> 3/4 -> frente)
      if (f === 0) { lean = 0; bob = 0; }
      if (f === 1) { lean = 0; bob = -1; front = false; } // 3/4
      if (f >= 2) { front = true; bob = 0; }
    } else if (pose === 'laugh') {
      front = true;
      const step = f % 4;
      bob = (step === 0 || step === 2) ? -1 : 0;
      armDx = (step === 1 || step === 3) ? 1 : -1;
      armDy = (step === 0 || step === 2) ? -1 : 0;
      mouthOpen = (step === 1 || step === 3);
      eyesClosed = (step === 1 || step === 3);
    } else if (pose === 'anticipation') {
      front = true;
      armDx = -2; armDy = 1; legSpread = 1; lean = -1; bob = 0;
    } else if (pose === 'impact') {
      front = true;
      armDx = 6; armDy = -2; legSpread = 2; lean = 2; bob = 0;
    } else if (pose === 'front') {
      front = true;
    } else {
      // rest/profile
      front = false;
    }

    // shadow
    p(-10 + lean, 28, 20, 2, 'rgba(0,0,0,0.35)');

    // legs
    if (pose === 'walk') {
      const step = f % 4;
      if (step === 0) {
        p(-6 + lean, 16 + bob, 4, 10, pants);
        p(2 + lean, 16 + bob, 4, 10, pants);
        p(-8 + lean, 25 + bob, 5, 3, shoe);
        p(3 + lean, 25 + bob, 5, 3, shoe);
      } else if (step === 1) {
        p(-5 + lean, 16 + bob, 4, 10, pants);
        p(1 + lean, 16 + bob, 4, 10, pants);
        p(-6 + lean, 25 + bob, 5, 3, shoe);
        p(1 + lean, 25 + bob, 5, 3, shoe);
      } else if (step === 2) {
        p(-4 + lean, 16 + bob, 4, 10, pants);
        p(3 + lean, 16 + bob, 4, 10, pants);
        p(-4 + lean, 25 + bob, 5, 3, shoe);
        p(5 + lean, 25 + bob, 5, 3, shoe);
      } else {
        p(-5 + lean, 16 + bob, 4, 10, pants);
        p(1 + lean, 16 + bob, 4, 10, pants);
        p(-6 + lean, 25 + bob, 5, 3, shoe);
        p(1 + lean, 25 + bob, 5, 3, shoe);
      }
    } else {
      p(-6 - legSpread + lean, 16 + bob, 4, 10, pants);
      p(2 + legSpread + lean, 16 + bob, 4, 10, pants);
      p(-7 - legSpread + lean, 25 + bob, 5, 3, shoe);
      p(2 + legSpread + lean, 25 + bob, 5, 3, shoe);
    }

    // torso
    p(-7 + lean, 4 + bob, 14, 13, shirt);
    // collar/detail
    p(-1 + lean, 4 + bob, 2, 2, '#4f8dff');

    // badge TI
    p(2 + lean, 9 + bob, 5, 4, badge);
    p(3 + lean, 10 + bob, 1, 2, badgeText);
    p(4 + lean, 10 + bob, 2, 1, badgeText);

    // belt
    p(-7 + lean, 15 + bob, 14, 2, '#1f2340');

    // head
    p(-5 + lean, -8 + bob, 10, 10, skin);
    // hair
    p(-5 + lean, -9 + bob, 10, 3, hair);
    p(-6 + lean, -7 + bob, 2, 4, hair);
    p(4 + lean, -7 + bob, 2, 3, hair);

    if (front) {
      // face front
      if (eyesClosed) {
        p(-2 + lean, -4 + bob, 2, 1, eye);
        p(2 + lean, -4 + bob, 2, 1, eye);
      } else {
        p(-2 + lean, -5 + bob, 2, 2, eye);
        p(2 + lean, -5 + bob, 2, 2, eye);
      }
      // mouth
      if (mouthOpen) {
        p(-1 + lean, -1 + bob, 4, 2, '#7a3a2a');
        p(0 + lean, -1 + bob, 2, 1, '#f7a8a8');
      } else {
        p(-1 + lean, -1 + bob, 3, 1, '#7a3a2a');
      }
    } else {
      // profile
      p(1 + lean, -4 + bob, 2, 2, eye);
      p(-6 + lean, -3 + bob, 1, 2, skin);
      p(2 + lean, -1 + bob, 2, 1, '#7a3a2a');
    }

    // arms
    if (pose === 'impact') {
      // left arm
      p(-10 + lean, 6 + bob, 3, 8, shirt);
      p(-10 + lean, 13 + bob, 3, 2, skin);
      // right arm extended
      p(7 + lean, 5 + bob, 8, 3, shirt);
      p(14 + lean, 4 + bob, 3, 3, skin);
    } else if (pose === 'walk') {
      const step = f % 4;
      if (step === 0) {
        p(-10 + lean, 6 + bob, 3, 8, shirt);
        p(-10 + lean, 13 + bob, 3, 2, skin);
        p(7 + lean, 7 + bob, 3, 7, shirt);
        p(7 + lean, 13 + bob, 3, 2, skin);
      } else if (step === 1) {
        p(-9 + lean, 6 + bob, 3, 7, shirt);
        p(-9 + lean, 12 + bob, 3, 2, skin);
        p(7 + lean, 6 + bob, 3, 8, shirt);
        p(7 + lean, 13 + bob, 3, 2, skin);
      } else if (step === 2) {
        p(-9 + lean, 7 + bob, 3, 7, shirt);
        p(-9 + lean, 13 + bob, 3, 2, skin);
        p(7 + lean, 5 + bob, 3, 8, shirt);
        p(8 + lean, 12 + bob, 3, 2, skin);
      } else {
        p(-10 + lean, 6 + bob, 3, 8, shirt);
        p(-10 + lean, 13 + bob, 3, 2, skin);
        p(7 + lean, 6 + bob, 3, 8, shirt);
        p(7 + lean, 13 + bob, 3, 2, skin);
      }
    } else if (pose === 'laugh') {
      // arms up/down while laughing
      const step = f % 4;
      if (step === 1 || step === 3) {
        p(-10 + lean, 3 + bob, 3, 6, shirt);
        p(-11 + lean, 2 + bob, 3, 2, skin);
        p(7 + lean, 3 + bob, 3, 6, shirt);
        p(8 + lean, 2 + bob, 3, 2, skin);
      } else {
        p(-10 + lean, 6 + bob, 3, 8, shirt);
        p(-10 + lean, 13 + bob, 3, 2, skin);
        p(7 + lean, 6 + bob, 3, 8, shirt);
        p(7 + lean, 13 + bob, 3, 2, skin);
      }
    } else {
      // default/front/turn/anticipation
      p(-10 + lean, 6 + bob - armDy, 3, 8, shirt);
      p(-10 + lean, 13 + bob - armDy, 3, 2, skin);
      if (pose === 'anticipation') {
        p(7 + lean + armDx, 6 + bob + armDy, 3, 8, shirt);
        p(7 + lean + armDx, 13 + bob + armDy, 3, 2, skin);
      } else {
        p(7 + lean, 6 + bob, 3, 8, shirt);
        p(7 + lean, 13 + bob, 3, 2, skin);
      }
    }

    // small accent pixels (TI vibe)
    p(-9 + lean, 6 + bob, 1, 1, accent);
  }

  function drawSpeechBubble(ctx, x, y, text, scale) {
    const s = scale;
    const pad = 4 * s;
    ctx.save();
    ctx.font = `${Math.max(8, 4 * s)}px "Press Start 2P", monospace`;
    ctx.textBaseline = 'top';
    const m = ctx.measureText(text);
    const w = Math.ceil(m.width + pad * 2);
    const h = Math.ceil(6 * s + pad * 1.5);
    const bx = Math.round(x - w / 2);
    const by = Math.round(y - h);
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(bx, by, w, h);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = Math.max(2, s);
    ctx.strokeRect(bx, by, w, h);
    // tail
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(Math.round(x - 2 * s), by + h, Math.round(4 * s), Math.round(2 * s));
    ctx.fillStyle = '#111';
    ctx.fillText(text, bx + pad, by + Math.round(2 * s));
    ctx.restore();
  }

  function drawCover(ctx, w, h, split) {
    // cover base
    const bg = '#0f0e17';
    const panel = '#1a1830';
    const border = '#5b5680';

    if (!split) {
      // full cover
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // inner panel
      ctx.fillStyle = panel;
      ctx.fillRect(16, 16, w - 32, h - 32);
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.strokeRect(16, 16, w - 32, h - 32);
      // hint text
      ctx.save();
      ctx.fillStyle = '#ffcc4d';
      ctx.font = '10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('PEDRO HENRIQUE PEIXOTO CARDOSO', w / 2, h - 28);
      ctx.restore();
      return;
    }

    // Diagonal from top-left to bottom-right: line y = (h/w) * x
    // Upper-right triangle and lower-left triangle
    const ox = split.offsetX;
    const oy = split.offsetY;

    // upper-right half moves up-right
    ctx.save();
    ctx.translate(ox, -oy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(-ox, oy, w, h);
    ctx.fillStyle = panel;
    ctx.fillRect(16 - ox, 16 + oy, w - 32, h - 32);
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(16 - ox, 16 + oy, w - 32, h - 32);
    ctx.restore();

    // lower-left half moves down-left
    ctx.save();
    ctx.translate(-ox, oy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(ox, -oy, w, h);
    ctx.fillStyle = panel;
    ctx.fillRect(16 + ox, 16 - oy, w - 32, h - 32);
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(16 + ox, 16 - oy, w - 32, h - 32);
    ctx.restore();
  }

  function drawDiagonalSlash(ctx, w, h, progress) {
    const p = Math.max(0, Math.min(1, progress == null ? 1 : progress));
    const x2 = w * p;
    const y2 = h * p;
    ctx.save();
    ctx.strokeStyle = '#fff7c2';
    ctx.lineWidth = 6;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#ffcc4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function setPortfolioInterativo(interativo) {
    if (!elPortfolio) return;
    if (interativo) {
      elPortfolio.removeAttribute('inert');
      elPortfolio.removeAttribute('aria-hidden');
    } else {
      elPortfolio.setAttribute('inert', '');
      elPortfolio.setAttribute('aria-hidden', 'true');
    }
  }

  function hideEntradaOverlay() {
    elEntrada.classList.add('oculta');
    elEntrada.setAttribute('aria-hidden', 'true');
    elCanvas.style.display = 'none';
    const skipBtn = document.getElementById('btn-pular-entrada');
    if (skipBtn) skipBtn.style.display = 'none';
    setPortfolioInterativo(true);
  }

  function revealPortfolioFinal() {
    recordVisual('revelacao');
    hideEntradaOverlay();
    state.entryDone = true;
    state.entryStarted = false;
    sessionStorage.setItem('portfolio_entry_done', '1');
    recordLife('entrada-concluida', { runId: state.entryRunId });

    // Focar título (primeira abertura), salvo se usuário já estiver no controle de som
    const active = document.activeElement;
    const userOnSound = active === btnSom;
    if (!state.restoring && !userOnSound) {
      window.requestAnimationFrame(() => {
        elPortfolioTitulo.focus({ preventScroll: false });
      });
    } else if (state.restoring) {
      restoreNavigationState();
    }

    // iniciar trilha apenas se habilitado e contexto ok (nunca replay do corte)
    if (state.soundEnabled && state.audioCtx && state.audioCtx.state === 'running' && !state.audioUnavailable) {
      startTrackIfNeeded();
    }
    syncAudioButton();
  }

  function runReducedMotionEntry() {
    recordLife('entrada-reduzida', { runId: state.entryRunId });
    // sem deslocamento nem impacto
    revealPortfolioFinal();
  }

  function skipEntry() {
    if (state.entryDone) return;
    // Cancela animação em andamento e revela imediatamente.
    state.entrySkipped = true;
    state.entryStarted = false;
    recordLife('entrada-pulada', { runId: state.entryRunId || null });
    revealPortfolioFinal();
  }

  function runCutAnimation() {
    const start = performance.now();
    // Linha do tempo (ms)
    const walkMs = 1600;      // caminhada da esquerda até o centro
    const turnMs = 500;       // virada para frente
    const laughMs = 1100;     // risada perceptível
    const preCutMs = 350;     // antecipação antes do corte
    const impactMs = 220;     // duração do golpe (slash desenhado)
    const splitMs = 1000;     // abertura da tela
    const settleMs = 120;     // pequeno respiro final
    const tTurnStart = walkMs;
    const tLaughStart = tTurnStart + turnMs;
    const tPreCutStart = tLaughStart + laughMs;
    const tImpactStart = tPreCutStart + preCutMs;
    const tSplitStart = tImpactStart + impactMs;
    const tEnd = tSplitStart + splitMs + settleMs;

    let impactDone = false;
    let lastWalkFrame = -1;

    // Expor duração para inspeção
    window.__portfolio.entryDurationMs = tEnd;

    // Prepare: size canvas once
    sizeCanvas();

    // Make overlay background transparent so split reveals the real DOM behind.
    elEntrada.style.background = 'transparent';
    elEntrada.classList.add('entrada-corte');

    function frame(now) {
      if (state.entrySkipped || state.entryDone) return;
      const elapsed = now - start;
      const { ctx, w, h } = sizeCanvas();

      // clear
      ctx.clearRect(0, 0, w, h);

      const scale = Math.max(3, Math.min(5, Math.floor(w / 180)));
      const groundY = h * 0.56;
      const startX = -w * 0.12;
      const centerX = w * 0.5;
      const walkProgress = Math.min(1, elapsed / walkMs);
      // ease-out leve
      const walkEase = 1 - Math.pow(1 - walkProgress, 3);
      const walkX = startX + (centerX - startX) * walkEase;

      if (elapsed < tTurnStart) {
        // Caminhada (entrada pela esquerda)
        drawCover(ctx, w, h, null);
        const walkFrame = Math.floor(elapsed / 140) % 4; // mais quadros de caminhada
        if (walkFrame !== lastWalkFrame) {
          recordVisual('entrada-passos', { frame: walkFrame, elapsedMs: elapsed });
          lastWalkFrame = walkFrame;
        }
        // pequena poeira nos pés em alguns frames
        if (walkFrame % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(Math.round(walkX - 18 * scale), Math.round(groundY + 22 * scale), 6 * scale, 2 * scale);
        }
        drawPedro(ctx, walkX, groundY, 'walk', scale, walkFrame);
      } else if (elapsed < tLaughStart) {
        // Virada para frente
        drawCover(ctx, w, h, null);
        const turnElapsed = elapsed - tTurnStart;
        const turnFrame = turnElapsed < 180 ? 0 : (turnElapsed < 340 ? 1 : 2);
        recordVisual('entrada-virada', { frame: turnFrame, elapsedMs: elapsed });
        // desenha personagem "de lado" e depois de frente para sugerir giro
        if (turnFrame < 2) {
          // 3/4: desenha com leve deslocamento
          drawPedro(ctx, centerX, groundY, 'turn', scale, turnFrame);
        } else {
          drawPedro(ctx, centerX, groundY, 'front', scale, 0);
        }
      } else if (elapsed < tPreCutStart) {
        // Risada perceptível
        drawCover(ctx, w, h, null);
        const laughElapsed = elapsed - tLaughStart;
        const laughFrame = Math.floor(laughElapsed / 140) % 4; // quadros de risada
        drawPedro(ctx, centerX, groundY, 'laugh', scale, laughFrame);
        // balões de risada alternando
        const bubblePhase = Math.floor(laughElapsed / 220) % 3;
        const bubbleText = bubblePhase === 0 ? 'HA!' : (bubblePhase === 1 ? 'HA HA!' : 'HA HA HA!');
        drawSpeechBubble(ctx, centerX + 24 * scale, groundY - 22 * scale, bubbleText, scale);
        recordVisual('entrada-risada', { frame: laughFrame, elapsedMs: elapsed });
      } else if (elapsed < tImpactStart) {
        // Antecipação
        drawCover(ctx, w, h, null);
        drawPedro(ctx, centerX, groundY, 'anticipation', scale, 0);
        recordVisual('entrada-antecipacao', { elapsedMs: elapsed });
      } else if (elapsed < tSplitStart) {
        // Golpe: primeiro quadro com diagonal completa sincroniza som + corte
        drawCover(ctx, w, h, null);
        drawPedro(ctx, centerX, groundY, 'impact', scale, 0);
        const impactElapsed = elapsed - tImpactStart;
        const slashProgress = Math.min(1, impactElapsed / 120);
        drawDiagonalSlash(ctx, w, h, slashProgress);

        if (!impactDone && slashProgress >= 1) {
          impactDone = true;
          recordVisual('impacto-corte', { runId: state.entryRunId, elapsedMs: elapsed });
          if (state.soundEnabled && state.audioCtx && state.audioCtx.state === 'running' && !state.audioUnavailable) {
            playImpactOnce();
          } else {
            recordAudio('impacto', { kind: 'ignorado', reason: (!state.soundEnabled ? 'silenciado' : 'audio-nao-disponivel') });
          }
        }
      } else {
        // Split animation (revela o portfólio)
        const t = Math.min(1, (elapsed - tSplitStart) / splitMs);
        const e = 1 - Math.pow(1 - t, 3);
        const maxOffsetX = w * 0.65;
        const maxOffsetY = h * 0.65;
        const offsetX = e * maxOffsetX;
        const offsetY = e * maxOffsetY;

        drawCover(ctx, w, h, { offsetX, offsetY, progress: t });

        // avatar nas duas metades
        ctx.save();
        ctx.translate(offsetX, -offsetY);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(w,0); ctx.lineTo(w,h); ctx.closePath(); ctx.clip();
        drawPedro(ctx, centerX, groundY, 'impact', scale, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(-offsetX, offsetY);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath(); ctx.clip();
        drawPedro(ctx, centerX, groundY, 'impact', scale, 0);
        ctx.restore();

        // bordas luminosas
        ctx.save();
        ctx.translate(offsetX, -offsetY);
        ctx.strokeStyle = 'rgba(255,247,194,0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.translate(-offsetX, offsetY);
        ctx.strokeStyle = 'rgba(255,247,194,0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.stroke();
        ctx.restore();

        if (elapsed >= tEnd) {
          recordLife('animacao-fim', { runId: state.entryRunId, elapsedMs: elapsed, durationMs: tEnd });
          revealPortfolioFinal();
          return;
        }
      }

      requestAnimationFrame(frame);
    }

    recordVisual('entrada-inicio', { runId: state.entryRunId, durationPlanejadaMs: tEnd });
    requestAnimationFrame(frame);
  }

  // ---------------------------
  // Catálogo (API)
  // ---------------------------
  function formatDateTime(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    });
  }

  function formatTimeLocal(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function setStatus(tipo, texto, detalhe) {
    statusBox.classList.remove('status-erro', 'status-aviso', 'status-ok');
    if (tipo) statusBox.classList.add(tipo);
    statusTexto.textContent = texto || '';
    statusDetalhe.textContent = detalhe || '';
  }

  function clearRetryTimer() {
    if (state.retryTimerId) {
      window.clearTimeout(state.retryTimerId);
      state.retryTimerId = null;
    }
    state.lastTentarEm = null;
  }

  function scheduleRetryEnable(tentarEmIso) {
    clearRetryTimer();
    state.lastTentarEm = tentarEmIso || null;
    if (!tentarEmIso) {
      btnTentar.disabled = false;
      return;
    }
    const target = new Date(tentarEmIso).getTime();
    if (Number.isNaN(target)) {
      btnTentar.disabled = false;
      return;
    }
    const now = Date.now();
    const ms = target - now;
    if (ms <= 0) {
      btnTentar.disabled = false;
      return;
    }
    btnTentar.disabled = true;
    state.retryTimerId = window.setTimeout(() => {
      btnTentar.disabled = false;
      state.retryTimerId = null;
      // Atualiza a mensagem, mantendo contexto
      const atual = statusDetalhe.textContent || '';
      if (atual.includes('Próxima tentativa')) {
        statusDetalhe.textContent = atual.replace(/Próxima tentativa.*$/, 'Você já pode tentar novamente.');
      }
    }, ms);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeOwner(owner) {
    return typeof owner === 'string' ? owner.trim().toLowerCase() : '';
  }

  function sanitizeGithubRepoUrl(rawUrl, repoName, expectedOwner) {
    if (typeof rawUrl !== 'string') return null;
    const value = rawUrl.trim();
    if (!value) return null;
    let url;
    try {
      url = new URL(value);
    } catch (_) {
      return null;
    }
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') return null;
    if (url.username || url.password) return null;
    if (url.port) return null;
    // Espera caminho /<owner>/<repo> correspondente ao projeto.
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0].toLowerCase();
    const repo = parts[1];
    const ownerEsperado = normalizeOwner(expectedOwner);
    if (ownerEsperado && owner !== ownerEsperado) return null;
    if (!ownerEsperado) return null;
    if (typeof repoName === 'string' && repoName && repo !== repoName) return null;
    return `https://github.com/${parts[0]}/${parts[1]}`;
  }

  function sanitizeGithubReadmeUrl(rawUrl, repoName, expectedOwner) {
    if (typeof rawUrl !== 'string') return null;
    const value = rawUrl.trim();
    if (!value) return null;
    let url;
    try {
      url = new URL(value);
    } catch (_) {
      return null;
    }
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') return null;
    if (url.username || url.password) return null;
    if (url.port) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0].toLowerCase();
    const repo = parts[1];
    const ownerEsperado = normalizeOwner(expectedOwner);
    if (ownerEsperado && owner !== ownerEsperado) return null;
    if (!ownerEsperado) return null;
    if (typeof repoName === 'string' && repoName && repo !== repoName) return null;
    // Aceita URL do repositório ou do README/blob dentro do mesmo repositório.
    return url.toString();
  }

  function renderProjetos(catalogo) {
    const projetos = Array.isArray(catalogo.projetos) ? catalogo.projetos : [];
    const owner = catalogo.owner || '';
    const fonte = { github: 'GitHub', alternativa: 'Fonte alternativa (QA ou proxy)' };
    projetosMeta.textContent = `${projetos.length} repositório(s) · ${fonte[catalogo.fonte] || 'Fonte não informada'} · ${owner}`;

    if (projetos.length === 0) {
      projetosLista.innerHTML = '';
      projetosVazio.hidden = false;
      return;
    }

    projetosVazio.hidden = true;
    projetosLista.innerHTML = projetos.map((p, index) => {
      const nome = escapeHtml(p.name || '');
      const nomeCru = typeof p.name === 'string' ? p.name : '';
      const resumo = escapeHtml(p.resumo || 'Finalidade não documentada');
      const urlSegura = sanitizeGithubRepoUrl(p.html_url, nomeCru, owner);
      const forkBadge = p.fork ? '<span class="projeto-badge" aria-label="Fork">Fork</span>' : '';
      const linguagens = p.languages && typeof p.languages === 'object' ? p.languages : {};
      const nomesLinguagens = Object.keys(linguagens).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      const linguagensHtml = nomesLinguagens.length > 0
        ? nomesLinguagens.map((l) => `<span class="linguagem-tag">${escapeHtml(l)}</span>`).join('')
        : '<span class="linguagem-tag vazia">Nenhuma linguagem detectada</span>';

      let fonteHtml = '';
      let fonteDetalhe = 'Finalidade não documentada.';
      if (p.origem_resumo === 'descricao') {
        fonteHtml = '<span class="projeto-fonte">Resumo: descrição do repositório.</span>';
        fonteDetalhe = 'Descrição do repositório.';
      } else if (p.origem_resumo === 'readme') {
        const fonteSegura = sanitizeGithubReadmeUrl(p.fonte_resumo, nomeCru, owner);
        if (fonteSegura) {
          fonteHtml = `<span class="projeto-fonte">Resumo: <a href="${escapeHtml(fonteSegura)}" target="_blank" rel="noopener noreferrer">README</a>.</span>`;
          fonteDetalhe = `README: <a href="${escapeHtml(fonteSegura)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fonteSegura)}</a>`;
        } else {
          fonteHtml = '<span class="projeto-fonte">Resumo: README.</span>';
          fonteDetalhe = 'README do repositório.';
        }
      } else {
        fonteHtml = '<span class="projeto-fonte">Resumo: finalidade não documentada.</span>';
      }

      const linkProjetoHtml = urlSegura
        ? `<a class="projeto-link" href="${escapeHtml(urlSegura)}" target="_blank" rel="noopener noreferrer">Abrir no GitHub <span class="externo-indicador" aria-label="(destino externo)">(externo)</span></a>`
        : '<span class="projeto-link-indisponivel" aria-label="Link do projeto indisponível">Link indisponível</span>';

      const linguagensDetalhe = nomesLinguagens.length > 0
        ? nomesLinguagens.map((l) => {
            const bytes = Number(linguagens[l] || 0);
            return `<li><span class="detalhe-lang-nome">${escapeHtml(l)}</span><span class="detalhe-lang-bytes">${bytes.toLocaleString('pt-BR')} bytes</span></li>`;
          }).join('')
        : '<li class="detalhe-vazio">Nenhuma linguagem detectada.</li>';

      const detalhesId = `projeto-detalhes-${index}`;
      const tituloId = `projeto-titulo-${index}`;

      return `
        <article class="projeto-card" tabindex="0" data-projeto-index="${index}" role="button" aria-labelledby="${tituloId}" aria-controls="${detalhesId}" aria-expanded="false">
          <div class="projeto-topo">
            <h3 class="projeto-nome" id="${tituloId}">${nome}</h3>
            ${forkBadge}
          </div>
          <p class="projeto-resumo">${resumo}</p>
          <div class="projeto-linguagens" aria-label="Linguagens do projeto ${nome}">
            ${linguagensHtml}
          </div>
          <div class="projeto-rodape">
            ${linkProjetoHtml}
            ${fonteHtml}
          </div>
          <p class="projeto-hint" aria-hidden="true">Enter: detalhes · ← → ↑ ↓: navegar</p>
          <div class="projeto-detalhes" id="${detalhesId}" hidden>
            <div class="projeto-detalhes-inner">
              <p class="projeto-detalhes-titulo">Detalhes do projeto</p>
              <dl class="projeto-detalhes-grid">
                <div class="projeto-detalhes-item">
                  <dt>Nome</dt>
                  <dd>${nome}</dd>
                </div>
                <div class="projeto-detalhes-item">
                  <dt>Tipo</dt>
                  <dd>${p.fork ? 'Fork' : 'Repositório original'}</dd>
                </div>
                <div class="projeto-detalhes-item">
                  <dt>Origem do resumo</dt>
                  <dd>${fonteDetalhe}</dd>
                </div>
                <div class="projeto-detalhes-item">
                  <dt>Linguagens (bytes)</dt>
                  <dd>
                    <ul class="detalhe-linguagens-lista">${linguagensDetalhe}</ul>
                  </dd>
                </div>
              </dl>
              <div class="projeto-detalhes-acoes">
                ${linkProjetoHtml}
                <button type="button" class="btn-pixel btn-secundario btn-fechar-detalhes" data-action="fechar-detalhes">Voltar ao cartão (←)</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderLinguagens(catalogo) {
    const stats = Array.isArray(catalogo.linguagens) ? catalogo.linguagens.slice() : [];
    const totalBytes = Number(catalogo.total_bytes || 0);

    linguagensResumo.textContent = `Total de bytes (originais): ${totalBytes.toLocaleString('pt-BR')} bytes.`;

    if (stats.length === 0) {
      linguagensLista.innerHTML = '';
      linguagensVazio.hidden = false;
      return;
    }

    linguagensVazio.hidden = true;

    // Ordenação conforme controle
    if (state.rankingMode === 'projetos') {
      stats.sort((a, b) => {
        if (b.projetos !== a.projetos) return b.projetos - a.projetos;
        return String(a.nome).localeCompare(String(b.nome), 'pt-BR');
      });
    } else {
      stats.sort((a, b) => {
        if (b.bytes !== a.bytes) return b.bytes - a.bytes;
        return String(a.nome).localeCompare(String(b.nome), 'pt-BR');
      });
    }

    const max = state.rankingMode === 'projetos'
      ? Math.max(...stats.map((s) => Number(s.projetos || 0)), 1)
      : Math.max(...stats.map((s) => Number(s.bytes || 0)), 1);

    linguagensLista.innerHTML = stats.map((s) => {
      const nome = escapeHtml(s.nome || '');
      const bytes = Number(s.bytes || 0);
      const projetos = Number(s.projetos || 0);
      const percentual = typeof s.percentual === 'number' ? s.percentual : (totalBytes > 0 ? (100 * bytes / totalBytes) : 0);
      const percentualFmt = percentual.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const bytesFmt = bytes.toLocaleString('pt-BR');
      const valor = state.rankingMode === 'projetos' ? projetos : bytes;
      const largura = Math.max(2, (valor / max) * 100);
      const classeBarra = state.rankingMode === 'projetos' ? 'linguagem-barra-fill modo-projetos' : 'linguagem-barra-fill';
      const aria = `${nome}: ${bytesFmt} bytes, ${percentualFmt} por cento, ${projetos} projeto(s)`;

      return `
        <div class="linguagem-row" aria-label="${escapeHtml(aria)}">
          <div class="linguagem-row-topo">
            <p class="linguagem-nome">${nome}</p>
            <p class="linguagem-valores">
              <strong>${bytesFmt}</strong> bytes (${percentualFmt}%)
              · <strong>${projetos}</strong> projeto${projetos === 1 ? '' : 's'}
            </p>
          </div>
          <div class="linguagem-barra" role="img" aria-label="Barra de ${state.rankingMode === 'projetos' ? 'projetos' : 'bytes'} para ${nome}">
            <span class="${classeBarra}" style="width:${largura.toFixed(2)}%"></span>
          </div>
        </div>
      `;
    }).join('');
  }

  // --------------------------------------------------
  // Navegação por teclado nos cartões de projeto
  // --------------------------------------------------
  function isTextInput(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file'].includes(type);
    }
    return false;
  }

  function getProjetoCards() {
    return Array.from(projetosLista.querySelectorAll('.projeto-card'));
  }

  function getCardCenter(card) {
    const r = card.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
  }

  function groupCardsByRows(cards) {
    // Agrupa por linha visual usando tolerância baseada na altura.
    const rows = [];
    const sorted = cards.slice().sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      if (Math.abs(ra.top - rb.top) > 8) return ra.top - rb.top;
      return ra.left - rb.left;
    });
    sorted.forEach((card) => {
      const r = card.getBoundingClientRect();
      const row = rows.find((rw) => Math.abs(rw.top - r.top) <= Math.max(8, r.height * 0.35));
      if (row) {
        row.cards.push(card);
        row.top = Math.min(row.top, r.top);
      } else {
        rows.push({ top: r.top, cards: [card] });
      }
    });
    rows.forEach((row) => row.cards.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left));
    rows.sort((a, b) => a.top - b.top);
    return rows;
  }

  function focusCard(card, options) {
    if (!card) return false;
    const preventScroll = !!(options && options.preventScroll);
    card.focus({ preventScroll });
    if (!preventScroll) {
      const r = card.getBoundingClientRect();
      const margin = 24;
      const out = r.top < margin || r.bottom > (window.innerHeight - margin);
      if (out) {
        card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    }
    return true;
  }

  function moveFocusInGrid(currentCard, direction) {
    const cards = getProjetoCards();
    if (cards.length === 0) return false;
    const idx = cards.indexOf(currentCard);
    if (idx === -1) return false;

    if (direction === 'ArrowLeft') {
      const prev = cards[idx - 1];
      if (prev) { focusCard(prev); return true; }
      return false;
    }
    if (direction === 'ArrowRight') {
      const next = cards[idx + 1];
      if (next) { focusCard(next); return true; }
      return false;
    }

    const rows = groupCardsByRows(cards);
    let rowIndex = -1;
    let colIndex = -1;
    rows.forEach((row, ri) => {
      row.cards.forEach((c, ci) => {
        if (c === currentCard) { rowIndex = ri; colIndex = ci; }
      });
    });
    if (rowIndex === -1) return false;

    const targetRow = direction === 'ArrowUp' ? rows[rowIndex - 1] : rows[rowIndex + 1];
    if (!targetRow) return false;

    const currentCenter = getCardCenter(currentCard).x;
    let best = null;
    let bestDist = Infinity;
    targetRow.cards.forEach((c, ci) => {
      const cx = getCardCenter(c).x;
      const dist = Math.abs(cx - currentCenter);
      const bias = Math.abs(ci - colIndex) * 0.5;
      const score = dist + bias;
      if (score < bestDist) { bestDist = score; best = c; }
    });
    if (best) { focusCard(best); return true; }
    return false;
  }

  function openProjectDetails(card, trigger) {
    if (!card) return;
    const details = card.querySelector('.projeto-detalhes');
    if (!details) return;
    // fecha outros detalhes abertos
    getProjetoCards().forEach((c) => {
      if (c !== card) closeProjectDetails(c, { restoreFocus: false, restoreScroll: false });
    });

    if (!details.hidden) {
      const closeBtn = details.querySelector('[data-action="fechar-detalhes"]');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
      return;
    }

    card.dataset.originScrollY = String(window.scrollY || window.pageYOffset || 0);
    details.hidden = false;
    card.setAttribute('aria-expanded', 'true');
    card.classList.add('detalhes-aberto');

    const closeBtn = details.querySelector('[data-action="fechar-detalhes"]');
    if (closeBtn) {
      closeBtn.focus({ preventScroll: false });
    }
    if (trigger === 'keyboard') {
      const r = card.getBoundingClientRect();
      const margin = 16;
      if (r.top < margin || r.bottom > window.innerHeight - margin) {
        card.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    }
  }

  function closeProjectDetails(card, options) {
    if (!card) return;
    const details = card.querySelector('.projeto-detalhes');
    if (!details || details.hidden) return;
    const restoreFocus = !options || options.restoreFocus !== false;
    const restoreScroll = !options || options.restoreScroll !== false;

    details.hidden = true;
    card.setAttribute('aria-expanded', 'false');
    card.classList.remove('detalhes-aberto');

    if (restoreScroll) {
      const saved = Number(card.dataset.originScrollY);
      if (!Number.isNaN(saved)) {
        window.scrollTo({ top: saved, left: 0, behavior: 'auto' });
      }
    }
    if (restoreFocus) {
      focusCard(card, { preventScroll: true });
      requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const margin = 24;
        if (r.top < margin || r.bottom > (window.innerHeight - margin)) {
          card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        }
      });
    }
    delete card.dataset.originScrollY;
  }

  function isDetailsOpen(card) {
    const details = card ? card.querySelector('.projeto-detalhes') : null;
    return !!(details && !details.hidden);
  }

  function handleProjetosKeydown(e) {
    const target = e.target;
    if (isTextInput(target)) return; // preserva comportamento nativo em campos de texto

    const card = target.closest ? target.closest('.projeto-card') : null;
    if (!card || !projetosLista.contains(card)) return;

    const key = e.key;

    // Fechar detalhes: seta esquerda quando detalhes estão abertos
    if (key === 'ArrowLeft' && isDetailsOpen(card)) {
      const inDetails = !!(target.closest && target.closest('.projeto-detalhes'));
      if (inDetails || target === card) {
        e.preventDefault();
        closeProjectDetails(card, { restoreFocus: true, restoreScroll: true });
        return;
      }
    }

    // Escape também fecha (acessibilidade)
    if (key === 'Escape' && isDetailsOpen(card)) {
      e.preventDefault();
      closeProjectDetails(card, { restoreFocus: true, restoreScroll: true });
      return;
    }

    // Enter/Space no cartão abre detalhes (não intercepta quando está em link/botão)
    if ((key === 'Enter' || key === ' ') && target === card) {
      e.preventDefault();
      openProjectDetails(card, 'keyboard');
      return;
    }

    // Botão fechar
    if ((key === 'Enter' || key === ' ') && target.closest && target.closest('[data-action="fechar-detalhes"]')) {
      e.preventDefault();
      closeProjectDetails(card, { restoreFocus: true, restoreScroll: true });
      return;
    }

    // Navegação por setas na grade
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      const inDetails = !!(target.closest && target.closest('.projeto-detalhes'));
      if (inDetails) {
        // Dentro dos detalhes, só Left fecha (tratado acima). Outras setas não navegam a grade.
        return;
      }
      e.preventDefault();
      moveFocusInGrid(card, key);
      return;
    }
  }

  function handleProjetosClick(e) {
    const closeBtn = e.target.closest ? e.target.closest('[data-action="fechar-detalhes"]') : null;
    if (closeBtn) {
      const card = closeBtn.closest('.projeto-card');
      if (card) closeProjectDetails(card, { restoreFocus: true, restoreScroll: true });
      return;
    }

    const card = e.target.closest ? e.target.closest('.projeto-card') : null;
    if (!card || !projetosLista.contains(card)) return;
    if (e.target.closest('a, button, input, textarea, select, label')) return;
    openProjectDetails(card, 'pointer');
  }

  function setupProjetosKeyboardNav() {
    if (!projetosLista) return;
    projetosLista.addEventListener('keydown', handleProjetosKeydown);
    projetosLista.addEventListener('click', handleProjetosClick);
  }

  function renderCatalogo(catalogo) {
    const anterior = state.catalog;
    state.catalog = catalogo;
    if (anterior?.owner !== catalogo.owner || anterior?.fonte !== catalogo.fonte ||
        JSON.stringify(anterior?.projetos) !== JSON.stringify(catalogo.projetos)) {
      const ativo = document.activeElement;
      const cartao = ativo?.closest('.projeto-card');
      const nome = cartao?.querySelector('.projeto-nome')?.textContent;
      const aberto = cartao && isDetailsOpen(cartao);
      const origemScroll = cartao?.dataset.originScrollY;
      const controle = cartao ? Array.from(cartao.querySelectorAll('a,button')).indexOf(ativo) : -1;
      renderProjetos(catalogo);
      const novo = nome && getProjetoCards().find(c => c.querySelector('.projeto-nome').textContent === nome);
      if (novo) {
        if (aberto) {
          novo.querySelector('.projeto-detalhes').hidden = false;
          novo.setAttribute('aria-expanded', 'true');
          novo.classList.add('detalhes-aberto');
          novo.dataset.originScrollY = origemScroll;
        }
        (novo.querySelectorAll('a,button')[controle] || novo).focus({ preventScroll: true });
      }
    }
    renderLinguagens(catalogo);
  }

  function markCatalogReady() {
    state.catalogReady = true;
    recordLife('catalogo-pronto');
    maybeStartEntry();
  }

  function aplicarCatalogoSucesso(catalogo) {
    renderCatalogo(catalogo);
    const cache = catalogo.cache || {};
    const estado = cache.estado;
    const consultadoEm = formatDateTime(cache.consultado_em);
    const total = Number(catalogo.total || 0);

    if (estado === 'desatualizado') {
      const aviso = catalogo.aviso || {};
      const mensagemFalha = aviso.mensagem || 'Não foi possível atualizar o catálogo.';
      let detalhe = `Mostrando o último catálogo completo. Última atualização bem-sucedida: ${consultadoEm || 'data indisponível'}.`;
      detalhe += ` ${mensagemFalha}`;

      if (aviso.tentar_em) {
        const hora = formatTimeLocal(aviso.tentar_em);
        detalhe += ` Próxima tentativa a partir de ${hora} (horário local).`;
        scheduleRetryEnable(aviso.tentar_em);
      } else {
        btnTentar.disabled = false;
        clearRetryTimer();
      }

      setStatus('status-aviso', 'Catálogo desatualizado. Os dados exibidos podem não refletir a consulta mais recente.', detalhe);
      markCatalogReady();
      return;
    }

    // atual
    clearRetryTimer();
    btnTentar.disabled = false;
    if (total === 0) {
      setStatus('status-ok', 'Catálogo atualizado. Nenhum repositório público encontrado.', consultadoEm ? `Consulta realizada em ${consultadoEm}.` : '');
    } else {
      setStatus('status-ok', 'Catálogo atualizado com sucesso.', consultadoEm ? `Consulta realizada em ${consultadoEm}.` : '');
    }
    markCatalogReady();
  }

  function aplicarFalhaFria(status, payload) {
    // Sem cache: não mostrar cartões históricos nem mensagem de sucesso vazio.
    state.catalog = null;
    projetosLista.innerHTML = '';
    projetosVazio.hidden = true;
    linguagensLista.innerHTML = '';
    linguagensVazio.hidden = true;
    projetosMeta.textContent = '';
    linguagensResumo.textContent = '';

    const erro = (payload && payload.erro) ? payload.erro : {};
    const codigo = erro.codigo;
    const mensagem = erro.mensagem || 'Não foi possível carregar os projetos.';

    if (status === 429 || codigo === 'limite_github') {
      let detalhe = mensagem;
      if (erro.tentar_em) {
        const hora = formatTimeLocal(erro.tentar_em);
        detalhe += ` Próxima tentativa a partir de ${hora} (horário local).`;
        scheduleRetryEnable(erro.tentar_em);
      } else {
        detalhe += ' Tente novamente mais tarde.';
        btnTentar.disabled = false;
        clearRetryTimer();
      }
      setStatus('status-erro', 'Não foi possível carregar os projetos agora (limite de requisições do GitHub).', detalhe);
      markCatalogReady();
      return;
    }

    // 503 / indisponível / outro
    if (erro.tentar_em) {
      const hora = formatTimeLocal(erro.tentar_em);
      setStatus('status-erro', 'Não foi possível carregar os projetos agora.', `${mensagem} Próxima tentativa a partir de ${hora} (horário local).`);
      scheduleRetryEnable(erro.tentar_em);
      markCatalogReady();
      return;
    }
    clearRetryTimer();
    btnTentar.disabled = false;
    setStatus('status-erro', 'Não foi possível carregar os projetos agora.', `${mensagem} Você pode tentar novamente.`);
    markCatalogReady();
  }

  function programarAtualizacao() {
    window.clearTimeout(state.catalogRefreshTimer);
    const cache = state.catalog?.cache;
    if (document.hidden || state.catalogLoading || !cache || cache.estado !== 'atual') return;
    const expira = Date.parse(cache.expira_em);
    if (!(expira > Date.parse(cache.consultado_em))) return; // TTL zero: apenas sob demanda.
    // O servidor informa segundos inteiros. Aguarde o fim do segundo de expiração.
    const espera = Math.max(0, state.catalogRefreshAt - performance.now());
    state.catalogRefreshTimer = window.setTimeout(() => {
      if (!document.hidden) carregarCatalogo();
    }, Math.min(espera, 2147483647));
  }

  async function carregarCatalogo() {
    if (state.catalogLoading) return;
    state.catalogLoading = true;
    window.clearTimeout(state.catalogRefreshTimer);
    clearRetryTimer();
    btnTentar.disabled = true;
    setStatus('', 'Carregando projetos...', 'Consultando o catálogo local.');

    try {
      const resp = await fetch('/api/v1/catalogo', {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        cache: 'no-store',
      });

      let payload = null;
      try {
        payload = await resp.json();
      } catch (_) {
        payload = null;
      }

      if (resp.ok && payload && Array.isArray(payload.projetos)) {
        const servidor = Date.parse(resp.headers.get('Date'));
        const expira = Date.parse(payload.cache?.expira_em);
        state.catalogRefreshAt = performance.now() + expira + 1000 - (Number.isFinite(servidor) ? servidor : Date.now());
        aplicarCatalogoSucesso(payload);
      } else {
        aplicarFalhaFria(resp.status, payload);
      }
    } catch (err) {
      aplicarFalhaFria(0, {
        erro: {
          codigo: 'github_indisponivel',
          mensagem: 'Não foi possível conectar ao servidor local.',
          tentar_em: null,
        },
      });
    } finally {
      state.catalogLoading = false;
      programarAtualizacao();
      // Se scheduleRetryEnable não desabilitou, garantir que botão fique utilizável
      if (!state.retryTimerId) {
        // mas só habilita se não estamos em bloqueio por tempo
        // scheduleRetryEnable já controla isso.
        if (state.lastTentarEm) {
          const t = new Date(state.lastTentarEm).getTime();
          if (!Number.isNaN(t) && t > Date.now()) {
            btnTentar.disabled = true;
          } else {
            btnTentar.disabled = false;
          }
        } else {
          btnTentar.disabled = false;
        }
      }
    }
  }

  // --------------------------------------------------
  // Ranking
  // --------------------------------------------------
  function setRankingMode(mode) {
    state.rankingMode = mode === 'projetos' ? 'projetos' : 'bytes';
    const byBytes = state.rankingMode === 'bytes';
    btnRankingBytes.setAttribute('aria-pressed', byBytes ? 'true' : 'false');
    btnRankingProjetos.setAttribute('aria-pressed', byBytes ? 'false' : 'true');
    if (state.catalog) renderLinguagens(state.catalog);
  }

  // --------------------------------------------------
  // Navegação / histórico
  // --------------------------------------------------
  function focusSectionFromHash(hash, options) {
    if (!hash || hash === '#') return false;
    const id = decodeURIComponent(hash.slice(1));
    if (!id) return false;
    const section = document.getElementById(id);
    if (!section) return false;
    const heading = section.querySelector('h2, h1, h3');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      const preventScroll = !!(options && options.preventScroll);
      heading.focus({ preventScroll });
      return true;
    }
    return false;
  }

  function getProjectLinkIdentity(el) {
    if (!el || !el.classList) return null;
    if (el.classList.contains('projeto-link')) {
      const card = el.closest('.projeto-card');
      const name = card ? card.querySelector('.projeto-nome') : null;
      return { type: 'projeto', name: name ? name.textContent.trim() : null, href: el.getAttribute('href') || '' };
    }
    return null;
  }

  function saveNavigationState() {
    try {
      const active = document.activeElement;
      const project = getProjectLinkIdentity(active);
      const data = {
        fragment: window.location.hash || '',
        scrollY: window.scrollY || window.pageYOffset || 0,
        focusedProject: project,
        ts: Date.now(),
      };
      sessionStorage.setItem('portfolio_nav_state', JSON.stringify(data));
      // also preserve in history.state
      const hist = Object.assign({}, window.history.state || {}, { portfolioNav: data });
      window.history.replaceState(hist, '', window.location.href);
    } catch (_) {
      // ignore
    }
  }

  function restoreNavigationState() {
    let data = null;
    try {
      const fromHistory = window.history.state && window.history.state.portfolioNav;
      const raw = sessionStorage.getItem('portfolio_nav_state');
      data = fromHistory || (raw ? JSON.parse(raw) : null);
    } catch (_) {
      data = null;
    }
    if (!data) return;

    const doRestore = () => {
      if (typeof data.scrollY === 'number') {
        window.scrollTo(0, data.scrollY);
      }
      // restore focus to project card link if possible
      let focused = false;
      if (data.focusedProject && data.focusedProject.type === 'projeto') {
        const links = Array.from(document.querySelectorAll('.projeto-link'));
        const match = links.find((a) => {
          const card = a.closest('.projeto-card');
          const name = card ? card.querySelector('.projeto-nome') : null;
          const nameText = name ? name.textContent.trim() : '';
          return (data.focusedProject.name && nameText === data.focusedProject.name) || (a.getAttribute('href') === data.focusedProject.href);
        });
        if (match) {
          match.focus({ preventScroll: true });
          focused = true;
        }
      }
      if (!focused && data.fragment) {
        focusSectionFromHash(data.fragment, { preventScroll: true });
      }
    };

    // after catalog is rebuilt/rendered
    if (state.catalogReady) {
      // wait a frame to ensure layout
      requestAnimationFrame(() => requestAnimationFrame(doRestore));
    } else {
      // will be restored when catalog ready
      window.__restoreNavPending = true;
    }
  }

  function markEntryDoneFromSession() {
    try {
      return sessionStorage.getItem('portfolio_entry_done') === '1';
    } catch (_) {
      return false;
    }
  }

  function visualsAreReady() {
    return !!(elCanvas && elEntrada && elPortfolio);
  }

  async function prepareVisuals() {
    // CSS já aplicado (stylesheet carregada no head), fontes e canvas
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_) {
      // fallback local segue
    }
    sizeCanvas();
    recordLife('recursos-visuais-prontos');
    state.visualsReady = true;
    maybeStartEntry();
  }

  function maybeStartEntry() {
    if (state.entryDone || state.entryStarted) return;
    if (!state.catalogReady) return;
    if (!state.visualsReady) return;
    if (document.visibilityState !== 'visible') {
      // aguarda aba visível
      return;
    }

    // "Após o DOM montado e uma oportunidade de pintura, iniciar automaticamente..."
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (state.entryDone || state.entryStarted) return;
        if (!state.catalogReady || !state.visualsReady) return;
        if (document.visibilityState !== 'visible') return;
        startEntry();
      });
    });
  }
  function evaluateAudioBeforeEntry() {
    // Áudio nunca integra condição de prontidão.
    // Mas precisamos refletir bloqueio/indisponibilidade.
    if (!state.soundEnabled) {
      // Silenciado durante carga vale para o impacto.
      setAudioStatus('Som silenciado.', false);
      syncAudioButton();
      return;
    }
    if (!audioSupported()) {
      markAudioUnavailable('no-api');
      return;
    }
    // Tentar criar contexto sem gesto: pode ficar suspenso (autoplay policy)
    try {
      if (!state.audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        state.audioCtx = new Ctx();
        state.masterGain = state.audioCtx.createGain();
        state.masterGain.gain.value = 1;
        state.masterGain.connect(state.audioCtx.destination);
      }
    } catch (_) {
      markAudioUnavailable('constructor');
      return;
    }

    if (state.audioCtx.state === 'running') {
      state.audioBlocked = false;
      setAudioStatus('', false);
      syncAudioButton();
      return;
    }

    // suspenso/pending - não retém o primeiro quadro
    markAudioBlocked();
    // tenta retomar em background (pode falhar sem gesto; ok)
    try {
      const p = state.audioCtx.resume();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (state.audioCtx && state.audioCtx.state === 'running') {
            state.audioBlocked = false;
            state.audioUnavailable = false;
            setAudioStatus('', false);
            if (state.masterGain) state.masterGain.gain.value = state.soundEnabled ? 1 : 0;
            syncAudioButton();
            // se já revelou e som habilitado, iniciar trilha
            if (state.entryDone && state.soundEnabled) startTrackIfNeeded();
          } else {
            markAudioBlocked();
          }
        }).catch(() => {
          // mantém bloqueado; animação segue
          markAudioBlocked();
        });
      }
    } catch (_) {
      markAudioBlocked();
    }
  }

  function startEntry() {
    if (state.entryDone || state.entryStarted) return;
    state.entryStarted = true;
    state.entryRunId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    recordLife('entrada-iniciada', { runId: state.entryRunId });

    // avalia áudio (não bloqueia)
    evaluateAudioBeforeEntry();

    if (prefersReducedMotion()) {
      runReducedMotionEntry();
      return;
    }

    runCutAnimation();
  }

  function showPortfolioWithoutEntry() {
    // Used when entry was already completed in this session (reload/back)
    state.entryDone = true;
    state.entryStarted = false;
    hideEntradaOverlay();
    recordLife('entrada-ignorada-sessao');
    // Do not refocus title or replay music automatically.
  }

  async function carregarLinksContato() {
    const contatos = document.querySelectorAll('[data-link-contato]');
    const status = document.getElementById('contatos-status');

    try {
      const resposta = await fetch('/links.json', { cache: 'no-cache' });
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      const destinos = await resposta.json();

      let indisponiveis = 0;
      for (const link of contatos) {
        const destino = destinos?.[link.dataset.linkContato];
        try {
          const url = new URL(typeof destino === 'string' ? destino : '');
          if (!['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)) {
            throw new Error('Protocolo de contato inválido');
          }

          link.href = url.href;
          if (url.protocol === 'mailto:' || url.protocol === 'tel:') {
            link.textContent = url.pathname;
          }
        } catch (_) {
          indisponiveis += 1;
        }
      }

      if (indisponiveis) status.textContent = 'Alguns links de contato estão indisponíveis.';
    } catch (_) {
      status.textContent = 'Não foi possível carregar os links de contato.';
    }
  }

  function setupDevtoolsGuard() {
    // Proteção por "boa-fé": intercepta apenas atalhos comuns de DevTools que o
    // navegador entrega à página. Não bloqueia menu do navegador, não detecta
    // tamanho de janela e não cria loop de recarga (navega uma vez para /404).
    if (window.__portfolioDevtoolsGuardInstalled) return;
    window.__portfolioDevtoolsGuardInstalled = true;
    window.addEventListener('keydown', (e) => {
      const key = String(e.key || '').toLowerCase();
      const code = e.keyCode || e.which || 0;
      const isF12 = key === 'f12' || code === 123;
      const ctrlOrMeta = !!(e.ctrlKey || e.metaKey);
      const shift = !!e.shiftKey;
      const isDevtoolsCombo = ctrlOrMeta && shift && ['i', 'j', 'c', 'k'].includes(key);
      const isMacCombo = !!(e.metaKey && e.altKey) && ['i', 'j', 'c', 'u'].includes(key);
      if (isF12 || isDevtoolsCombo || isMacCombo) {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.location.assign('/404?src=devtools');
        } catch (_) {
          window.location.href = '/404?src=devtools';
        }
      }
    }, { capture: true });
  }

  function init() {
    setupDevtoolsGuard();
    syncAudioButton();
    carregarLinksContato();

    // Se API de áudio ausente, indicar desde já (não bloqueia entrada)
    if (!audioSupported()) {
      // only mark unavailable when user tries to activate? spec says "Se a API estiver ausente... indicar indisponibilidade de imediato."
      markAudioUnavailable('no-api');
    }

    btnSom.addEventListener('click', (e) => {
      e.preventDefault();
      handleSoundButtonClick();
    });

    if (btnPularEntrada) {
      btnPularEntrada.addEventListener('click', (e) => {
        e.preventDefault();
        skipEntry();
      });
    }

    btnTentar.addEventListener('click', () => {
      carregarCatalogo();
    });

    btnRankingBytes.addEventListener('click', () => setRankingMode('bytes'));
    btnRankingProjetos.addEventListener('click', () => setRankingMode('projetos'));

    setupProjetosKeyboardNav();

    window.addEventListener('hashchange', () => {
      if (!elPortfolio.hidden) focusSectionFromHash(window.location.hash);
      // save state after hash navigation
      saveNavigationState();
    });

    // Save state before leaving to external project link (same tab)
    document.addEventListener('click', (e) => {
      const link = e.target && e.target.closest ? e.target.closest('a.projeto-link') : null;
      if (link) {
        saveNavigationState();
      }
    }, true);

    window.addEventListener('beforeunload', () => {
      saveNavigationState();
    });

    // bfcache / back-forward
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        recordLife('pageshow-bfcache');
        // Restore without replaying entry or refocusing title
        state.entryDone = true;
        state.entryStarted = false;
        hideEntradaOverlay();
        // Ensure we don't duplicate music: if track already playing, keep; if not, don't auto-start unless enabled and running
        if (state.soundEnabled && state.audioCtx && state.audioCtx.state === 'running' && !state.audioUnavailable) {
          startTrackIfNeeded();
        }
        // Rebuild/refresh catalog and restore nav
        carregarCatalogo().then(() => {
          restoreNavigationState();
        }).catch(() => {
          restoreNavigationState();
        });
      }
    });

    document.addEventListener('visibilitychange', () => {
      programarAtualizacao();
      if (document.visibilityState === 'visible') {
        maybeStartEntry();
      }
    });

    window.addEventListener('resize', () => {
      if (!state.entryDone && !state.entryStarted) {
        sizeCanvas();
      }
    });

    // If returning within same session and entry was already done, skip entry.
    const alreadyDone = markEntryDoneFromSession();
    if (alreadyDone) {
      state.restoring = true;
      showPortfolioWithoutEntry();
      // still load catalog and then restore navigation
      prepareVisuals().catch(() => {});
      carregarCatalogo().then(() => {
        restoreNavigationState();
        state.restoring = false;
      }).catch(() => {
        restoreNavigationState();
        state.restoring = false;
      });
      return;
    }

    // Normal first entry flow
    // Start catalog immediately
    carregarCatalogo();
    // Prepare visuals
    prepareVisuals().catch(() => {
      state.visualsReady = true;
      maybeStartEntry();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
