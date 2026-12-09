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
    catalogOwner: '',
    catalogLoading: false,
    catalogReady: false,
    rankingMode: 'bytes',
    retryTimerId: null,
    lastTentarEm: null,

    entryStarted: false,
    entryDone: false,
    entryRunId: null,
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
  const elEntradaStatus = document.getElementById('entrada-status');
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

  function drawPedro(ctx, cx, cy, pose, scale) {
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
    if (pose === 'anticipation') {
      armDx = -2; armDy = 1; legSpread = 1; lean = -1;
    } else if (pose === 'impact') {
      armDx = 6; armDy = -2; legSpread = 2; lean = 2;
    }

    // shadow
    p(-10 + lean, 28, 20, 2, 'rgba(0,0,0,0.35)');

    // legs
    p(-6 - legSpread + lean, 16, 4, 10, pants);
    p(2 + legSpread + lean, 16, 4, 10, pants);
    // shoes
    p(-7 - legSpread + lean, 25, 5, 3, shoe);
    p(2 + legSpread + lean, 25, 5, 3, shoe);

    // torso
    p(-7 + lean, 4, 14, 13, shirt);
    // collar/detail
    p(-1 + lean, 4, 2, 2, '#4f8dff');

    // badge TI
    p(2 + lean, 9, 5, 4, badge);
    // "TI" pixels (simplificado)
    p(3 + lean, 10, 1, 2, badgeText);
    p(4 + lean, 10, 2, 1, badgeText);

    // belt
    p(-7 + lean, 15, 14, 2, '#1f2340');

    // head
    p(-5 + lean, -8, 10, 10, skin);
    // hair
    p(-5 + lean, -9, 10, 3, hair);
    p(-6 + lean, -7, 2, 4, hair);
    p(4 + lean, -7, 2, 3, hair);
    // eye
    p(1 + lean, -4, 2, 2, eye);
    // ear
    p(-6 + lean, -3, 1, 2, skin);

    // left arm (back)
    p(-10 + lean, 6 - armDy, 3, 8, shirt);
    p(-10 + lean, 13 - armDy, 3, 2, skin);

    // right arm (action arm)
    if (pose === 'impact') {
      // extended arm forward/down-right for slash
      p(7 + lean, 5, 8, 3, shirt);
      p(14 + lean, 4, 3, 3, skin);
      // sword-like slash trail handled separately
    } else {
      p(7 + lean + armDx, 6 + armDy, 3, 8, shirt);
      p(7 + lean + armDx, 13 + armDy, 3, 2, skin);
    }

    // small accent pixels (TI vibe)
    p(-9 + lean, 6, 1, 1, accent);
  }

  function drawCover(ctx, w, h, split) {
    // split: null or {offsetX, offsetY, progress}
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

  function drawDiagonalSlash(ctx, w, h) {
    ctx.save();
    ctx.strokeStyle = '#fff7c2';
    ctx.lineWidth = 6;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.stroke();
    ctx.strokeStyle = '#ffcc4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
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

  function runCutAnimation() {
    const start = performance.now();
    const impactMs = 300;
    const endMs = 850;
    let impactDone = false;

    // Prepare: size canvas once
    sizeCanvas();

    // Make overlay background transparent so split reveals the real DOM behind.
    elEntrada.style.background = 'transparent';
    elEntrada.classList.add('entrada-corte');

    function frame(now) {
      const elapsed = now - start;
      const { ctx, w, h } = sizeCanvas();

      // clear
      ctx.clearRect(0, 0, w, h);

      if (elapsed < impactMs) {
        // Pose 1 (0-150) or Pose 2 (150-300)
        drawCover(ctx, w, h, null);
        const pose = elapsed < 150 ? 'rest' : 'anticipation';
        drawPedro(ctx, w * 0.5, h * 0.52, pose, Math.max(3, Math.min(5, Math.floor(w / 180))));
      } else if (!impactDone) {
        // Primeiro quadro com a diagonal completa (referência de sincronização)
        impactDone = true;
        drawCover(ctx, w, h, null);
        drawPedro(ctx, w * 0.5, h * 0.52, 'impact', Math.max(3, Math.min(5, Math.floor(w / 180))));
        drawDiagonalSlash(ctx, w, h);

        // Registrar visual e som no mesmo tick do quadro
        recordVisual('impacto-corte', { runId: state.entryRunId, elapsedMs: elapsed });
        if (state.soundEnabled && state.audioCtx && state.audioCtx.state === 'running' && !state.audioUnavailable) {
          playImpactOnce();
        } else {
          recordAudio('impacto', { kind: 'ignorado', reason: (!state.soundEnabled ? 'silenciado' : 'audio-nao-disponivel') });
        }
        // Mantém o quadro do impacto visível neste frame; a separação começa no próximo.
      } else {
        // Split animation (from impact to end)
        const t = Math.min(1, (elapsed - impactMs) / (endMs - impactMs));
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
        drawPedro(ctx, w * 0.5, h * 0.52, 'impact', Math.max(3, Math.min(5, Math.floor(w / 180))));
        ctx.restore();

        ctx.save();
        ctx.translate(-offsetX, offsetY);
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath(); ctx.clip();
        drawPedro(ctx, w * 0.5, h * 0.52, 'impact', Math.max(3, Math.min(5, Math.floor(w / 180))));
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

        if (elapsed >= endMs + 100) {
          recordLife('animacao-fim', { runId: state.entryRunId, elapsedMs: elapsed });
          revealPortfolioFinal();
          return;
        }
      }

      requestAnimationFrame(frame);
    }

    recordVisual('entrada-inicio', { runId: state.entryRunId });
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
    const owner = typeof catalogo.owner === 'string' && catalogo.owner.trim()
      ? catalogo.owner.trim()
      : state.catalogOwner;
    projetosMeta.textContent = `${catalogo.total ?? projetos.length} repositório(s) no catálogo.`;

    if (projetos.length === 0) {
      projetosLista.innerHTML = '';
      projetosVazio.hidden = false;
      return;
    }

    projetosVazio.hidden = true;
    projetosLista.innerHTML = projetos.map((p) => {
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
      if (p.origem_resumo === 'descricao') {
        fonteHtml = '<span class="projeto-fonte">Resumo: descrição do repositório.</span>';
      } else if (p.origem_resumo === 'readme') {
        const fonteSegura = sanitizeGithubReadmeUrl(p.fonte_resumo, nomeCru, owner);
        if (fonteSegura) {
          fonteHtml = `<span class="projeto-fonte">Resumo: <a href="${escapeHtml(fonteSegura)}" target="_blank" rel="noopener noreferrer">README</a>.</span>`;
        } else {
          fonteHtml = '<span class="projeto-fonte">Resumo: README.</span>';
        }
      } else {
        fonteHtml = '<span class="projeto-fonte">Resumo: finalidade não documentada.</span>';
      }

      const linkProjetoHtml = urlSegura
        ? `<a class="projeto-link" href="${escapeHtml(urlSegura)}">Abrir no GitHub <span class="externo-indicador" aria-label="(destino externo)">(externo)</span></a>`
        : '<span class="projeto-link-indisponivel" aria-label="Link do projeto indisponível">Link indisponível</span>';

      return `
        <article class="projeto-card">
          <div class="projeto-topo">
            <h3 class="projeto-nome">${nome}</h3>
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

  function renderCatalogo(catalogo) {
    state.catalog = catalogo;
    if (catalogo && typeof catalogo.owner === 'string' && catalogo.owner.trim()) {
      state.catalogOwner = catalogo.owner.trim();
    }
    renderProjetos(catalogo);
    renderLinguagens(catalogo);
  }

  function markCatalogReady() {
    state.catalogReady = true;
    if (elEntradaStatus) elEntradaStatus.textContent = 'Carregando portfólio...';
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
      const codigo = aviso.codigo;
      const mensagemFalha = aviso.mensagem || 'Não foi possível atualizar o catálogo.';
      let detalhe = `Mostrando o último catálogo completo. Última atualização bem-sucedida: ${consultadoEm || 'data indisponível'}.`;
      detalhe += ` ${mensagemFalha}`;

      if (codigo === 'limite_github') {
        if (aviso.tentar_em) {
          const hora = formatTimeLocal(aviso.tentar_em);
          detalhe += ` Próxima tentativa a partir de ${hora} (horário local).`;
          scheduleRetryEnable(aviso.tentar_em);
        } else {
          btnTentar.disabled = false;
          clearRetryTimer();
        }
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

  async function carregarCatalogo() {
    if (state.catalogLoading) return;
    state.catalogLoading = true;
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

  function init() {
    syncAudioButton();

    // Se API de áudio ausente, indicar desde já (não bloqueia entrada)
    if (!audioSupported()) {
      // only mark unavailable when user tries to activate? spec says "Se a API estiver ausente... indicar indisponibilidade de imediato."
      markAudioUnavailable('no-api');
    }

    btnSom.addEventListener('click', (e) => {
      e.preventDefault();
      handleSoundButtonClick();
    });

    btnTentar.addEventListener('click', () => {
      carregarCatalogo();
    });

    btnRankingBytes.addEventListener('click', () => setRankingMode('bytes'));
    btnRankingProjetos.addEventListener('click', () => setRankingMode('projetos'));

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
    elEntradaStatus.textContent = 'Carregando portfólio...';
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
