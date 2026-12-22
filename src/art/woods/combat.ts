// Whispering Woods. A bright edge against the canopy, cool shade against the grass.
// All positions are in the original 16px frames, including the grips and projectile tips.
import { type Img, clone, outline, recolour, runs, stampRuns } from '../draw';
import { F, IC } from '../manifest';

function paint(name: string, y: number, rows: string[]): Img {
  return runs('Woods' + name, 16, 16, rows.map(row => [[0, row]]), y);
}

const blueKey = { '|': 'c', '?': 'U', R: 'u', r: 'n' };

// The fine tail catches sky light. A white cutting edge takes the weapon's enchantment tint.
export function woodsSweep(u: number, depth: number): string {
  if (u < 0.16) return 'c';
  if (depth > 0.84) return '=';
  if (depth > 0.62) return '*';
  if (u > 0.92) return 'Y';
  return depth < 0.44 ? 'w' : '+';
}

// Draw the loose string first. The inventory picture adds a nocked arrow to the same bow.
function buildBows(i: Img[], f: Img[]): void {
  const bow = paint('BowHeld', 1, [
    '...O!!..........',
    '...c.!DS........',
    '...5...DS.......',
    '...5....D:......',
    '.../.....S;.....',
    '...5.....OB.....',
    '...5.....D:.....',
    '.../.....a;.....',
    '.../.....S;.....',
    '.../....D:......',
    '.../...DS.......',
    '.../.!DS........',
    '...aDO..........',
  ]);
  const warBow = paint('WarBowHeld', 1, [
    '....?Y!.........',
    '...c..!O:.......',
    '...5....DS......',
    '...5.....!?.....',
    '.../......D:....',
    '...5......OB....',
    '...5......D:....',
    '.../......a;....',
    '.../......S;....',
    '.../.....DR.....',
    '.../....D:......',
    '.../..DS:.......',
    '....RDO.........',
  ]);
  f[F.BowHeld] = outline(bow);
  f[F.WarBowHeld] = outline(warBow);
  stampRuns('Nocked', bow, [[[1, '*']], [[1, '*+w!!DDDDDDwc']], [[1, '*']]], 6);
  stampRuns('WarNocked', warBow, [[[1, '*']], [[1, '*+w!!!DDDDDDwc']], [[1, '*']]], 6);
  i[IC.Bow] = outline(bow);
  i[IC.WarBow] = outline(warBow);
}

function weapons(i: Img[], f: Img[]): void {
  i[IC.Fists] = outline(paint('Fists', 3, [
    '....ÀèÀÀèÀÀs....',
    '...ÀsSsÀSsÀSs...',
    '...ss:ss:ss:S...',
    '...sSSsSSsSSSs..',
    '...:::::::;sÀs..',
    '...ssssssssS:...',
    '...ssssssSS:....',
    '....SSSS:::.....',
    '.....O!!OOa.....',
    '.....;:;:;B.....',
  ]));
  i[IC.Club] = outline(paint('Club', 2, [
    '..........!Ds...',
    '.........!DS:B..',
    '........Ds!w:B..',
    '.......!S:SS;B..',
    '.......DSwS:B...',
    '......:SS:;B....',
    '.....::;BB......',
    '....!Oa.........',
    '...S:B..........',
    '..;:B...........',
    '.OaB............',
    '.;B.............',
  ]));
  i[IC.Sword] = outline(paint('Sword', 2, [
    '...........ww...',
    '..........wc<...',
    '....Y....w/<....',
    '....Oa..wcU.....',
    '.....!a5/<......',
    '......O*O.......',
    '......:aaa......',
    '.....D;.!!......',
    '....:B..........',
    '...YO...........',
    '...Oa...........',
  ]));
  i[IC.Longsword] = outline(paint('Longsword', 1, [
    '............www.',
    '...........w+c/.',
    '..........wcU<..',
    '.........w/<-...',
    '........wcU<....',
    '.Y.....w+c/.....',
    '.!a...wcU<......',
    '..Oa.w/<-.......',
    '...!a5U-........',
    '....O*O.........',
    '....:aaa........',
    '...S;.O!a.......',
    '..:B............',
    '.YO.............',
  ]));
  i[IC.Spear] = outline(paint('Spear', 1, [
    '.............w..',
    '...........wwc..',
    '..........wcU<..',
    '........../<-...',
    '........?O>.....',
    '........:;R.....',
    '.......DS.......',
    '......!:........',
    '.....S;.........',
    '....D:..........',
    '...S;...........',
    '..!O............',
    '.:;.............',
    '.a..............',
  ]));
  i[IC.Cleaver] = outline(paint('Cleaver', 1, [
    '.........Oa.....',
    '.....c//<D:.....',
    '....ww/<-Oa/<...',
    '...wc/<->a;>....',
    '...wc<<->S;.....',
    '...w/<->-D;.....',
    '...wc/<->S;.....',
    '....c/<->Oa.....',
    '...../<->a;.....',
    '.........S;.....',
    '.........D:.....',
    '.........S;.....',
    '.........Oa.....',
    '.........;B.....',
  ]));
  i[IC.Kingsplitter] = outline(paint('Kingsplitter', 1, [
    '.......Oa.......',
    '..c//..!:..//c..',
    '.wc/<-.Oa.-</cw.',
    '.w5/<->YO>-</5w.',
    '.wc/<->Oaa-</cw.',
    '.c/<->.D;.-</5c.',
    '../<>..S;..></..',
    '.......Oa.......',
    '.......a;.......',
    '.......D:.......',
    '.......S;.......',
    '.......D:.......',
    '.......!O.......',
    '.......;B.......',
  ]));
  i[IC.Ember] = outline(paint('Ember', 1, [
    '............?...',
    '..........?YO.O.',
    '.....O...oYw?...',
    '........oYwR....',
    '...!...?YwR..?..',
    '...Oa.oYYR......',
    '....OaYwR.......',
    '.....OYO..o.....',
    '.....:aaa.......',
    '....S;.Oa.......',
    '...:B...........',
    '..?O............',
    '..RO............',
  ]));
  i[IC.Dawn] = outline(paint('Dawn', 0, [
    '.............Yw.',
    '............Yww.',
    '...........wwO..',
    '..........YwO...',
    '.........!wO....',
    '...w....YwO.....',
    '....Y..YwO......',
    '.....!YwO.......',
    '.w..YO!Y........',
    '....wOaO..Y.....',
    '...:O.!Oa.......',
    '..;B...!O.......',
    '.YO......Y......',
    '.Oa.............',
  ]));
  i[IC.Shield] = outline(paint('Shield', 2, [
    '..!Yw55/////DO..',
    '..Yc~~=n-==u-<..',
    '..!*~=--==uu-<..',
    '../~~==!!uuu->..',
    '../~==YwOOuu->..',
    '../~==!OOauu->..',
    '../==--aa-uu->..',
    '.../==--=un->...',
    '.../==--unn->...',
    '..../=--=n->....',
    '.....!--unO.....',
    '....../<>-......',
    '.......Oa.......',
  ]));
  f[F.Fist] = outline(paint('Fist', 6, [
    '......SÀès......',
    '.....:sÀÀsè.....',
    '.....:sÀSsÀ.....',
    '......;SSS......',
  ]));
  f[F.Shield] = outline(paint('Shield', 2, [
    '.........Y!.....',
    '..........*w....',
    '..........=*5...',
    '...........-*c..',
    '...........=~/..',
    '...........=*Y..',
    '...........=*O..',
    '...........=~/..',
    '...........=U/..',
    '..........-U/...',
    '..........U<....',
    '.........!O.....',
  ]));

  // Carried equipment from any route shares the steel, leather and brass of the Woods.
  i[IC.Spade] = outline(paint('Spade', 1, [
    '............ww..',
    '..........c55cU.',
    '........./<<c5/.',
    '........./<<5/>.',
    '.........O<>>>^.',
    '........a;>>@^..',
    '.......D:..^....',
    '......S;........',
    '.....D:.........',
    '....S;..........',
    '.O.Oa...........',
    '..aa............',
    '..O.D...........',
  ]));
  i[IC.Sickle] = outline(paint('Sickle', 1, [
    '.....+wwc5......',
    '...+w5UU<<5w....',
    '..+w/....>/5w...',
    '..+........>/5..',
    '............>/<.',
    '............*<5.',
    '............*U5.',
    '...........+c5>.',
    '..........+U/>..',
    '.........*c/>...',
    '........O<>.....',
    '.......a;.......',
    '......D:........',
    '.....S;.........',
  ]));
  i[IC.Scythe] = outline(paint('Scythe', 1, [
    '...*++wwcc......',
    '.*+ww5////ccw...',
    '+5//UU*=./<5w5>.',
    '/<U=......./c<#.',
    'U=..........!a@.',
    '=..........a;@..',
    '..........<^@...',
    '.........<^@....',
    '........<^@.....',
    '.......Y:@......',
    '......O;@.......',
    '.....<^@........',
    '....<^@.........',
    '...Oa@..........',
  ]));
  i[IC.Blowpipe] = outline(paint('Blowpipe', 1, [
    '.............yY.',
    '............<H..',
    '...........!O...',
    '..........!S;...',
    '.........DS;....',
    '........!:B.....',
    '.......DS;......',
    '......?:B.......',
    '.....O?;........',
    '....D:B.........',
    '...!S;..........',
    '..D:B...........',
    '..Oa............',
  ]));
  i[IC.Knives] = recolour(i[IC.Knives], { '5': 'w', '4': '<', '3': 'O', B: ':', b: 'a' });
  i[IC.Javelins] = recolour(i[IC.Javelins], { '5': 'è', '4': '/', R: '?', r: 'R' });
  i[IC.Firebolt] = outline(paint('Firebolt', 1, [
    '.......?........',
    '......R?........',
    '......?o?.......',
    '.....?ooR..?....',
    '.....?oOYR.o....',
    '....RoOYYo??....',
    '...?ooYwYOoR....',
    '...?oYwwYYoR....',
    '..R?oYwwwYYoR...',
    '..?oYwwwwYYoR...',
    '..?oYwwwwYYoR...',
    '..R?oYwwwYOoR...',
    '...R?oOYYOoR....',
    '....RR?oo?R.....',
  ]));
  i[IC.Bombs] = outline(paint('Bombs', 1, [
    '...........O....',
    '..........YwY...',
    '.........O.!....',
    '........S.......',
    '...../DOa.......',
    '....^<<>@@......',
    '...#/w<^>@@.....',
    '..<cw5<^>@@@....',
    '..</w/<^>@@@....',
    '..##<<^>@@@@....',
    '..<##^>@@@@^....',
    '..^^^>@@@@^^....',
    '...>@@@@@@^.....',
    '....@@@@>>......',
  ]));
  i[IC.Frost] = recolour(i[IC.Frost], { c: '*' });
}

function pickups(i: Img[], f: Img[]): void {
  f[F.Heart] = outline(paint('Heart', 4, [
    '....|??.|?R.....',
    '...?ww|??|?R....',
    '...?q|????RR....',
    '....?????RR.....',
    '.....???RR......',
    '......?RR.......',
    '.......r........',
  ]));
  f[F.Coin0] = outline(paint('Coin0', 4, [
    '......YYOO......',
    '.....YwYOOa.....',
    '....wYOaaOOa....',
    '....Y!aYYaOa....',
    '....!OaYOaOa....',
    '....OOOaaOaa....',
    '.....aO!Oaa.....',
    '......aaa:......',
  ]));
  f[F.Coin1] = outline(paint('Coin1', 4, [
    '.......YO.......',
    '......YwOa......',
    '......wYOa......',
    '......YYOa......',
    '......!OOa......',
    '......OOOa......',
    '......OOaa......',
    '.......a:.......',
  ]));
  f[F.ArrowPile] = outline(paint('ArrowPile', 1, [
    '.....w..w..w....',
    '..../wc/wc/wc...',
    '.....!..!..!....',
    '.....D..D..D....',
    '.....D..D..D....',
    '.....D..D..D....',
    '....?|??|??|?...',
    '....RRRRrRRRr...',
    '.....S..S..S....',
    '.....D..D..D....',
    '....+!++!++!+...',
    '....*D~*D~*D~...',
    '.....a..a..a....',
  ]));
  f[F.KeyRed] = outline(paint('KeyRed', 5, [
    '...w|?..........',
    '..|...?.........',
    '..?.0.?R??w|??..',
    '..?...R...R.R...',
    '...?RR....?.?...',
  ]));
  f[F.KeyBlue] = recolour(f[F.KeyRed], blueKey);
  i[IC.HeartUI] = outline(paint('HeartUI', 3, [
    '...|??....|??...',
    '..?q|??..??||R..',
    '..?ww|???|???R..',
    '..?q|???????RR..',
    '..?|???????RRr..',
    '...???????RRr...',
    '....?????RRr....',
    '.....???RRr.....',
    '......?RRr......',
    '.......Rr.......',
  ]));
  i[IC.GoldUI] = outline(paint('GoldUI', 3, [
    '.....YY!OOO.....',
    '....YwY!OOOa....',
    '...YwOOaaOOOa...',
    '...wY!aOOaOOa...',
    '...YY!aOYaOOa...',
    '...!O!aOOaOOa...',
    '...OOOOaaOOaa...',
    '...aOO!OOOaa:...',
    '....aOOOaaa:....',
    '.....aaa:::.....',
  ]));
  i[IC.KeyRedUI] = outline(paint('KeyRedUI', 1, [
    '.....|???RR.....',
    '....?w|???Rr....',
    '....|?....?R....',
    '....??....Rr....',
    '....R????RRr....',
    '.....RRRRRr.....',
    '.......?R.......',
    '.......|R.......',
    '.......?R.......',
    '.......?R??.....',
    '.......?R.......',
    '.......?R?R.....',
    '.......Rr.......',
  ]));
  i[IC.Heal] = outline(paint('Heal', 1, [
    '......!DDa......',
    '......SS:;......',
    '......w++/......',
    '......5cc/......',
    '.....w5ccc/.....',
    '....5|??|??/....',
    '...wwY|???|?c...',
    '...5?q|????Rc...',
    '...c??????RR/...',
    '...c?????RRr/...',
    '..../??RRRr<....',
    '.....c5///<.....',
  ]));
  i[IC.KeyBlueUI] = recolour(i[IC.KeyRedUI], blueKey);
  i[IC.LifeUI] = outline(paint('LifeUI', 1, [
    '......YYOO......',
    '.....Y!..Oa.....',
    '.....wO..Oa.....',
    '.....!O..Oa.....',
    '......YOOa......',
    '..wY!!YYOOOOOa..',
    '..!OOOOOOOaaaa..',
    '......O!Oa......',
    '......O!Oa......',
    '......O!Oa......',
    '......!!Oa......',
    '......OOOa......',
    '......aaa:......',
  ]));

  // Keep the identifying colours of charms and gear carried in from later maps.
  const fittings = {
    '5': 'w', '4': '/', '3': '<', '2': '>', '1': '@',
    'ô': '+', 'ó': '/', 'ò': '<', // mirror silver
    D: '!', d: 'S', B: ';', b: 'B', a: ':', Y: 'è', R: '?', o: '|', c: '+',
  };
  for (const id of [IC.DashBoots, IC.Armour, IC.Lantern, IC.Magnet, IC.Scroll, IC.VigorRing,
    IC.CharmHp, IC.CharmDmg, IC.Prowess, IC.Berserk, IC.Antivenom, IC.Waders,
    IC.StoneSkin, IC.Tide, IC.LeechRing, IC.WispLantern, IC.Crown, IC.Candle, IC.Ward,
    IC.Locket, IC.Bell, IC.PaleLantern, IC.Crampons, IC.Ground, IC.Cloak, IC.Halberd,
    IC.Maul, IC.StormRod, IC.Mantle, IC.StormEye, IC.Stormbreaker, IC.SmokedLens,
    IC.SkipStone, IC.Apron, IC.ShardFan, IC.Glasscutter, IC.SunLens, IC.MirrorMail,
    IC.SecondSelf, IC.SunDisc]) {
    i[id] = recolour(i[id], fittings);
  }
}

function missiles(f: Img[]): void {
  // A cool quill and shaft for the hero. Enemy and trap arrows carry a hot stripe end to end.
  f[F.Arrow] = outline(paint('Arrow', 6, [
    '.*+.........c...',
    '..*+555cc+++*ww.',
    '.~*.........U...',
  ]));
  f[F.EnemyArrow] = outline(paint('EnemyArrow', 6, [
    '.?O.........!...',
    '..R?oRY!YYOR?Yw.',
    '.R?.........?...',
  ]));
  f[F.Knife] = outline(paint('Knife', 6, [
    '......Yw5ccU....',
    '..:S:;Owccc+ww..',
    '..;B;BacU<<-....',
  ]));
  f[F.Axe] = outline(paint('Axe', 2, [
    '.........5wwc...',
    '......../c5wc<..',
    '........-</c<...',
    '.........</5>...',
    '..........a<....',
    '.O!:S:D:SOYOD...',
    '.aa;B;B;BaOaB...',
    '..........a<....',
    '.........</5>...',
    '........-</c<...',
    '......../c5wc<..',
    '.........5wwc...',
  ]));
  f[F.Javelin] = outline(paint('Javelin', 6, [
    '.Yw.............',
    '.èè5èèèèOaèèèww.',
    '.!//////a;/<c...',
    '.c/.............',
  ]));
  f[F.Dart] = outline(paint('Dart', 7, [
    '..*.!5ccccccyw..',
    '..~./=<<=<<=H...',
  ]));
  f[F.Web] = outline(paint('Web', 3, [
    '...T........T...',
    '....T.5w5T.T....',
    '.....wT#5wT.....',
    '....T%ww5#5T....',
    '....w55#5ww%....',
    '....%ww5#55w....',
    '....T5#5ww%T....',
    '.....Tw5#Tw.....',
    '....T.T5w5.T....',
    '...T........T...',
  ]));
  f[F.Rock] = outline(paint('Rock', 5, [
    '....../5<.......',
    '.....5//<^......',
    '...../<<^>@.....',
    '.....<^^>@1.....',
    '......^>@@......',
  ]));
  f[F.Firebolt0] = paint('Firebolt0', 4, [
    '.........rrRR...',
    '...?..Ro?YYO?r..',
    '.?Ro??ooYwwYOoR.',
    'R?R?oOOYwwwwYOr.',
    '.Ro?ooOYYwwYYOr.',
    '..R?o?ooOOOOO?R.',
    '....?.RRR?oo?R..',
    '.........rrRR...',
  ]);
  f[F.Firebolt1] = paint('Firebolt1', 4, [
    '.........rrRR...',
    '.?...Ro??OYO?r..',
    'Ro?R?ooOYwwYOoR.',
    '.R?ooOYYwwwwYOr.',
    '?o?ooOYYwwYYO?r.',
    '.Ro?R?oOOOOOo?R.',
    '..?...RRR?oo?R..',
    '.........rrRR...',
  ]);
  f[F.Bomb0] = outline(paint('Bomb0', 1, [
    '..........Y.....',
    '.........D......',
    '........S.......',
    '......!Oa.......',
    '.....#<^^@......',
    '....<5w^>@@.....',
    '...#/wc^>@@@....',
    '...</<#^>@@@....',
    '...<##^>@@@^....',
    '...^^^>@@@^^....',
    '....>@@@@@^.....',
    '.....@@@@>......',
  ]));
  f[F.Bomb1] = clone(f[F.Bomb0]);
  stampRuns('Fuse', f[F.Bomb1], [[[10, 'Y']], [[9, 'OwO']], [[10, 'o']]]);
}

function impacts(f: Img[]): void {
  f[F.Slash0] = paint('Slash0', 0, [
    '......è!O.......',
    '........èwY.....',
    '..........ww....',
    '..........Yw!...',
    '...........YwO..',
    '...........!wwO.',
    '..........|YwwO.',
    '..........?!wwO.',
    '..........?!wwO.',
    '..........|YwwO.',
    '...........!wwO.',
    '...........YwO..',
    '..........Yw!...',
    '..........ww....',
    '........èwY.....',
    '......è!O.......',
  ]);
  f[F.Thrust] = paint('Thrust', 5, [
    '.........5/5....',
    '......<c5wwwY...',
    '..-<c5wwwwèèwww.',
    '..-<c5wwwwèèwww.',
    '......<c5wwwY...',
    '.........5/5....',
  ]);
  f[F.Slipstream] = paint('Slipstream', 5, [
    '..=Uccwww.......',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....=Ucc5wwww..',
  ]);
  f[F.Spark] = paint('Spark', 4, [
    '.......U........',
    '.......+........',
    '.......w........',
    '....U+www+U.....',
    '.......w........',
    '.......+........',
    '.......U........',
  ]);
  f[F.Sparkle] = paint('Sparkle', 2, [
    '.......O........',
    '.......Y........',
    '.......w........',
    '......YwY.......',
    '..OYwwwwwwwYO...',
    '......YwY.......',
    '.......w........',
    '.......Y........',
    '.......O........',
  ]);
  f[F.Alert] = outline(paint('Alert', 2, [
    '......YwYO......',
    '......YwOO......',
    '......YYOO......',
    '......YOOo......',
    '.......YO.......',
    '.......!O.......',
    '.......Oo.......',
    '................',
    '.......Yw.......',
    '.......OO.......',
  ]));
  f[F.Explosion0] = paint('Explosion0', 3, [
    '......?oo?......',
    '.....?OY!O?.....',
    '....oYYwwYYo....',
    '...oYwwwwwwYo...',
    '...oYwwwwwwYo...',
    '...oYwwwwwwYo...',
    '...oYYwwwwYYo...',
    '....?OYYYYO?....',
    '.....?oOOo?.....',
    '......R??R......',
  ]);
  f[F.Explosion1] = paint('Explosion1', 0, [
    '......O.........',
    '.....?oOOo?..O..',
    '...?oOYYYYOo?...',
    '..?oOYYwwYYOo?..',
    '.R?OYYwwwwYYO?R.',
    '.?OYYwwwwwwYYO?.',
    '.oOYYwwwwwwYYOO?',
    '?OYYwwwwwwYYOOo.',
    '.?OYYwwwwwwYYO?.',
    '.?oOYYwwwwYYOo?.',
    '.?oOYYYYYYYYOo?.',
    '.R?oOOYYYYOOo?R.',
    '..R?oOOOOOOo?R..',
    '...R?ooOOoo?R...',
    '..O..R????R.....',
    '.........O......',
  ]);
  f[F.Explosion2] = recolour(f[F.Explosion2], { '3': '<', '2': '^', o: 'O', R: '?' });
  f[F.Punch] = recolour(f[F.Punch], { o: ':', Y: '!' });
  f[F.Furrow] = recolour(f[F.Furrow], { '1': 'B' });
  for (const id of [F.Flame0, F.Flame1]) {
    f[id] = recolour(f[id], { R: 'r', o: '?', O: 'o' });
  }
  f[F.Frost] = paint('Frost', 1, [
    '.......u........',
    '...u..=*=..u....',
    '..=+=.UwU.=+=...',
    '...=+U=w=U+=....',
    '....=*UwU*=.....',
    '.u==UU*w*UU==u..',
    'U+wwwwwwwwwww+U.',
    '.u==UU*w*UU==u..',
    '....=*UwU*=.....',
    '...=+U=w=U+=....',
    '..=+=.UwU.=+=...',
    '...u..=*=..u....',
    '.......u........',
  ]);
  f[F.Poof0] = paint('Poof0', 3, [
    '.....<<..<<.....',
    '....<5/<</5<....',
    '.../5ww5555/<...',
    '../5w555//5/<^..',
    '..<55//55///<^..',
    '...</5555//<^...',
    '..</55////<<<^..',
    '...^//<<^<<^^...',
    '....^^^..^^^....',
  ]);
  f[F.Poof1] = recolour(f[F.Poof1], { '3': '<', '4': '/' });
  f[F.Splash] = recolour(f[F.Splash], { U: '=', c: '+' });
  f[F.Soul] = recolour(f[F.Soul], { U: '#', c: 'T' });
  f[F.Slow] = recolour(f[F.Slow], { U: '=', c: '+' });
  f[F.Zap] = recolour(f[F.Zap], { c: '*' });
  f[F.Poison] = recolour(f[F.Poison], { G: 'g', H: 'y', y: 'Y' });
}

export function buildWoodsCombat(icons: Img[], fx: Img[]): { woodsIcons: Img[]; woodsFx: Img[] } {
  const woodsIcons = icons.slice();
  const woodsFx = fx.slice();
  buildBows(woodsIcons, woodsFx);
  weapons(woodsIcons, woodsFx);
  pickups(woodsIcons, woodsFx);
  missiles(woodsFx);
  impacts(woodsFx);
  return { woodsIcons, woodsFx };
}
