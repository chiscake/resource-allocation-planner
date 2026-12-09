<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { portalToBody } from '$lib/components/ui/portal';

  let {
    content,
    class: className = '',
    children,
  }: {
    /** Tooltip body (instrument hint). */
    content: string;
    class?: string;
    children?: Snippet;
  } = $props();

  const uid = $props.id();
  const tipId = `${uid}-tip`;
  const descId = `${uid}-desc`;

  let open = $state(false);
  /** Kept open after click/tap until dismiss (outside / Escape / second tap). */
  let sticky = $state(false);
  let triggerEl = $state<HTMLButtonElement | null>(null);
  let tipEl = $state<HTMLElement | null>(null);
  let coords = $state({ top: 0, left: 0 });

  let showTimer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  const fadeMs = $derived(prefersReducedMotion.current ? 0 : 200);

  function clearTimers() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function updatePosition() {
    if (!triggerEl || typeof window === 'undefined') return;
    const r = triggerEl.getBoundingClientRect();
    const tipW = tipEl?.offsetWidth ?? 280;
    const tipH = tipEl?.offsetHeight ?? 48;
    const gap = 8;
    const pad = 8;

    let left = r.left + r.width / 2 - tipW / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tipW - pad));

    const belowTop = r.bottom + gap;
    const aboveTop = r.top - tipH - gap;
    const fitsBelow = belowTop + tipH <= window.innerHeight - pad;
    const top = fitsBelow || aboveTop < pad ? belowTop : Math.max(pad, aboveTop);

    coords = { top, left };
  }

  async function reveal(asSticky: boolean) {
    clearTimers();
    sticky = asSticky;
    open = true;
    await tick();
    updatePosition();
    await tick();
    updatePosition();
  }

  function scheduleShow() {
    if (open) return;
    clearTimers();
    showTimer = setTimeout(() => {
      void reveal(false);
    }, 120);
  }

  function scheduleHide() {
    if (sticky) return;
    clearTimers();
    hideTimer = setTimeout(() => {
      open = false;
      sticky = false;
    }, 80);
  }

  function dismiss() {
    clearTimers();
    open = false;
    sticky = false;
  }

  function onPointerEnter(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    scheduleShow();
  }

  function onPointerLeave(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    scheduleHide();
  }

  function onFocus() {
    scheduleShow();
  }

  function onBlur() {
    scheduleHide();
  }

  function onClick() {
    if (open && sticky) {
      dismiss();
      return;
    }
    void reveal(true);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      dismiss();
    }
  }

  function onDocPointerDown(e: PointerEvent) {
    if (!open || !sticky) return;
    const target = e.target as Node | null;
    if (!target) return;
    if (triggerEl?.contains(target) || tipEl?.contains(target)) return;
    dismiss();
  }

  $effect(() => {
    if (!open || typeof window === 'undefined') return;
    const onReposition = () => updatePosition();
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  });
</script>

<svelte:window onkeydown={onKeydown} />
<svelte:document onpointerdown={onDocPointerDown} />

<button
  bind:this={triggerEl}
  type="button"
  class={[
    'inline-flex max-w-full cursor-help items-center gap-1 rounded-sm text-left',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2',
    className,
  ]}
  aria-describedby="{descId}{open ? ` ${tipId}` : ''}"
  onpointerenter={onPointerEnter}
  onpointerleave={onPointerLeave}
  onfocus={onFocus}
  onblur={onBlur}
  onclick={onClick}
>
  {@render children?.()}
  <span class="select-none text-sm font-normal text-text-faint" aria-hidden="true">?</span>
</button>

<span id={descId} class="sr-only">{content}</span>

{#if open}
  <div
    bind:this={tipEl}
    id={tipId}
    role="tooltip"
    class="pointer-events-none fixed z-50 max-w-xs rounded-[8px] border border-border bg-bg px-3 py-2 text-sm leading-snug text-text-muted shadow-[0_12px_28px_-8px_rgba(0,0,0,0.08)]"
    style:top="{coords.top}px"
    style:left="{coords.left}px"
    transition:fade={{ duration: fadeMs }}
    {@attach portalToBody}
  >
    {content}
  </div>
{/if}
