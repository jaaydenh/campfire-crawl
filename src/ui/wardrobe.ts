import { CLOTH, lockReason, HAIR, SCARVES, SKIN, goldEarned, heroLook } from '../art/looks';
import { HERO_COLORS, PALETTE_HEX } from '../art/palette';
import type { HeroLook, HeroProfile } from '../types';
import { heroUrl, seatedUrl } from './campscene';
import { esc } from './hud';

const labels: Record<keyof HeroLook, string[]> = {
  style: ['Short', 'Long', 'Braid', 'Topknot'],
  head: ['Bare', 'Chief’s helm', 'Reed crown'],
  cape: ['None', 'Ranger', 'Spectral'],
  pin: ['None', 'Heart', 'Ember'],
  pose: ['Auto', 'Warm hands', 'Sit'],
  hair: ['Chestnut', 'Black', 'Honey', 'Copper', 'Violet', 'Silver'],
  skin: ['Peach', 'Porcelain', 'Tan', 'Umber', 'Deep'],
  beard: ['Clean-shaven', 'Beard'],
  color: ['Blue', 'Red', 'Green', 'Gold', 'Rose'],
  scarf: ['None', 'Red', 'Blue', 'Green', 'Gold'],
};

/** The preview is a private draft. Only Save passes a look back to the game. */
export function wardrobe(profiles: HeroProfile[], choices: number[], first: number, close: (changes?: Map<number, HeroLook>) => void): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'screen dim over wardrobe';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Appearance');
  let idx = first;
  const drafts = new Map<number, HeroLook>();
  function draw(focus?: string): void {
    const p = profiles[idx];
    const look = drafts.get(idx) ?? heroLook(p);
    const line = (key: keyof HeroLook, label: string, palette?: string[], order?: number[]) => {
      const options = (order ?? labels[key].map((_, i) => i)).map(i => {
        const name = labels[key][i];
        const locked = lockReason(p, key, i);
        const dye = palette?.[i];
        const content = dye ? `<i style="--dye:${PALETTE_HEX[dye[0]]};--shade:${PALETTE_HEX[dye[1]]}"></i>` : name;
        return `<button type="button" aria-label="${name}" aria-pressed="${(look[key] ?? 0) === i}" data-field="${key}" data-n="${i}"
          title="${locked || name}" ${locked ? 'disabled' : ''}>${content}</button>`;
      }).join('');
      return `<div class="dyes" role="group" aria-label="${label}"><span>${label}</span>${options}</div>`;
    };
    panel.dataset.profile = String(idx);
    panel.innerHTML = `<div class="panel pop wardrobe-box">
      <div class="row"><h3 class="grow">Appearance</h3>${choices.length > 1 ? choices.map(i =>
        `<button class="btn tiny ${i === idx ? '' : 'ghost'}" data-profile-pick="${i}" aria-pressed="${i === idx}">${esc(profiles[i].name)}</button>`).join('') : ''}</div>
      <div class="wardrobe-body">
        <div class="outfit-view">
          <b style="color:${HERO_COLORS[look.color]}">${esc(p.name)}</b>
          <img width="154" height="189" src="${seatedUrl(look)}" alt="At the campfire">
          <div class="row center"><img width="48" height="48" src="${heroUrl(look)}" alt="Front"><img width="48" height="48" src="${heroUrl(look, true)}" alt="Side"></div>
        </div>
        <div class="col">
          ${line('style', 'Hairstyle')}
          ${line('hair', 'Hair colour', HAIR)}
          ${line('skin', 'Skin tone', SKIN, [1, 0, 2, 3, 4])}
          ${line('beard', 'Facial hair')}
          ${line('color', 'Outfit', CLOTH)}
          ${line('scarf', 'Scarf', SCARVES)}
          ${line('head', 'Headwear')}
          ${line('cape', 'Cape')}
          ${line('pin', 'Rescue pin')}
          ${line('pose', 'Idle pose')}
        </div>
      </div>
      <div class="row"><span class="small muted grow">${goldEarned(p) ? 'Gold scarf unlocked' : 'Clear a route without falling to earn the gold scarf.'}</span>
        <button class="btn ghost" data-cancel>Cancel</button><button class="btn" data-save>${drafts.size > 1 ? 'Save all' : 'Save'}</button></div>
    </div>`;
    if (focus) {
      panel.querySelector('.pop')?.classList.remove('pop');
      panel.querySelector<HTMLButtonElement>(focus)?.focus();
    }
  }
  // Keep Space and Tab on the wardrobe buttons instead of passing them to the game.
  panel.onkeydown = ev => {
    if (ev.key !== 'Escape') ev.stopPropagation();
    if (ev.key === 'Tab') {
      const buttons = panel.querySelectorAll<HTMLButtonElement>('button:enabled');
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (ev.target === (ev.shiftKey ? first : last)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      }
    }
    if (ev.repeat && (ev.code === 'Enter' || ev.code === 'Space')) ev.preventDefault();
  };
  panel.onclick = ev => {
    ev.stopPropagation();
    const btn = (ev.target as HTMLElement).closest('button');
    if (ev.target === panel || btn?.hasAttribute('data-cancel')) return close();
    if (!btn || btn.disabled) return;
    if (btn.hasAttribute('data-save')) return close(drafts);
    if (btn.dataset.profilePick) {
      idx = Number(btn.dataset.profilePick);
      draw(`[data-profile-pick="${idx}"]`);
    } else if (btn.dataset.field) {
      const key = btn.dataset.field as keyof HeroLook;
      const draft = drafts.get(idx) ?? heroLook(profiles[idx]);
      draft[key] = Number(btn.dataset.n);
      drafts.set(idx, draft);
      draw(`[data-field="${key}"][aria-pressed="true"]`);
    }
  };
  draw();
  return panel;
}
