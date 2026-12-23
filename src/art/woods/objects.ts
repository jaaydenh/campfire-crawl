// Whispering Woods uses the same object frame numbers as every other route.
// Rows are in tile coordinates. Skip the empty rows above and below each drawing.
import { type Img, mirror, outline, over, recolour, runs } from '../draw';
import { O } from '../manifest';

function paint(name: string, y: number, rows: string[]): Img {
  return runs('Woods' + name, 16, 16, rows.map(row => [[0, row]]), y);
}

export function buildWoodsObjects(base: Img[]): Img[] {
  // Carry over the monster generators, woodcutter's nick and frames reserved for other routes.
  const o = base.slice();

  // Brass and glazed clay catch the sun. An empty chest and spent shards lose that shine.
  o[O.ChestClosed] = outline(paint('ChestClosed', 4, [
    '...!Y!!DDDDOa...',
    '..wYS::SS::;Ya..',
    '..O!:::::;:;Oa..',
    '..aOOOYY!OOOaa..',
    '..OaBBY00O;BaB..',
    '..Yad:OOOO:;Oa..',
    '..OO::;bb;::aB..',
    '..Oad;:;;;B;aB..',
    '..aaBBbbbbbbab..',
  ]));
  o[O.ChestOpen] = outline(paint('ChestOpen', 2, [
    '...Dddeeeddad...',
    '..aD;B:;B:;Bab..',
    '..d;bbbbbbbb;B..',
    '..d;BBBBBBB;;B..',
    '..aaadddeedaaa..',
    '..dB11111111bB..',
    '..a211@@1111bB..',
    '..aadaDDaaddab..',
    '..aBBeO00aB;ab..',
    '..ad:;;;;;B;ab..',
    '..aaBBbbbbbbab..',
  ]));
  o[O.Pot] = outline(paint('Pot', 3, [
    '.....!YDS:;.....',
    '....!Yb11bS;....',
    '.....S:::;B.....',
    '....!sS:::;;....',
    '...sèsS::::;B...',
    '...!sS:;;;:;B...',
    '...+w+****~~=...',
    '...S:~=**=~;B...',
    '....;SS::;;B....',
    '.....B;B;Bb.....',
  ]));
  o[O.PotBroken] = outline(paint('PotBroken', 8, [
    '....S.....;.....',
    '...s:..*..:B....',
    '...~:;.:;.S;B...',
    '...S;B;:;:;:B...',
    '.S:.::;BB;Bb....',
    '.....B;BBbb.;B..',
  ]));
  o[O.Sign] = outline(paint('Sign', 1, [
    '..è!!!YY!DDDSd..',
    '..!Dss!sDDsDD;..',
    '..DdbbbDDbbbbB..',
    '..s!DDDDDdDdS;..',
    '..DbbbbDebbddB..',
    '..Dd!DsDDdddeB..',
    '..eBB;eBBbBbb1..',
    '.......:r.......',
    '.......Rr.......',
    '.......dB.......',
    '.......DB.......',
    '.......dB.......',
    '......BdBb......',
  ]));

  // The lock and handle keep their key and switch colours even in the caves.
  const door = paint('Door', 0, [
    '0000000000000000',
    '05///E/E<<E<<E80',
    '0/<8>>>>88>>>870',
    '0E8bbbbbbbbbb870',
    '0E>DeBedeBede>70',
    '0<E8<87888<87<70',
    '0E>DdBedeBeee>70',
    '0<>deoRRRRred>70',
    '0E>deRR00Rred>70',
    '0E>eeRR00Rrde>70',
    '0<>eerrrrrree>70',
    '0<E8<87888<87<70',
    '0E>deBddeBede>70',
    '0<>eeBdeeBeeB>70',
    '0>7BBBbeBBbBb780',
    '0000000000000000',
  ]);
  o[O.DoorRed] = door;
  o[O.DoorBlue] = recolour(door, { R: 'u', r: 'n', o: 'U' });
  o[O.Gate] = paint('Gate', 0, [
    '0000000000000000',
    '05/E//E/EE<<<E80',
    '0>88777877877870',
    '0<70870870870870',
    '0/E0<80<80<80<80',
    '0/<0E80<80<80<80',
    '0!E<<D<<D<<D<<80',
    '0877787787787720',
    '0>70870870870870',
    '0/<0E80<80<80<80',
    '0/<0E80<80<80<80',
    '0DE<<D<<D<<D<<80',
    '0877787787787720',
    '0>70870870870870',
    '0<80<80>80>80>80',
    '0000000000000000',
  ]);
  const lever = paint('Lever', 2, [
    '..!oR...........',
    '..oRR...........',
    '..RRrD..........',
    '.....!d.........',
    '......De........',
    '.......De.......',
    '........d.......',
    '....//E<bE<<....',
    '.../5><11>>88...',
    '...<8777>7772...',
    '....>7722@22....',
  ]);
  o[O.LeverOff] = outline(lever);
  o[O.LeverOn] = outline(recolour(mirror(lever), { R: 'H', r: 'G', o: 'y' }));

  // A brass inlay pairs the stone with its plate. The inset goes cool when depressed.
  o[O.PlateUp] = outline(paint('PlateUp', 3, [
    '...5///E///<<...',
    '..5/EEEEEEEE<8..',
    '../EE<<E<<E<<8..',
    '../<<8aaaa8<<8..',
    '../E8a!DDDa8<8..',
    '../<8a!DDDa8<8..',
    '../E<8aaaa8<<8..',
    '../<<<E<<E<<<8..',
    '..E8999>>998>7..',
    '..>77728277222..',
  ]));
  o[O.PlateDown] = outline(paint('PlateDown', 5, [
    '..1777@7@77771..',
    '..7>>>88>>88><..',
    '..8>>8-==-8>8<..',
    '..8>-~****~-8<..',
    '..8>-~****~-8<..',
    '..8>>8-==-8>8<..',
    '..8>8>>8>>>8><..',
    '..><<<<E<<E<<E..',
  ]));
  o[O.Block] = outline(paint('Block', 1, [
    '.5///E///E///<8.',
    './5EEE<EEEEEE<8.',
    './EEE8a!DDa8E<8.',
    './<EE<8aaa8<<<8.',
    './<<8>>>>>>8>>7.',
    './<8008>>8008>7.',
    './>8008>>8008>7.',
    '.<8//<>8<>//<87.',
    './<>8><<>>8>>>7.',
    './<>>0000008>>7.',
    '.E>>08>>88>>087.',
    '.>7><>>88>88>87.',
    '.8>>8777@77>877.',
    '.72@22722772222.',
  ]));

  o[O.SpikesDown] = paint('SpikesDown', 3, [
    '...07......07...',
    '..0110....0110..',
    '...E>......E>...',
    '................',
    '................',
    '................',
    '................',
    '...07......07...',
    '..0110....0110..',
    '...E>......E>...',
  ]);
  o[O.SpikesUp] = outline(paint('SpikesUp', 1, [
    '...5.......5....',
    '...5.......5....',
    '../w<...../w<...',
    '../5<...../5<...',
    '../E>...../E>...',
    '..>87.....>87...',
    '................',
    '...5.......5....',
    '...5.......5....',
    '../w<...../w<...',
    '../5<...../5<...',
    '../E>...../E>...',
    '..>87.....>87...',
  ]));
  o[O.ArrowTrap] = outline(paint('ArrowTrap', 1, [
    '.5/E/EE<EE/E<<8.',
    './E<<8<E8<<<E<8.',
    './<7Ro7<E7oR7<8.',
    './<<7R!77!R7<<8.',
    './E>8>8<E8>8><8.',
    './<>8</<>/8<<<8.',
    '.E<>8/8888/E>>8.',
    '.E</87000078<88.',
    './E870000007E87.',
    '.E<870000007E87.',
    '.<<>87000078>87.',
    '.8>88>7007>8887.',
    '.>7778700787777.',
    '.7@2722002227@2.',
  ]));

  // Keep both flame poses anchored to the logs and the bowl.
  const flameA = paint('FlameA', 2, [
    '.......o........',
    '......oOo.......',
    '......O!O..o....',
    '.....oO!Oo......',
    '.....oOYY!O.....',
    '....RoOYYOoR....',
    '....Ro!wYYOR....',
    '.....:oOYO:.....',
    '......rRoR......',
  ]);
  const flameB = paint('FlameB', 2, [
    '........o.......',
    '....o..oOo......',
    '......oO!O......',
    '.....oO!Oo......',
    '....oOYYY!o.....',
    '....:OOwY!oR....',
    '....RoOYYOoR....',
    '.....RoOOo:.....',
    '......rRoR......',
  ]);
  const logs = paint('Campfire', 6, [
    '.....5<>/E>.....',
    '.../<D@@@1!E>...',
    '../<1de11ed1<2..',
    '..<81eDddde1>2..',
    '../<@eB11Be@82..',
    '...E>!111@D82...',
    '.....>2>282.....',
  ]);
  o[O.CampfireOff] = outline(logs);
  o[O.CampfireOn0] = outline(over(logs, flameA, 0, 1));
  o[O.CampfireOn1] = outline(over(logs, flameB, 0, 1));

  const bowl = paint('Brazier', 8, [
    '....5///EE<<....',
    '...Dbb1@bb1Ba...',
    '.../<<>>>>8<2...',
    '....!OaDaada....',
    '.......<7.......',
    '......./8.......',
    '...../<<>>2.....',
  ]);
  const coals = paint('BrazierLitCoals', 9, [
    '....o:O!OoR:....',
  ]);
  const lit = over(bowl, coals);
  o[O.BrazierOff] = outline(bowl);
  o[O.BrazierOn0] = outline(over(lit, flameA, 0, -2));
  o[O.BrazierOn1] = outline(over(lit, flameB, 0, -2));

  // Let the painted cave wall show through. The crooked bracket stays cold.
  o[O.Sconce] = outline(paint('Sconce', 1, [
    '.......oo.......',
    '......oOOo......',
    '......O!YO......',
    '......!wYO......',
    '......oOo:......',
    '......YOOa......',
    '.......DB.......',
    '.......dB.......',
    '...../<DB>2.....',
    '......2de1......',
    '.......eb.......',
  ]));
  o[O.SconceOdd] = outline(paint('SconceOdd', 5, [
    '........1b......',
    '.......Ddad.....',
    '........DB......',
    '.......eB.......',
    '...../<dB>2.....',
    '......2de1......',
    '......eb........',
  ]));

  const shrine = paint('Shrine', 1, [
    '.......Y!.......',
    '......Y..O......',
    '......O..a......',
    '.......!O.......',
    '....wYYOOO!a....',
    '.......YO.......',
    '.......Oa.......',
    '.......Oa.......',
    '.......Oa.......',
    '.....5//<<>.....',
    '..../5///<<<....',
    '....<>>aa>82....',
    '....E>>Oa>82....',
    '...E<<8788772...',
  ]);
  const glints = paint('ShrineGlow', 2, [
    '...*........+...',
    '..+w+...........',
    '...*........w...',
    '................',
    '................',
    '.............*..',
    '..5.........+w+.',
    '.............*..',
  ]);
  o[O.Shrine] = over(outline(shrine), glints);
  o[O.ShrineUsed] = outline(recolour(shrine, { w: '/', Y: 'E', '!': '<', O: '8', a: '7' }));
  o[O.Pedestal] = outline(paint('Pedestal', 8, [
    '....5///E/<E....',
    '.../5///E<<<2...',
    '...<>>D!!a>82...',
    '....>872aa72....',
    '...../<Oa>2.....',
    '.....E>>a>2.....',
    '..../<<<8>72....',
  ]));

  // Camp scenery has softer edges inside the outline than the loot beside it.
  o[O.Crate] = outline(paint('Crate', 3, [
    '../!DDDDdDDDd<..',
    '..DDdeBBeeBddB..',
    '..dBDdeBeBdDBB..',
    '..dBeDdeedDeBB..',
    '..dBeeDddDeBeB..',
    '..deBeeDDBeBeB..',
    '..deBbdDdDeBeB..',
    '..dBedDebdDeBB..',
    '..dBdDeBeBdDeB..',
    '..dddeBBeeBedB..',
    '..<dddeededdB>..',
  ]));
  o[O.Barrel] = outline(paint('Barrel', 2, [
    '.....DdDdDe.....',
    '...!DdeDeedBe...',
    '...dBBedBdeeb...',
    '...dDdeddeeeB...',
    '.../5/<E<<>>2...',
    '...DdeBdeBdeb...',
    '...dDeBDeBeeb...',
    '...DdeBdeBdeB...',
    '...ddBBedBeBB...',
    '.../<<E<>>722...',
    '...deBeeeBeBb...',
    '....B;BbbBbb....',
  ]));
  o[O.Tent] = outline(paint('Tent', 1, [
    '.......eRr......',
    '.......BR.......',
    '......Y!Dd......',
    '.....!DDdde.....',
    '....!DDdddee....',
    '...!DDd1@edee...',
    '...DdD1@@1edd...',
    '..!DDd1@@1edee..',
    '..DdD1@@@@1dee..',
    '.DDde11@@11eded.',
    '.DdD11@11111ede.',
    '.ddd11111111eeB.',
    '.eBe11111111BeB.',
  ]));
  o[O.Bedroll] = outline(paint('Bedroll', 5, [
    '..5//<S:RrR:R;..',
    '../5/E:RRrR:R;..',
    '..//E<RRr;RRr;..',
    '../E<<:RRrR:Rr..',
    '..E<>7Rr;rRRr;..',
  ]));
  o[O.CookPot] = outline(paint('CookPot', 1, [
    '.......de.......',
    '......d.DB......',
    '......e.e.B.....',
    '.....D.21.e.....',
    '.....d1D!1.B....',
    '....d7/<E>2B....',
    '....d2>8>71.e...',
    '...e.127771.B...',
    '...e..1211...B..',
    '..e..3o<8R2..B..',
    '..B.<R8>o872.B..',
    '.....>87282.....',
  ]));
  o[O.Washing] = outline(paint('Washing', 1, [
    '.D............e.',
    '.DddeedeeBBebbD.',
    '.d./5<.5./.:R.e.',
    '.d.55/./.4.RRrB.',
    '.e./E/.<.<.;r.B.',
    '.d./.E......r.b.',
    '.d............B.',
    '.e............B.',
    '.d............B.',
    '.e............B.',
    '.B............b.',
    '.e............b.',
    '.B............b.',
  ]));
  o[O.Mushroom] = outline(paint('Mushroom', 8, [
    '....%kP.........',
    '...%5P&P........',
    '...P&PpP..%#....',
    '....5<...%/&p...',
    '....E>..../<....',
  ]));
  o[O.Bones] = outline(paint('Bones', 5, [
    '......!5/E......',
    '.....555/44.....',
    '...../05/04.....',
    '...../5//4<.....',
    '......4<E>......',
    '................',
    '..!.........E...',
    '..5/E///E4/4<...',
    '..<.........>...',
  ]));
  o[O.Stump] = outline(paint('Stump', 5, [
    '.....D!DDDD.....',
    '...!DDddedDDD...',
    '...DdeD!DDedD...',
    '...DdDdedDeDe...',
    '...DddDeDDeDB...',
    '...eddeeeddeB...',
    '...deBDeBeBBb...',
    '...edbBebbebB...',
    '..BeebbBdeBbbB..',
  ]));
  return o;
}
