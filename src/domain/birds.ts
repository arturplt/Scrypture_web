/** British birds, 120 of them, of Faunarite: 5-frame strips in public/assets/birds (idle, eat, three flight poses; facing right). */
export interface BirdSpecies { id: string; name: string; latin: string; /** frame side in px */ frame: number; /** the row just under the feet */ ground: number; group: GroupName }

export const GROUPS = ['garden', 'thrushes', 'finches', 'woods', 'crows', 'pigeons', 'meadows', 'aerial', 'water', 'marsh', 'waders', 'raptors', 'owls', 'moor', 'gulls', 'seabirds'] as const;
export type GroupName = (typeof GROUPS)[number];

const mk = (id: string, name: string, latin: string, group: GroupName, frame = 32, ground = 27): BirdSpecies => ({ id, name, latin, frame, ground, group });

export const BIRDS: readonly BirdSpecies[] = [
  mk('b01', 'Robin', 'Erithacus rubecula', 'garden'),
  mk('b02', 'Blue tit', 'Cyanistes caeruleus', 'garden'),
  mk('b03', 'Great tit', 'Parus major', 'garden'),
  mk('b04', 'Coal tit', 'Periparus ater', 'garden'),
  mk('b05', 'Long-tailed Tit', 'Aegithalos caudatus', 'garden'),
  mk('b06', 'House Sparrow', 'Passer domesticus', 'garden'),
  mk('b07', 'Tree Sparrow', 'Passer montanus', 'garden'),
  mk('b08', 'Dunnock', 'Prunella modularis', 'garden'),
  mk('b09', 'Wren', 'Troglodytes troglodytes', 'garden'),
  mk('b10', 'Blackbird', 'Turdus merula', 'thrushes', 48, 43),
  mk('b11', 'Song Thrush', 'Turdus philomelos', 'thrushes', 48, 43),
  mk('b12', 'Mistle Thrush', 'Turdus viscivorus', 'thrushes', 48, 43),
  mk('b13', 'Starling', 'Sturnus vulgaris', 'thrushes', 48, 43),
  mk('b14', 'Chaffinch', 'Fringilla coelebs', 'finches'),
  mk('b15', 'Goldfinch', 'Carduelis carduelis', 'finches'),
  mk('b16', 'Greenfinch', 'Chloris chloris', 'finches'),
  mk('b17', 'Bullfinch', 'Pyrrhula pyrrhula', 'finches'),
  mk('b18', 'Siskin', 'Spinus spinus', 'finches'),
  mk('b19', 'Goldcrest', 'Regulus regulus', 'woods'),
  mk('b20', 'Nuthatch', 'Sitta europaea', 'woods'),
  mk('b21', 'Treecreeper', 'Certhia familiaris', 'woods'),
  mk('b22', 'Great Spotted Woodpecker', 'Dendrocopos major', 'woods', 48, 43),
  mk('b23', 'Green Woodpecker', 'Picus viridis', 'woods', 48, 43),
  mk('b24', 'Chiffchaff', 'Phylloscopus collybita', 'woods'),
  mk('b25', 'Willow Warbler', 'Phylloscopus trochilus', 'woods'),
  mk('b26', 'Blackcap', 'Sylvia atricapilla', 'woods'),
  mk('b27', 'Redwing', 'Turdus iliacus', 'thrushes', 48, 43),
  mk('b28', 'Fieldfare', 'Turdus pilaris', 'thrushes', 48, 43),
  mk('b29', 'Carrion Crow', 'Corvus corone', 'crows', 64, 59),
  mk('b30', 'Hooded Crow', 'Corvus cornix', 'crows', 64, 59),
  mk('b31', 'Raven', 'Corvus corax', 'crows', 80, 75),
  mk('b32', 'Rook', 'Corvus frugilegus', 'crows', 80, 75),
  mk('b33', 'Western Jackdaw', 'Coloeus monedula', 'crows', 80, 75),
  mk('b34', 'Magpie', 'Pica pica', 'crows', 80, 75),
  mk('b35', 'Jay', 'Garrulus glandarius', 'crows', 80, 75),
  mk('b36', 'Woodpigeon', 'Columba palumbus', 'pigeons', 80, 75),
  mk('b37', 'Feral Pigeon', 'Columba livia', 'pigeons', 80, 75),
  mk('b38', 'Stock Dove', 'Columba oenas', 'pigeons', 80, 75),
  mk('b39', 'Collared Dove', 'Streptopelia decaocto', 'pigeons', 80, 75),
  mk('b40', 'Pheasant', 'Phasianus colchicus', 'pigeons', 80, 75),
  mk('b41', 'Red-legged Partridge', 'Alectoris rufa', 'pigeons', 80, 75),
  mk('b42', 'Grey Partridge', 'Perdix perdix', 'pigeons', 80, 75),
  mk('b43', 'Skylark', 'Alauda arvensis', 'meadows', 48, 43),
  mk('b44', 'Meadow Pipit', 'Anthus pratensis', 'meadows', 48, 43),
  mk('b45', 'Pied Wagtail', 'Motacilla alba', 'meadows', 48, 43),
  mk('b46', 'Yellow Wagtail', 'Motacilla flava', 'meadows', 48, 43),
  mk('b47', 'Yellowhammer', 'Emberiza citrinella', 'finches', 48, 43),
  mk('b48', 'Linnet', 'Linaria cannabina', 'finches', 48, 43),
  mk('b49', 'Stonechat', 'Saxicola rubicola', 'meadows', 48, 43),
  mk('b50', 'Northern Wheatear', 'Oenanthe oenanthe', 'meadows', 48, 43),
  mk('b51', 'Whitethroat', 'Curruca communis', 'woods', 48, 43),
  mk('b52', 'Reed Bunting', 'Emberiza schoeniclus', 'finches', 48, 43),
  mk('b53', 'Barn Swallow', 'Hirundo rustica', 'aerial', 48, 43),
  mk('b54', 'House Martin', 'Delichon urbicum', 'aerial', 48, 43),
  mk('b55', 'Sand Martin', 'Riparia riparia', 'aerial', 48, 43),
  mk('b56', 'Swift', 'Apus apus', 'aerial', 48, 43),
  mk('b57', 'Cuckoo', 'Cuculus canorus', 'aerial', 48, 43),
  mk('b58', 'Kingfisher', 'Alcedo atthis', 'meadows', 48, 43),
  mk('b59', 'White-throated Dipper', 'Cinclus cinclus', 'meadows', 48, 43),
  mk('b60', 'Grey Wagtail', 'Motacilla cinerea', 'meadows', 48, 43),
  mk('b61', 'Grey Heron', 'Ardea cinerea', 'water', 96, 91),
  mk('b62', 'Little Egret', 'Egretta garzetta', 'water', 96, 91),
  mk('b63', 'Mallard', 'Anas platyrhynchos', 'water', 80, 75),
  mk('b64', 'Tufted Duck', 'Aythya fuligula', 'water', 80, 75),
  mk('b65', 'Teal', 'Anas crecca', 'water', 80, 75),
  mk('b66', 'Wigeon', 'Mareca penelope', 'water', 80, 75),
  mk('b67', 'Goldeneye', 'Bucephala clangula', 'water', 80, 75),
  mk('b68', 'Goosander', 'Mergus merganser', 'water', 80, 75),
  mk('b69', 'Mute Swan', 'Cygnus olor', 'water', 96, 91),
  mk('b70', 'Whooper Swan', 'Cygnus cygnus', 'water', 96, 91),
  mk('b71', 'Canada Goose', 'Branta canadensis', 'water', 96, 91),
  mk('b72', 'Greylag Goose', 'Anser anser', 'water', 96, 91),  mk('b73', 'Moorhen', 'Gallinula chloropus', 'marsh', 80, 75),
  mk('b74', 'Coot', 'Fulica atra', 'marsh', 80, 75),
  mk('b75', 'Great Crested Grebe', 'Podiceps cristatus', 'marsh', 80, 75),
  mk('b76', 'Little Grebe', 'Tachybaptus ruficollis', 'marsh', 80, 75),
  mk('b77', 'Great Cormorant', 'Phalacrocorax carbo', 'marsh', 96, 91),
  mk('b78', 'Sandpiper', 'Actitis hypoleucos', 'waders', 80, 75),
  mk('b79', 'Snipe', 'Gallinago gallinago', 'waders', 80, 75),
  mk('b80', 'Buzzard', 'Buteo buteo', 'raptors', 96, 91),
  mk('b81', 'Red Kite', 'Milvus milvus', 'raptors', 96, 91),
  mk('b82', 'Sparrowhawk', 'Accipiter nisus', 'raptors', 80, 75),
  mk('b83', 'Kestrel', 'Falco tinnunculus', 'raptors', 80, 75),
  mk('b84', 'Peregrine Falcon', 'Falco peregrinus', 'raptors', 80, 75),
  mk('b85', 'Merlin', 'Falco columbarius', 'raptors', 80, 75),
  mk('b86', 'Osprey', 'Pandion haliaetus', 'raptors', 80, 75),
  mk('b87', 'Golden Eagle', 'Aquila chrysaetos', 'raptors', 96, 91),
  mk('b88', 'Barn Owl', 'Tyto alba', 'owls', 80, 75),
  mk('b89', 'Tawny Owl', 'Strix aluco', 'owls', 80, 75),
  mk('b90', 'Little Owl', 'Athene noctua', 'owls', 80, 75),
  mk('b91', 'Short-eared Owl', 'Asio flammeus', 'owls', 80, 75),
  mk('b92', 'Long-eared Owl', 'Asio otus', 'owls', 80, 75),
  mk('b93', 'Red Grouse', 'Lagopus lagopus', 'moor', 80, 75),
  mk('b94', 'Rock Ptarmigan', 'Lagopus muta', 'moor', 80, 75),
  mk('b95', 'Curlew', 'Numenius arquata', 'waders', 80, 75),
  mk('b96', 'Northern Lapwing', 'Vanellus vanellus', 'waders', 80, 75),
  mk('b97', 'Golden Plover', 'Pluvialis apricaria', 'waders', 80, 75),
  mk('b98', 'Ring Ouzel', 'Turdus torquatus', 'moor', 48, 43),
  mk('b99', 'Black Grouse', 'Lyrurus tetrix', 'moor', 80, 75),
  mk('b100', 'Woodcock', 'Scolopax rusticola', 'waders', 80, 75),
  mk('b101', 'Herring Gull', 'Larus argentatus', 'gulls', 80, 75),
  mk('b102', 'Black-headed Gull', 'Chroicocephalus ridibundus', 'gulls', 80, 75),
  mk('b103', 'Gull', 'Larus canus', 'gulls', 80, 75),
  mk('b104', 'Lesser Black-backed Gull', 'Larus fuscus', 'gulls', 80, 75),
  mk('b105', 'Great Black-backed Gull', 'Larus marinus', 'gulls', 80, 75),
  mk('b106', 'Black-legged Kittiwake', 'Rissa tridactyla', 'gulls', 80, 75),
  mk('b107', 'Atlantic Puffin', 'Fratercula arctica', 'seabirds', 80, 75),
  mk('b108', 'Guillemot', 'Uria aalge', 'seabirds', 80, 75),
  mk('b109', 'Razorbill', 'Alca torda', 'seabirds', 80, 75),
  mk('b110', 'Northern Gannet', 'Morus bassanus', 'seabirds', 96, 91),
  mk('b111', 'Northern Fulmar', 'Fulmarus glacialis', 'seabirds', 80, 75),
  mk('b112', 'Shag', 'Gulosus aristotelis', 'seabirds', 80, 75),
  mk('b113', 'Oystercatcher', 'Haematopus ostralegus', 'waders', 80, 75),
  mk('b114', 'Redshank', 'Tringa totanus', 'waders', 80, 75),
  mk('b115', 'Ruddy Turnstone', 'Arenaria interpres', 'waders', 80, 75),
  mk('b116', 'Eider', 'Somateria mollissima', 'seabirds', 80, 75),
  mk('b117', 'Shelduck', 'Tadorna tadorna', 'seabirds', 80, 75),
  mk('b118', 'Tern', 'Sterna hirundo', 'gulls', 80, 75),
  mk('b119', 'Arctic Tern', 'Sterna paradisaea', 'gulls', 80, 75),
  mk('b120', 'Dunlin', 'Calidris alpina', 'waders', 48, 43),
];

export type Pose = 'idle' | 'eat' | 'fly';
/** strip frame numbers */
export const FRAME = { idle: 0, eat: 1 } as const;
/** wings down, stretched, up, stretched */
export const FLIGHT_CYCLE = [2, 3, 4, 3] as const;
export const birdUrl = (b: BirdSpecies) => `${import.meta.env.BASE_URL}assets/birds/${b.id}.png`.replace(/^\/\//, '/');
/** The walk: eight frames in the standing picture's frame and on its ground line, or one of the gait archive's three sizes (scripts/build-pen-bird-gaits.py). */
export const WALK_FRAMES = 8;
export const birdWalkUrl = (b: BirdSpecies, level?: 0 | 1 | 2) => `${import.meta.env.BASE_URL}assets/birds/walk/${b.id}${level === undefined ? '' : `-L${level}`}.png`.replace(/^\/\//, '/');
/** The Pen's birds (scripts/build-pen-bird-sheets.mjs): the five poses, then the walk's eight steps, in a row. L1 for the front half of the floor, L2 for the back half, the trees, the sky and the passing flocks. `ground`: the row just under the feet. */
export const PEN_BIRD = { 1: { side: 48, ground: 41 }, 2: { side: 24, ground: 20 } } as const;
export const penBirdUrl = (b: BirdSpecies, level: 1 | 2) => `${import.meta.env.BASE_URL}assets/birds/pen/${b.id}-${level}.png`.replace(/^\/\//, '/');
/** one frame's side at each of the archive's sizes */
export const WALK_SIDES = [96, 48, 24] as const;

const FLY_SPEED = 60, HOP_SPEED = 14;
/** the wings in a glide: held out flat */
export const GLIDE_FRAME = 3, FLARE_FRAME = 4;

/** A wandering bird: rests, pecks, hops, and now and then flies to another spot. Pure (the caller owns the clock). */
export interface Wanderer { x: number; /** height above the ground */ h: number; dir: 1 | -1; pose: Pose; frame: number; t: number; until: number; tx: number; fromX: number; flyStart: number;
  /** flight: its own speed (px a second), whether the wings are held out (a glide), when this wing phase ends and began, and the lift the flapping has built up (a bird climbs while it beats and sinks as it glides) */ speed: number; glide: boolean; phaseEnd: number; phaseStart: number; wob: number }

export function newWanderer(x: number, rnd: () => number): Wanderer {
  return { x, h: 0, dir: rnd() < 0.5 ? 1 : -1, pose: 'idle', frame: 0, t: 0, until: 0.5 + rnd() * 2, tx: x, fromX: x, flyStart: 0, speed: FLY_SPEED, glide: false, phaseEnd: 0, phaseStart: 0, wob: 0 };
}


/** Moves the bird `dt` seconds on in a stage `width` px wide. */
export function stepWanderer(w: Wanderer, dt: number, width: number, rnd: () => number, forced?: Pose): void {
  w.t += dt;
  if (w.pose === 'fly') {
    // a flight eases off the ground and into the landing, beats its wings in bursts with glides between, climbs a little while it beats and sinks while it glides, and flares (wings up) to land
    const dist = Math.abs(w.tx - w.fromX), dur = Math.max(0.7, dist / w.speed), el = w.t - w.flyStart, k = Math.min(1, el / dur);
    const e = k * k * (3 - 2 * k), lift = Math.sin(Math.PI * k);
    w.x = w.fromX + (w.tx - w.fromX) * e;
    const approach = k > 0.8 && dur > 1.1, takeoff = el < 0.45;
    if (w.t >= w.phaseEnd) {
      w.glide = !w.glide;
      w.phaseStart = w.t;
      w.phaseEnd = w.t + (w.glide ? 0.25 + rnd() * 0.45 : 0.6 + rnd() * 0.9);
    }
    const gliding = !takeoff && (w.glide || approach);
    w.wob = Math.max(-3, Math.min(3, w.wob + (gliding ? -4.5 : 7) * dt));
    w.h = Math.max(0, lift * Math.min(26, 6 + dist * 0.18) + w.wob * Math.min(1, lift * 3));
    w.frame = k > 0.94 ? FLARE_FRAME : gliding ? GLIDE_FRAME : FLIGHT_CYCLE[Math.floor((w.t - w.phaseStart) * 12) % 4];
    if (k >= 1) { w.pose = 'idle'; w.h = 0; w.wob = 0; w.until = w.t + 0.6 + rnd() * 2; w.frame = FRAME.idle; }
    return;
  }
  if (forced === 'fly' || w.t >= w.until) {
    const r = rnd();
    if (forced === 'fly' || r < 0.25) {
      const to = 14 + rnd() * (width - 28);
      w.pose = 'fly'; w.fromX = w.x; w.tx = to; w.flyStart = w.t; w.dir = to >= w.x ? 1 : -1;
      w.speed = FLY_SPEED * (0.8 + rnd() * 0.4); w.glide = false; w.phaseStart = w.t; w.phaseEnd = w.t + 0.6 + rnd() * 0.6; w.wob = 0;
      return;
    }
    if (forced === 'eat' || (forced !== 'idle' && r < 0.6)) { w.pose = 'eat'; w.until = w.t + 1 + rnd() * 1.5; w.tx = w.x; }
    else { w.pose = 'idle'; w.until = w.t + 0.8 + rnd() * 1.6; w.tx = Math.min(width - 12, Math.max(12, w.x + (rnd() - 0.5) * 50)); w.dir = w.tx >= w.x ? 1 : -1; }
  }
  if (w.pose === 'eat') { w.frame = Math.floor(w.t * 3) % 2 ? FRAME.idle : FRAME.eat; return; }
  // idle: hop towards the chosen spot, a little bounce while moving
  const d = w.tx - w.x;
  if (Math.abs(d) > 1) { w.x += Math.sign(d) * Math.min(Math.abs(d), HOP_SPEED * dt); w.h = Math.abs(Math.sin(w.t * 12)) * 2; } else w.h = 0;
  w.frame = FRAME.idle;
}
