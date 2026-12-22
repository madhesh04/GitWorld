import { memo } from 'react';

const INK: Record<string, string> = {
  k: '#0d1913', w: '#fdf6e3', y: '#f2b33d', o: '#e8743b', r: '#d94a4a', g: '#57c785', d: '#2e7d5b',
  b: '#5aa9e6', p: '#d9c58a', v: '#7b5cd6', s: '#b7c2b6', e: '#61756a', n: '#8a5a3b', t: '#f0c9a0', c: '#4fd1a5',
};

const ART = {
  init: ['......ww....', '.....wwww...', '....wwwwss..', '...wwswsss..', '...wsssssee.', '..ssssssseee', '.wsssgsssee.', 'wwssgggssee.', 'sssgggggsee.', 'ssgggdggggd.', 'ggggddgggddg', 'dddddddddddd'],
  stage: ['............', '..gg....gg..', '.gggg..gggg.', '.ggdgg.ggdg.', '..gddggdgg..', '...gdggdg...', '.....gd.....', '.....gd.....', '.....gd.....', '...nnnnnn...', '..nnnnnnnn..', '..nnnnnnnn..'],
  forge: ['.....r......', '....rr......', '....roo.r...', '...rooo.rr..', '..rroyoorr..', '..royyyoor..', '.rooyyyyor..', '.royywwyoor.', '.royywwyyor.', '.rroywwyoor.', '..rroyyoor..', '...rrrrrr...'],
  branch: ['.....gg.....', '....gggg....', '...gggdgg...', '..ggggddgg..', '...gggddg...', '..ggggdddg..', '.gggggddddg.', '..gggddddg..', '.gggggdddddg', 'ggggdddddddd', '.....nn.....', '.....nn.....'],
  merge: ['ww........ww', 'wsw......wsw', '.wsw....wsw.', '..wsw..wsw..', '...wswwsw...', '....wssw....', '....wssw....', '.y.wswwsw.y.', '.yysw..wsyy.', '..yy....yy..', '.nnyy..yynn.', 'nn........nn'],
  rebase: ['....pppp....', '..pp....pp..', '.p..vvvv..p.', '.p.v....v.p.', 'p.v..pp..v.p', 'p.v.p..p.v.p', 'p.v.p.wp.v.p', 'p.v..pp.v..p', '.p.v...v..p.', '.p..vvv..p..', '..pp...pp...', '....ppp.....'],
  remote: ['.....yy.....', '....y..y....', '.....yy.....', '..ssssssss..', '.....ss.....', '.....ss.....', 's....ss....s', 'ss...ss...ss', '.ss..ss..ss.', '..sssssssss.', '....ssss....', '.....ss.....'],
  rescue: ['....rrrr....', '....yyyy....', 'yy..ywwy..yy', '....yyyy....', '....kkkk....', '....wwww....', '....rrrr....', '...wwwwww...', '...rrrrrr...', '...wwnnww...', '..wwwnnwww..', '.eeeeeeeeee.'],
  master: ['............', 'y....yy....y', 'yy...yy...yy', 'yyy.yyyy.yyy', 'yyyyyyyyyyyy', 'yyoyyyyyyoyy', 'yyyyyryyyyyy', 'yyyyrrryyyyy', 'yyyyyryyyyyy', 'oooooooooooo', 'yyyyyyyyyyyy', '............'],
  lock: ['............', '...ssssss...', '..ss....ss..', '..ss....ss..', '..ss....ss..', '.eeeeeeeeee.', '.esssssssse.', '.essskkssse.', '.essskkssse.', '.esssskssse.', '.eeeeeeeeee.', '............'],
  check: ['............', '..........gg', '.........ggg', '........ggg.', '.gg....ggg..', '.ggg..ggg...', '..ggggggg...', '...ggggg....', '....ggg.....', '.....g......', '............', '............'],
  hammer: ['............', '.eeeeeeee...', '.esssssssw..', '.esssssssw..', '.eeeeeeee...', '....nn......', '....nn......', '....nn......', '....nn......', '....nn......', '....nn......', '....nn......'],
  target: ['....rrrr....', '..rrwwwwrr..', '.rwwwwwwwwr.', '.rwwrrrrwwr.', 'rwwrwwwwrwwr', 'rwwrwyywrwwr', 'rwwrwyywrwwr', 'rwwrwwwwrwwr', '.rwwrrrrwwr.', '.rwwwwwwwwr.', '..rrwwwwrr..', '....rrrr....'],
  shield: ['.pppppppppp.', '.pbbbbwbbbp.', '.pbbbbwbbbp.', '.pbbbbwbbbp.', '.pwwwwwwwwp.', '.pbbbbwbbbp.', '.pbbbbwbbbp.', '..pbbbwbbp..', '..pbbbwbbp..', '...pbbwbp...', '....pbbp....', '.....pp.....'],
  book: ['............', '.vvvvvvvvvv.', '.vpppppppvw.', '.vpyyyyppvw.', '.vpppppppvw.', '.vpyyypppvw.', '.vpppppppvw.', '.vpppppppvw.', '.vvvvvvvvvw.', '.vwwwwwwwww.', '.vvvvvvvvvv.', '............'],
  star: ['.....yy.....', '.....yy.....', '....yyyy....', '....yyyy....', 'yyyyywwyyyyy', '.yyywwyyyyy.', '..yyyyyyyy..', '..yyyyyyyy..', '..yyyyyyyy..', '.yyyyooyyyy.', '.yyoo..ooyy.', 'yoo......ooy'],
  banner: ['nn..........', 'nyrrrrrrrr..', 'nnrrrrrrrrr.', 'nnrryyrrrrrr', 'nnryyyyrrrrr', 'nnrryyrrrrr.', 'nnrrrrrrrr..', 'nnrrrrrrrrr.', 'nn..........', 'nn..........', 'nn..........', 'nn..........'],
  traveler: ['...yyyyyy...', '..yyyyyyyy..', '.yyyyyyyyyy.', '.yytttttty..', '.yttkttktty.', '.yttttttty..', '..ytttttyy..', '.ccyyyyyycc.', '.cccccccccc.', '.tccccccct..', '...cccccc...', '...nn..nn...'],
  terminal: ['............', 'pppppppppppp', 'pkkkkkkkkkkp', 'pkgkkkkkkkkp', 'pkkgkkkkkkkp', 'pkkkgkkkkkkp', 'pkkgkkkkkkkp', 'pkgkkggggkkp', 'pkkkkkkkkkkp', 'pppppppppppp', '....pppp....', '..pppppppp..'],
} as const;

export type SpriteName = keyof typeof ART;

/** Pixel art drawn from character grids. Decorative unless given a title. */
export const Sprite = memo(function Sprite({ name, size = 36, title, className }: { name: SpriteName; size?: number; title?: string; className?: string }) {
  const rows: readonly string[] = ART[name];
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      let n = 1;
      while (row[x + n] === row[x]) n++;
      if (row[x] !== '.') rects.push(<rect key={`${x},${y}`} x={x} y={y} width={n + 0.02} height={1.02} fill={INK[row[x]]} />);
      x += n;
    }
  });
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {rects}
    </svg>
  );
});

export const BADGES: Record<string, { sprite: SpriteName; how: string }> = {
  INITIATOR: { sprite: 'init', how: 'Win the Init Valley challenge without hints' },
  STAGER: { sprite: 'stage', how: 'Win the Staging Plains challenge without hints' },
  BLACKSMITH: { sprite: 'forge', how: 'Win the Commit Forge challenge without hints' },
  RANGER: { sprite: 'branch', how: 'Win the Branch Forest challenge without hints' },
  DIPLOMAT: { sprite: 'merge', how: 'Win the Merge Battlegrounds challenge without hints' },
  SAGE: { sprite: 'rebase', how: 'Win the Rebase Temple challenge without hints' },
  HARBORMASTER: { sprite: 'remote', how: 'Win the Remote Harbor challenge without hints' },
  LIGHTKEEPER: { sprite: 'rescue', how: 'Win the Lighthouse Point challenge without hints' },
  OVERLORD: { sprite: 'master', how: 'Win the master trial without hints' },
  'FIRST COMMIT': { sprite: 'hammer', how: 'Finish the git commit lesson' },
  'VALLEY CONQUEROR': { sprite: 'banner', how: 'Clear all of Init Valley' },
  'PURE INSTINCT': { sprite: 'target', how: 'Win the master trial' },
  'ON FIRE': { sprite: 'star', how: 'Play two days in a row' },
  UNSTOPPABLE: { sprite: 'shield', how: 'Play three days in a row' },
  'GIT GURU': { sprite: 'book', how: 'Reach level 10' },
};

export const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
