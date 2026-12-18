import { VIEW_H, VIEW_W } from '../types';
import type { Grade } from '../world/mapdef';

// The camera alone changes. Both players still aim, see and explore in world pixels.
export const WIDE_ZOOM = 8 / 9;
export const viewZoom = (wide: boolean, grade: Grade, inside: boolean): number =>
  wide && grade === 'day' && !inside ? WIDE_ZOOM : 1;

type Camera = { scrollX: number; scrollY: number; zoom: number };

export function screenPoint(cam: Camera, x: number, y: number) {
  return {
    x: VIEW_W / 2 + (x - cam.scrollX - VIEW_W / 2) * cam.zoom,
    y: VIEW_H / 2 + (y - cam.scrollY - VIEW_H / 2) * cam.zoom,
  };
}

export function worldPoint(cam: Camera, x: number, y: number) {
  return {
    x: cam.scrollX + VIEW_W / 2 + (x - VIEW_W / 2) / cam.zoom,
    y: cam.scrollY + VIEW_H / 2 + (y - VIEW_H / 2) / cam.zoom,
  };
}
