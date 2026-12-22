import { heroLook } from '../art/looks';
import { IC, O } from '../art/manifest';
import { WOODS_PINS } from '../art/woods/hud';
import { G } from '../core';
import { ITEMS } from '../data/items';
import { BOSS_LINES } from '../data/monsters';
import { tierDef } from '../data/tiers';
import { FEATS, clearFeat, livesAtRisk, type RunSummary } from '../run';
import type { RunState } from '../types';
import type { MapDef } from '../world/mapdef';
import { portraitUrl } from './campscene';
import { HERO_COLORS, esc, ico, itemIco } from './hud';
import { picture } from './picture';
import './woods-results.css';

function portrait(profile: number, color: number): string {
  const hero = G.save?.heroes[profile];
  const image = portraitUrl(hero ? heroLook(hero) : color);
  return `<i class="hud-portrait" style="--face:url(${image})"></i>`;
}

const landmark = (frame: O) => `<i class="result-object" style="--i:${frame}"></i>`;
const action = (act: 'go' | 'done', label: string) =>
  `<button class="btn" data-act="${act}" data-default>${label}</button>`;
const keys = '<span class="result-keys"><kbd>Space</kbd> or <kbd>Enter</kbd></span>';

type Fall = { fallen: number; lostRescue: boolean } | { lost: number; waiting: boolean };

/** A turn can end with a life still on the map. A co-op wipe never does. */
export function woodsFall(r: RunState, fall: Fall): string {
  const heroes = r.heroes.map(h => G.save!.heroes[h.profile]);
  const lost = 'fallen' in fall ? (fall.lostRescue ? 2 : 0) : fall.lost;
  const risk = livesAtRisk(r);
  const checkpoint = r.checkpoint ? `campfire ${r.checkpoint}` : 'the trailhead';
  const marker = picture('pin-fallen', () => WOODS_PINS.fallen);
  let heading: string, faces: string, recovery: string, next: string;
  if ('fallen' in fall) {
    const hero = heroes[fall.fallen];
    const rh = r.heroes[fall.fallen];
    faces = portrait(rh.profile, hero.color);
    heading = `<span style="color:${HERO_COLORS[hero.color]}">${esc(hero.name)}</span> has fallen`;
    const who = heroes.length === 1 ? 'You return' : `${esc(hero.name)} returns`;
    recovery = `${who} at full health with <b>+${Math.ceil(rh.bonusHp ?? 0)} comeback HP</b> for one turn.`;
    next = heroes.length === 1 ? keys : `<span>Next up &nbsp;<b style="color:${HERO_COLORS[heroes[r.active].color]}">${esc(heroes[r.active].name)}</b></span>`;
  } else {
    faces = r.heroes.map((rh, h) => portrait(rh.profile, heroes[h].color)).join('');
    heading = 'Everyone is down';
    recovery = 'Full health for everyone, plus <b>comeback HP</b> until the next fire.';
    next = fall.waiting ? 'Waiting for the host to continue.' : 'The party sets out together.';
  }

  const fate = lost
    ? `<i class="loss-mark"></i><div><b>${lost} ${lost === 1 ? 'life' : 'lives'} lost</b>
       <p>${'fallen' in fall ? 'You fell again before reaching the green cross.' : 'No one could reach the fallen.'}${r.lives ? '' : ' This is your last attempt.'}</p></div>`
    : `<img alt="" src="${marker}"><div><b>${r.lives ? 'Recover this life' : 'Rescue your last life'}</b>
       <p>Reach the green cross on your map before the next fall.</p></div>`;
  return `<div class="screen dim woods-fall"><div class="panel">
    <header>
      <div class="fallen-faces">${faces}</div><h3 class="grow">${heading}</h3>
      <div class="life-count"><b>${ico(IC.LifeUI, 'sm')}${r.lives} shared ${r.lives === 1 ? 'life' : 'lives'} left</b>
        ${risk ? `<span>+${risk} to rescue</span>` : ''}</div>
    </header>
    <div class="fall-fate ${lost ? 'spent' : ''}">${fate}</div>
    <div class="fall-note">${ico(IC.HeartUI)}<p>${recovery}</p></div>
    <div class="fall-note">${landmark(O.CampfireOn0)}<p>Regroup at <b>${checkpoint}</b>. Monsters ahead return. Doors stay open, puzzles stay solved and looted chests stay empty.</p></div>
    <footer>${next}${'waiting' in fall && fall.waiting ? '' : action('go', 'Continue')}</footer>
  </div></div>`;
}

// Keep the complete achievement names on the row, even when all three
// firsts are earned together. Short labels leave room for four heroes.
function featLabel(feat: string, tier: number): string {
  if (feat === FEATS.half) return 'Halfway campfire';
  if (feat === FEATS.deathless) return 'No falls';
  if (feat === clearFeat(tier)) return `${tierDef(tier).name} clear`;
  return feat;
}

/** This view can also arrive from a host after the local run is gone. */
export function woodsSummary(sum: RunSummary, def: MapDef, onward: string): string {
  const tier = tierDef(sum.tier);
  const rows = sum.rows.map(row => {
    const feats = row.feats.map(feat => esc(featLabel(feat, sum.tier))).join(' · ');
    return `<div class="result-row">
      <div class="result-hero">${portrait(row.profile, row.color)}<b class="${row.name.length > 8 ? 'long-name' : ''}" style="color:${HERO_COLORS[row.color]}">${esc(row.name)}</b></div>
      <div><b class="result-renown">${ico(IC.Renown, 'sm')}+${row.total} Renown</b>
        <p>${row.gold} gold + ${row.bonus} bonus</p></div>
      <div><b class="result-prowess">${ico(IC.Prowess, 'sm')}${feats ? `+${row.feats.length} Prowess <span>${row.prowess} total</span>` : `${row.prowess} Prowess total`}</b>
        ${feats ? `<p title="${esc(row.feats.join(' · '))}">${feats}</p>` : ''}</div>
    </div>`;
  }).join('');
  const items = sum.unlockedItems.map(id => {
    const d = ITEMS[id];
    return `<span class="r${d.rarity}">${itemIco(id)}${esc(d.name)}</span>`;
  }).join('');
  const unlocks = items || sum.opened.length ? `<div class="result-unlocks">
    ${items ? `<div class="result-items"><b>Added to the pool</b>${items}</div>` : ''}
    ${sum.opened.length ? `<div>${sum.opened.map(line => `<p>${esc(line)}</p>`).join('')}</div>` : ''}
  </div>` : '';

  return `<div class="screen dim woods-summary ${sum.won ? 'won' : 'dusk'}"><div class="panel">
    <header>
      <i class="result-emblem"></i>
      <div><h3>${sum.won ? 'Victory' : 'Game over'}</h3><p>${esc(def.name)} · ${tier.name}</p></div>
      <div class="result-story">${sum.won
        ? `<b>${esc(BOSS_LINES[def.boss.type].beaten)}</b><p>${esc(onward.trim())}</p>`
        : '<b>The party heads home.</b><p>Rest by the fire and prepare for the next run.</p>'}</div>
    </header>
    <div class="result-stats">
      <span>${landmark(O.CampfireOn0)}Campfires reached <b>${sum.checkpoint} / ${def.checkpoints.length - 1}</b></span>
      <span>${ico(IC.Sword)}Monsters defeated <b>${sum.kills}</b></span>
      <span>${landmark(O.ChestClosed)}Secrets found <b>${sum.secrets}</b></span>
    </div>
    <div class="result-rewards">${rows}${unlocks}</div>
    <footer>${keys}${action('done', 'Back to camp')}</footer>
  </div></div>`;
}
