/** Mind Arcade: one engine for every kind of question. Domain = subject, template = a question and its valid answers, mechanic = how it is answered, mode = session rules. */
export type Domain = 'math' | 'geo' | 'science' | 'general' | 'words';
export type Mechanic = 'choice' | 'number' | 'set' | 'word';

export type Answer =
  /** pick one of the options (true/false, higher/lower and odd-one-out are this too) */
  | { kind: 'choice'; options: string[]; correct: number; /** the options are flags: country ids, drawn as pictures (`options` are the names, kept for the answer text) */ flags?: string[] }
  /** type a number; accepted when within `tol` */
  | { kind: 'number'; value: number; tol: number }
  /** type any one valid answer (canonical, lower case): a free recall with several right answers */
  /** type any word that is in the dictionary and obeys `rule` (too many to list): `sample` are common examples (for Bóbr's pick and the explanation) */
  | { kind: 'word'; rule: (w: string) => boolean; sample: string[]; lex: ReadonlySet<string> }
  | { kind: 'set'; valid: string[]; /** other spellings (canonical) -> the answer they mean */ alias?: Record<string, string>; /** answer (canonical) -> how to show it */ show?: Record<string, string> };

export interface Question {
  id: string;
  templateId: string;
  domain: Domain;
  mechanic: Mechanic;
  /** 0-9 */
  difficulty: number;
  prompt: string;
  /** a picture to show with the prompt */
  stimulus?: { kind: 'flag'; id: string };
  answer: Answer;
  explanation: string;
}

export type Rng = () => number;
export interface Template {
  id: string;
  domain: Domain;
  /** null: no question this time (the data cannot make a fair one); the generator tries again */
  make(r: Rng, difficulty: number): Omit<Question, 'id' | 'templateId' | 'domain' | 'difficulty' | 'mechanic'> | null;
}
