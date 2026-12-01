/** Mind Arcade: one engine for every kind of question. Domain = subject, template = a question and its valid answers, mechanic = how it is answered, mode = session rules. */
export type Domain = 'math' | 'geo' | 'science' | 'general' | 'words' | 'fallacies' | 'thinking';
export type Mechanic = 'choice' | 'number' | 'set' | 'word' | 'multi' | 'order' | 'match' | 'country' | 'pin';

export type Answer =
  /** pick one of the options (true/false, higher/lower and odd-one-out are this too) */
  | { kind: 'choice'; options: string[]; correct: number; /** the options are flags: country ids, drawn as pictures (`options` are the names, kept for the answer text) */ flags?: string[] }
  /** type a number; accepted when within `tol` */
  | { kind: 'number'; value: number; tol: number }
  /** type any one valid answer (canonical, lower case): a free recall with several right answers */
  /** type any word that is in the dictionary and obeys `rule` (too many to list): `sample` are common examples (for Bóbr's pick and the explanation) */
  | { kind: 'word'; rule: (w: string) => boolean; sample: string[]; lex: ReadonlySet<string> }
  /** tick every option that fits (the answer is the set of indices, typed as "0,2,3") */
  | { kind: 'multi'; options: string[]; correct: number[] }
  /** put the items in order by tapping them one after another (answer "2,0,3,1"): `correct` lists the item indices in the right order */
  | { kind: 'order'; items: string[]; correct: number[] }
  /** pair each left item with a right item (answer: the right index for each left, "1,0,3,2"); either side may be flags (country ids) */
  | { kind: 'match'; left: string[]; right: string[]; pairs: number[]; leftFlags?: string[]; rightFlags?: string[] }
  /** tap the country on the map (the answer is its id); `region` is the continent to show first */
  | { kind: 'country'; target: string; name: string; region: string }
  /** put a pin on a place: right when within `tolKm` of it (the answer is "lat,lon") */
  | { kind: 'pin'; lat: number; lon: number; tolKm: number; label: string; region: string }
  | { kind: 'set'; /** every right answer is listed, so "name them all" can be asked */ closed?: boolean; valid: string[]; /** other spellings (canonical) -> the answer they mean */ alias?: Record<string, string>; /** answer (canonical) -> how to show it */ show?: Record<string, string> };

export interface Question {
  id: string;
  templateId: string;
  domain: Domain;
  mechanic: Mechanic;
  /** 0-9 */
  difficulty: number;
  prompt: string;
  /** a picture to show with the prompt */
  stimulus?: { kind: 'flag'; id: string } | { kind: 'shape'; id: string };
  answer: Answer;
  explanation: string;
  /** what the question is about (a country, a fallacy ...), when that is more than its wording: the same subject asked in another form counts as asked */
  subject?: string;
}

export type Rng = () => number;
export interface Template {
  id: string;
  domain: Domain;
  /** null: no question this time (the data cannot make a fair one); the generator tries again */
  make(r: Rng, difficulty: number): Omit<Question, 'id' | 'templateId' | 'domain' | 'difficulty' | 'mechanic'> | null;
}
