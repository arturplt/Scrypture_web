/** Boot stage markers for the splash in index.html. ES modules run in import order, so this file, imported first by main.tsx, marks the moment
 * the whole script has arrived (everything before it is download time) and the next marker, imported last, the moment the app's modules have all run. */
declare global { interface Window { __splash?: (text: string, tag?: string) => void } }
window.__splash?.('Chewing through the logs', 'script arrived, modules running');
export {};
