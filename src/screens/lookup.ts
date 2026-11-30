/** Where "Look it up" searches: the player's choice, kept on this device. Only the question and answer text goes in the search, and only when they tap it. */
export type Provider = 'wikipedia' | 'perplexity' | 'duckduckgo';
export const PROVIDERS: [Provider, string][] = [['wikipedia', 'Wikipedia'], ['perplexity', 'Perplexity'], ['duckduckgo', 'DuckDuckGo']];

export function readProvider(): Provider {
  try { const v = localStorage.getItem('quizLookup'); return PROVIDERS.some(p => p[0] === v) ? (v as Provider) : 'wikipedia'; } catch { return 'wikipedia'; }
}
export function saveProvider(p: Provider) { try { localStorage.setItem('quizLookup', p); } catch { /* private mode */ } }

export function lookupUrl(provider: Provider, prompt: string, answer: string): string {
  const q = encodeURIComponent(`${prompt} ${answer}`.replace(/\s+/g, ' ').trim().slice(0, 200));
  return provider === 'perplexity' ? `https://www.perplexity.ai/search?q=${q}` : provider === 'duckduckgo' ? `https://duckduckgo.com/?q=${q}` : `https://en.wikipedia.org/w/index.php?search=${q}`;
}
export const lookUp = (provider: Provider, prompt: string, answer: string) => { window.open(lookupUrl(provider, prompt, answer), '_blank', 'noopener,noreferrer'); };
