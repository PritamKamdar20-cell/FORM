import type { ArcFeedback } from "../types";

/**
 * Winter Arc feedback turned into reviews.
 *
 * Two rules, applied everywhere feedback is shown back:
 * 1. Bad words are censored — the first letter stays and the rest becomes
 *    asterisks ("fuck" → "f***"). The feedback itself is never hidden or
 *    deleted because of a bad word.
 * 2. Only positive feedback is shown as a review (on the Today Winter Arc
 *    card). Everything else stays listed as plain feedback in Profile.
 *
 * Profanity is ignored when judging how positive a note is: "this s*** is
 * amazing" is still a positive review, just with the word masked.
 */

/** Profanity stems with the endings that keep them the same word (longest forms first). */
const STEMS = [
  "motherfuck(?:er|ers|ing|ing|ed|in|s)?",
  "fuck(?:er|ers|ing|ed|in|s|'s)?",
  "bullshit(?:ting|ted|s)?",
  "shit(?:ty|tier|tiest|ting|ted|s|e|es|head|heads)?",
  "bitch(?:es|ing|ed|y|s)?",
  "asshole(?:s)?",
  "dumbass(?:es)?",
  "jackass(?:es)?",
  "smartass(?:es)?",
  "ass(?:es|wipe|wipes|hat|hats|clown|clowns)?",
  "arsehole(?:s)?",
  "arse(?:s)?",
  "bastard(?:s|ly)?",
  "bollocks",
  "cock(?:sucker|suckers|s|head|heads)?",
  "crap(?:py|pier|piest|ping|ped|s)?",
  "cunt(?:s|y)?",
  "damn(?:ed|ing|it)?",
  "dick(?:head|heads|ish|s)?",
  "douche(?:bag|bags|y|s)?",
  "fag(?:got|gots|s)?",
  "nigga(?:s)?",
  "nigger(?:s)?",
  "piss(?:ed|ing|es|y)?",
  "prick(?:s|ed)?",
  "pussy(?:es)?",
  "retard(?:ed|s)?",
  "slut(?:ty|tier|s)?",
  "twat(?:s)?",
  "wanker(?:s)?",
  "wank(?:ing|ed|s)?",
  "whore(?:s|y)?",
  "stfu",
  "wtf",
].sort((a, b) => b.length - a.length);

/** Whole words only, so "class", "assume", "cocktail" or "Scunthorpe" stay untouched. */
const PROFANITY = new RegExp(`\\b(?:${STEMS.join("|")})\\b`, "gi");

/**
 * Masks bad words in `text`: the first letter stays and every other letter
 * becomes `*` ("fuck" → "f***", "Fucking" → "F******"). The rest of the text,
 * and the word's place in it, are kept — nothing is removed.
 */
export function censorWords(text: string): string {
  return text.replace(PROFANITY, (word) => word[0] + "*".repeat(word.length - 1));
}

/** True when `text` contains a word `censorWords` would mask. */
export function hasBadWord(text: string): boolean {
  return censorWords(text) !== text;
}

/** Wording that makes a note not positive. Checked on the censored note. */
const NEGATIVE =
  /\b(?:not|never|nothing|none|nope|no (?:effect|difference|changes?|help|improvement|benefit|point|results?|idea)|didn'?t|doesn'?t|don'?t|wasn'?t|isn'?t|aren'?t|haven'?t|hasn'?t|hadn'?t|can'?t|cannot|couldn'?t|won'?t|wouldn'?t|shouldn'?t|hate|hated|hates|worst|worse|terrible|awful|horrible|bad|poor|useless|waste|wasted|boring|annoyed|annoying|frustrat(?:ed|ing)|disappoint(?:ed|ing|ment)|failed|fail|failure|gave up|sick|painful|hurt|hurts|exhaust(?:ed|ing)|miserable|unhappy|regret|negative|barely|hardly|sucks?|sucked|ridiculous|stupid|ugly|lazy|stress(?:ed|ful)?|struggl(?:ed|ing|e))\b/i;

/** Wording that makes a note count as positive when no quick change was picked. */
const POSITIVE =
  /\b(?:better|best|more energy|energi[sz]ed|focus(?:ed)?|sharper|happ(?:y|ier)|calm(?:er)?|proud|strong(?:er)?|fitter|fit|health(?:ier|y)|easier|easy|love[ds]?|loved|great|good|amazing|awesome|help(?:ed|s|ful)?|improv(?:ed|es|ement)|worth it|consistent|discipline[ds]?|habit|recommend|glad|grateful|thank(?:s|ful)?|lighter|clearer|confiden(?:t|ce)|mood|joy|excited|motivated|productive|fresh|powerful|nice|wonderful|fantastic|brilliant|pleasant|enjoy(?:ed|ing)?|rested|energetic|positive)\b/i;

/**
 * True when a feedback entry can be shown as a review:
 * - with a quick change picked (all eight are positive changes), the note is
 *   either empty or free of negative wording;
 * - with no change picked, the note itself must have positive wording and no
 *   negative wording.
 * Bad words are masked first and neither count for nor against the entry —
 * profanity alone never stops feedback being shown somewhere. The note must
 * not have negative wording ("not", "didn't", "hate", "worst", "terrible"…)
 * and, with no quick change picked, needs positive wording ("better", "more
 * energy", "amazing", "helped"…).
 */
export function isPositiveFeedback(entry: Pick<ArcFeedback, "changes" | "note">): boolean {
  const note = censorWords(entry.note).trim();
  if (!note) return entry.changes.length > 0;
  if (NEGATIVE.test(note)) return false;
  if (entry.changes.length > 0) return true;
  return POSITIVE.test(note);
}
