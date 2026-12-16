<script lang="ts">
  import type { PlaybackState } from '@shared/types';
  import {
    MAX_VOLUME,
    MIN_VOLUME,
    VOLUME_TUNING as T,
    evaluate,
    liveLimit,
  } from '@shared/volumeGuard';

  let { playback, onerror }: { playback: PlaybackState | null; onerror: (m: string) => void } =
    $props();

  let local = $state(0);
  // Raise waiting for the user's confirmation (nothing has been sent for it yet).
  let pending = $state<number | null>(null);
  // Device volume at the start of a slider gesture; null when not dragging.
  let dragBase: number | null = null;
  let lastEval: { value: number; confirm: boolean } | null = null;
  let liveValue = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSent = Date.now();

  const clamp = (v: number) => Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(v)));

  // Follow the device unless the user is interacting.
  $effect(() => {
    if (
      playback?.volume != null &&
      dragBase === null &&
      pending === null &&
      Date.now() - lastSent > 1500
    )
      local = playback.volume;
  });

  async function send(v: number) {
    lastSent = Date.now();
    const r = await window.raumfeld.setVolume(v);
    if (!r.ok) onerror(r.error);
  }

  // Trailing throttle so a drag/scroll doesn't flood the speaker with SOAP calls.
  function sendThrottled(v: number) {
    liveValue = v;
    lastSent = Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => void send(liveValue), T.sendThrottleMs);
  }

  function setPending(v: number) {
    clearTimeout(timer);
    pending = v;
    local = v;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(cancel, T.confirmTimeoutMs);
  }

  function confirm() {
    if (pending === null) return;
    const v = pending;
    pending = null;
    clearTimeout(pendingTimer);
    void send(v);
  }

  function cancel() {
    pending = null;
    clearTimeout(pendingTimer);
    local = playback?.volume ?? local;
    lastSent = 0;
  }

  // ---- slider (drag + keyboard) ----
  function onPointerDown() {
    dragBase = playback?.volume ?? local;
  }

  function onInput(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    let raw = Number(el.value);
    const base = dragBase ?? (pending !== null ? (playback?.volume ?? local) : local);
    if (pending !== null) cancel();
    lastEval = evaluate(base, raw);
    local = lastEval.value;
    el.value = String(local); // snap the thumb back when quietly clamped
    sendThrottled(lastEval.confirm ? Math.min(local, liveLimit(base)) : local);
  }

  function onChange() {
    clearTimeout(timer);
    const base = dragBase;
    dragBase = null;
    if (lastEval?.confirm) {
      const limit = liveLimit(base ?? playback?.volume ?? local);
      void send(Math.min(lastEval.value, limit));
      setPending(lastEval.value);
    } else {
      void send(local);
    }
    lastEval = null;
  }

  function onPointerUp() {
    // `change` normally clears the gesture; this covers a click with no value change.
    setTimeout(() => (dragBase = null), 50);
  }

  // ---- stepping (wheel, trackpad, buttons) ----
  function stepBy(delta: number) {
    if (playback?.volume == null) return;
    const base = pending !== null ? playback.volume : local;
    if (pending !== null) cancel();
    const r = evaluate(base, clamp(base + delta));
    local = r.value;
    sendThrottled(r.confirm ? Math.min(r.value, liveLimit(base)) : r.value);
    if (r.confirm) setPending(r.value);
  }

  let acc = 0;
  function wheel(node: HTMLElement) {
    const handler = (e: WheelEvent) => {
      if (e.ctrlKey || playback?.volume == null) return; // ctrl = trackpad pinch
      // macOS turns Shift+wheel into horizontal scroll.
      const d = e.shiftKey && e.deltaY === 0 ? e.deltaX : e.deltaY;
      if (d === 0) return;
      e.preventDefault();
      const W = T.wheel;
      let steps: number;
      if (e.deltaMode !== 0 || Math.abs(d) >= W.notchMinDelta) {
        acc = 0;
        steps = 1;
      } else {
        acc += Math.abs(d);
        steps = Math.floor(acc / W.trackpadPxPerStep);
        acc -= steps * W.trackpadPxPerStep;
      }
      steps = Math.min(steps, W.maxStepsPerEvent);
      if (steps === 0) return;
      const mult = e.shiftKey ? W.shiftMultiplier : 1;
      stepBy((d < 0 ? 1 : -1) * steps * W.step * mult);
    };
    node.addEventListener('wheel', handler, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', handler) };
  }

  // ---- −/+ buttons with hold-to-repeat ----
  let repeatTimer: ReturnType<typeof setTimeout> | undefined;
  function startRepeat(dir: 1 | -1) {
    stopRepeat();
    stepBy(dir);
    repeatTimer = setTimeout(function tick() {
      stepBy(dir);
      repeatTimer = setTimeout(tick, T.repeat.intervalMs);
    }, T.repeat.delayMs);
  }
  function stopRepeat() {
    clearTimeout(repeatTimer);
  }
  function keyClick(e: MouseEvent, dir: 1 | -1) {
    if (e.detail === 0) stepBy(dir); // keyboard activation; pointer is handled on pointerdown
  }

  function onWindowKey(e: KeyboardEvent) {
    if (pending === null) return;
    if (e.key === 'Escape') cancel();
    else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) confirm();
  }

  async function toggleMute() {
    const r = await window.raumfeld.setMute(!playback?.mute);
    if (!r.ok) onerror(r.error);
  }

  const noVolume = $derived(playback?.volume == null);
</script>

<svelte:window onkeydown={onWindowKey} onpointerup={stopRepeat} onpointercancel={stopRepeat} />

<div class="wrap">
  <div class="row" use:wheel>
    <button
      class={playback?.mute ? 'muted' : 'mute'}
      onclick={toggleMute}
      aria-pressed={playback?.mute === true}
      title={playback?.mute ? 'Unmute' : 'Mute'}
    >
      {playback?.mute ? '🔇' : '🔊'}
    </button>
    <button
      class="step"
      aria-label="Volume down"
      disabled={noVolume}
      onpointerdown={() => startRepeat(-1)}
      onclick={(e) => keyClick(e, -1)}>−</button
    >
    <input
      type="range"
      min={MIN_VOLUME}
      max={MAX_VOLUME}
      step="1"
      value={local}
      onpointerdown={onPointerDown}
      onpointerup={onPointerUp}
      oninput={onInput}
      onchange={onChange}
      aria-label="Volume"
      disabled={noVolume}
    />
    <button
      class="step"
      aria-label="Volume up"
      disabled={noVolume}
      onpointerdown={() => startRepeat(1)}
      onclick={(e) => keyClick(e, 1)}>+</button
    >
    <span class="val">{local}</span>
  </div>

  {#if pending !== null}
    <div class="confirm" role="alertdialog" aria-label="Confirm volume">
      <span>⚠ Raise to {pending}?</span>
      <button class="ok" onclick={confirm}>Confirm ↵</button>
      <button onclick={cancel}>Cancel Esc</button>
    </div>
  {/if}
</div>

<style>
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  input {
    flex: 1;
    accent-color: var(--accent);
  }
  .val {
    width: 2.5em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .step {
    min-width: 2em;
    user-select: none;
  }
  .mute[aria-pressed='true'] {
    border-color: var(--danger);
  }
  .muted {
    background-color: var(--danger);
    opacity: 0.75;
  }
  .confirm {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border: 1px solid var(--danger);
    border-radius: 6px;
  }
  .confirm span {
    flex: 1;
  }
  .ok {
    border-color: var(--danger);
  }
</style>
