// Which scenery goes with which terrain: the frames laid over and round a tile to give the flat map some depth.
// Pure, so the game and the art previews dress a map the same way. Nothing here changes how the game plays.
import { C, D, FRINGE_BITS, SH, T, fringeFrame, fringeShape, treetopOf, type FringeKind } from '../art/manifest';

export interface Dress {
  /** Sheet 'detail' frames drawn over the terrain, `over` on top of `under`. -1 for none. */
  under: number;
  over: number;
  /** Sheet 'shade' frame: the shadow a wall throws here. -1 for none. */
  shade: number;
  /** Sheet 'canopy' frame: what stands over this tile from the tile in front of it. -1 for none. */
  canopy: number;
}

const set = (...t: T[]): Set<number> => new Set<number>(t);

/** Trees: their tops are drawn over the tile behind them. */
export const TREES = set(T.Tree, T.Tree2, T.MireTree, T.MireTree2, T.YewTree, T.BareTree, T.CragPine);
const ROCK_WALLS = set(T.CaveWall, T.CaveWallFace, T.Cracked);
const TEMPLE_WALLS = set(T.TempleWall, T.TempleWallFace, T.TempleCracked);
const CRYPT_WALLS = set(T.CryptWall, T.CryptWallFace, T.CryptCracked);
const CRAG_WALLS = set(T.CragWall, T.CragWallFace, T.CragCracked);
const FORT_WALLS = set(T.FortWall, T.FortWallFace, T.FortCracked);
const GLASS_WALLS = set(T.GlassWall, T.GlassWallFace, T.GlassCracked);
const MIRROR_WALLS = set(T.MirrorWall, T.MirrorWallFace, T.MirrorCracked);
const WALL_TOPS = set(T.CaveWall, T.TempleWall, T.CryptWall, T.CragWall, T.FortWall, T.GlassWall, T.MirrorWall);
const isWall = (t: number): boolean =>
  ROCK_WALLS.has(t) || TEMPLE_WALLS.has(t) || CRYPT_WALLS.has(t) || CRAG_WALLS.has(t) || FORT_WALLS.has(t) || GLASS_WALLS.has(t) || MIRROR_WALLS.has(t);
/** Nothing to see past: a wall's edge against one of these is not an edge. */
const isClosed = (t: number): boolean => t === T.Void || isWall(t) || TREES.has(t);
const PITS = set(T.Pit, T.PitEdge);

const GRASS = set(T.Grass, T.Grass2, T.Grass3, T.Tree, T.Tree2, T.Bush, T.Rock);
const MUD = set(T.Mud, T.Mud2, T.Mud3, T.MireTree, T.MireTree2, T.Reeds);
const SOD = set(T.Sod, T.Sod2, T.Sod3, T.YewTree, T.BareTree, T.Fence);
const SCREE = set(T.Scree, T.Scree2, T.Scree3, T.CragPine, T.Tor, T.CragRubble);
const SNOW = set(T.Snow);
const GRIT = set(T.Grit, T.Grit2, T.Grit3, T.Spire, T.GlassRubble);
const GLAZE = set(T.Glaze);
const PATH = set(T.Dirt, T.Dirt2);
const SHALLOWS = set(T.Bog, T.Bog2);
const STONE = set(T.TempleFloor, T.TempleFloor2, T.TempleFloor3, T.TempleRubble, T.Crumble, T.CaveFloor, T.CaveFloor2, T.CaveFloor3, T.Rubble);
const CAVE_FLOOR = set(T.CaveFloor, T.CaveFloor2, T.CaveFloor3, T.Rubble);
const CRYPT_FLOOR = set(T.CryptFloor, T.CryptFloor2, T.CryptFloor3, T.CryptRubble);
const BANK = new Set<number>([...MUD, ...GRASS, ...PATH, ...SOD]); // dry ground that ends in a muddy bank at the water
const SAND = set(T.Sand, T.Sand2, T.Sand3);
const SHALLOW_SEA = set(T.Shoal);
const SOUND = set(T.Sea, T.Reef, T.Shoal); // what the open sea darkens away from
/** What stands in the sea on footings: drowned houses, jetties, and the stone of the bell tower. */
const QUAY = new Set<number>([T.Roof, T.Roof2, T.Planks, ...TEMPLE_WALLS, ...STONE]);

/** True for the stretches of wall that something hangs down: about one in five. */
const hung = (x: number, y: number): boolean => (((x * 83492791) ^ (y * 49979687)) >>> 0) % 9 < 2;

/** Which of the two leafy trees stands on a tile. */
const second = (x: number, y: number): boolean => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 5 < 2;

/** True where a tile's canopy frame is a treetop, still or leaning in the wind: those turn see-through for whoever stands behind them. */
export const isTreetop = (frame: number): boolean => treetopOf(frame) >= 0;

/** Which treetop (a frame of sheet 'canopy', and of sheet 'mirror') the tree on a tile has. `t` is one of TREES. */
export const treeTopAt = (t: number, x: number, y: number): number =>
  t === T.Tree2 || t === T.CragPine ? C.Pine : t === T.MireTree ? C.Mire : t === T.MireTree2 ? C.Dead : t === T.YewTree ? C.Yew : t === T.BareTree ? C.Bare : second(x, y) ? C.Leaf2 : C.Leaf;

type TileAt = (x: number, y: number) => number;

/** The scenery for one tile, from what the terrain is there and round it. `tile` gives T.Void outside the map. */
export function dressTile(tile: TileAt, x: number, y: number, ocean: boolean): Dress {
  const t = tile(x, y);
  const below = tile(x, y + 1);
  const out: Dress = { under: -1, over: -1, shade: -1, canopy: -1 };
  if (t === T.Void) return out;

  const fringe = (kind: FringeKind, land: Set<number>): number => {
    const g = (dx: number, dy: number, bit: number): number => (land.has(tile(x + dx, y + dy)) ? bit : 0);
    const B = FRINGE_BITS;
    const shape = fringeShape(g(0, -1, B.n) | g(1, 0, B.e) | g(0, 1, B.s) | g(-1, 0, B.w) | g(1, -1, B.ne) | g(1, 1, B.se) | g(-1, 1, B.sw) | g(-1, -1, B.nw));
    return shape ? fringeFrame(kind, shape) : -1;
  };

  // A fixed scatter, independent of the run seed and of the wind through the foliage.
  const scatter = ((Math.imul(x, 73856093) ^ Math.imul(y, 83492791)) >>> 0) % 31;
  if (TREES.has(t)) {
    const deep = TREES.has(below);
    if (t === T.Tree2) out.under = deep ? D.PineDeep : -1;
    else if (t === T.MireTree) out.under = deep ? D.MireDeep : -1;
    else if (t === T.MireTree2) out.under = deep ? D.DeadDeep : -1;
    else if (t === T.YewTree) out.under = deep ? D.YewDeep : -1;
    else if (t === T.BareTree) out.under = deep ? D.BareDeep : -1;
    else if (t === T.CragPine) out.under = deep ? D.CragPineDeep : -1;
    else if (second(x, y)) out.under = deep ? D.Leaf2Deep : D.Leaf2;
    else out.under = deep ? D.LeafDeep : -1;
    if (!deep) {
      if (t === T.Tree && x === 11 && y === 45) out.over = D.HollowDoor;
      else if (t === T.MireTree && x === 13 && y === 11) out.over = D.FishingNet;
      else if (t === T.BareTree && x === 11 && y === 100) out.over = D.Wreath;
      else if (t === T.CragPine && x === 19 && y === 104) out.over = D.Flags;
      else if (scatter < 5 && (t === T.Tree2 || t === T.MireTree || t === T.YewTree)) out.over = D.Brackets;
    }
  } else if (t === T.Grass || t === T.Mud || t === T.Sod) {
    if (scatter < 3) out.over = t === T.Grass ? D.Toadstools : t === T.Mud ? D.Rushes : D.FallenLeaves;
  } else if (t === T.CaveFloor || t === T.TempleFloor || t === T.CryptFloor || t === T.FortFloor || t === T.MirrorFloor) {
    if (scatter < 4) out.over = t === T.CaveFloor ? D.CaveSeam : t === T.TempleFloor ? D.TempleSeam : t === T.FortFloor ? D.FortSeam : t === T.MirrorFloor ? D.MirrorSeam : D.CryptSeam;
  } else if (GRIT.has(t) && t !== T.Spire) {
    out.under = fringe('glazeGrit', GLAZE);
    if (out.under < 0 && t === T.Grit && scatter < 3) out.over = D.GritShards;
  } else if (t === T.Road) {
    out.over = fringe('gritRoad', GRIT);
  } else if (SCREE.has(t) && !isClosed(t) && t !== T.Tor) {
    out.under = fringe('snowScree', SNOW);
    if (out.under < 0 && t === T.Scree && scatter < 3) out.over = D.ScreeTuft;
  } else if (PATH.has(t)) {
    out.under = fringe('grassDirt', GRASS);
    out.over = fringe('mudDirt', MUD);
    if (out.over < 0) out.over = fringe('sodDirt', SOD);
    if (out.over < 0) out.over = fringe('screeDirt', SCREE);
  } else if (t === T.Water) {
    out.under = fringe('grassWater', BANK);
  } else if (SHALLOWS.has(t)) {
    out.under = fringe('stoneBog', STONE);
    out.over = fringe('mudBog', BANK);
  } else if (t === T.Murk) {
    out.under = fringe('bogMurk', SHALLOWS);
    out.over = fringe('mudMurk', BANK);
  } else if (t === T.Flood) {
    out.under = fringe('stoneFlood', STONE);
  } else if (ocean && (t === T.Sea || t === T.Swell || t === T.Shoal)) {
    // The continuous surf replaces the tiled beach fringes. Keep the footings under man-made structures.
    out.under = fringe('roofSea', QUAY);
  } else if (t === T.Shoal) {
    out.under = fringe('sandShoal', SAND);
    out.over = fringe('roofSea', QUAY);
  } else if (t === T.Sea) {
    out.under = fringe('roofSea', QUAY);
    if (out.under < 0) out.under = fringe('shoalSea', SHALLOW_SEA);
    out.over = fringe('sandSea', SAND);
  } else if (t === T.Swell) {
    out.under = fringe('seaSwell', SOUND);
    out.over = fringe('sandSwell', SAND);
    if (out.over < 0) out.over = fringe('roofSea', QUAY);
  } else if (t === T.Drained) {
    out.under = fringe('stoneDrained', STONE);
  } else if (t === T.Puddle) {
    out.under = fringe('sodPuddle', SOD);
  } else if (t === T.Pool) {
    out.under = fringe('rockPool', CAVE_FLOOR);
    out.over = fringe('slabPool', CRYPT_FLOOR);
  } else if (isWall(t)) {
    // where a wall stands next to open ground, its side shows
    const w = !isClosed(tile(x - 1, y));
    const e = !isClosed(tile(x + 1, y));
    if (w || e) {
      // each kind of wall has six frames: three for its top, then three for its face
      const first = TEMPLE_WALLS.has(t) ? D.TempleEdgeW : CRYPT_WALLS.has(t) ? D.CryptEdgeW : CRAG_WALLS.has(t) ? D.CragEdgeW : FORT_WALLS.has(t) ? D.FortEdgeW : GLASS_WALLS.has(t) ? D.GlassEdgeW : MIRROR_WALLS.has(t) ? D.MirrorEdgeW : D.CaveEdgeW;
      out.under = first + (WALL_TOPS.has(t) ? 0 : 3) + (w && e ? 2 : e ? 1 : 0);
    }
    // roots through the rock of a cave, a cobweb on the wall of a crypt. A cracked face is left plain, to be seen.
    if (!w && !e && scatter < 4) {
      out.over = t === T.CaveWallFace ? D.Crystal : t === T.TempleWallFace ? D.Mask : t === T.CryptWallFace ? D.Ossuary : t === T.FortWallFace ? D.Slit : t === T.GlassWallFace ? D.Facets : t === T.MirrorWallFace ? D.Inlay : -1;
    } else if (hung(x, y)) out.over = t === T.CaveWallFace ? D.Roots : t === T.CryptWallFace ? D.Web : t === T.CragWallFace ? D.Icicles : -1;
  }

  // the shadow of the walls to the north and west
  if (!isClosed(t) && !PITS.has(t)) {
    const n = isWall(tile(x, y - 1));
    const w = isWall(tile(x - 1, y));
    const nw = isClosed(tile(x - 1, y - 1)) && !TREES.has(tile(x - 1, y - 1));
    if (n && w) out.shade = SH.NW;
    else if (n) out.shade = nw ? SH.N : SH.NCut;
    else if (w) out.shade = nw ? SH.W : SH.WCut;
    else if (isWall(tile(x - 1, y - 1))) out.shade = SH.Corner;
  }

  // whatever stands in front rises over this tile: a treetop, or the near edge of a wall's top
  if (TREES.has(below)) {
    out.canopy = treeTopAt(below, x, y + 1);
  } else if (isWall(below) && !isWall(t)) {
    const ends = (dx: number): boolean => !isWall(tile(x + dx, y + 1)) && !isWall(tile(x + dx, y)) && tile(x + dx, y) !== T.Void;
    const w = ends(-1);
    const e = ends(1);
    out.canopy = (TEMPLE_WALLS.has(below) ? C.TempleLip : CRYPT_WALLS.has(below) ? C.CryptLip : CRAG_WALLS.has(below) ? C.CragLip : FORT_WALLS.has(below) ? C.FortLip : GLASS_WALLS.has(below) ? C.GlassLip : MIRROR_WALLS.has(below) ? C.MirrorLip : C.CaveLip) + (w && e ? 3 : e ? 2 : w ? 1 : 0);
  }
  return out;
}
