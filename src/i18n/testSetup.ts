// Tests read every language: fetch the two lazy dictionaries before any test runs (the app loads them on demand).
import { loadLang } from './index';
await Promise.all([loadLang('LA'), loadLang('PL')]);
