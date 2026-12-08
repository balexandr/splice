// Splice's trap dictionary: common 7-letter words (SCOWL tiers 10-20 via
// npm wordlist-english), minus Taper's blocklist and cut list. Decoys are
// chosen so each one forms at least one of these with today's real pieces.
// DICT (tiers <= 55) is only used to flag theme words for spelling review.
import { createRequire } from 'module';
import { readFileSync } from 'fs';

const require = createRequire(import.meta.url);
const w = require('wordlist-english');

const tier = (ts) => new Set(
  ts.flatMap((t) => [...(w['english/' + t] || []), ...(w['english/american/' + t] || [])])
    .filter((x) => /^[a-z]+$/.test(x)),
);

const BLOCK_START = /^(sex|ass$|asses$|hell$|hells$|damn|rape$|raped$|rapes$|rapist|nazi|slut|whore|bitch|crap|piss|dick$|dicks$|cock$|cocks$|tit$|tits$|titty|fag|scrot|genital|anal$|anus|porn|kill|dead|die$|died$|dies$|murder|suicid|gun$|guns$|gunned|drug|bomb|corpse|nude|naked|breast|penis|vagin|sperm|semen|cum$|poop|turd|fart|puke|vomit|booze|drunk|beer|wine$|wines$|cigar|weed$|hooker|pimp|fetish|kink|lust$|lusts$|lusty|horny|bra$|bras$|bust$|busts$|wank|spic$|spics$|coon$|coons$|arse$|arses$|arsed$|barf|frack)/;
const BLOCK_ANY = /(fuck|shit|cunt|nigger|whore|slut|porn|bitch|penis|vagina|dildo|faggot)/;
const blocked = (x) => BLOCK_START.test(x) || BLOCK_ANY.test(x);

const cut = new Set(
  readFileSync(new URL('./words-cut.txt', import.meta.url), 'utf8')
    .split('\n').filter((line) => !line.startsWith('#')).join(' ')
    .split(/\s+/).map((x) => x.trim().toLowerCase()).filter(Boolean),
);

export const isBlocked = (x) => blocked(x) || cut.has(x);
export const TRAPS = new Set([...tier([10, 20])].filter((x) => x.length === 7 && !isBlocked(x)));
export const DICT = tier([10, 20, 35, 40, 50, 55]);
