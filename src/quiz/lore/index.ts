import { BIAS_TEMPLATES } from './biases';
import { DISSONANCE_TEMPLATES } from './dissonance';
import { DISTORTION_TEMPLATES } from './distortions';
import { MATHFALLACY_TEMPLATES } from './mathfallacies';
import { MYTH_TEMPLATES } from './myths';
import { PARADOX_TEMPLATES } from './paradoxes';
import { PERSUASION_TEMPLATES } from './persuasion';
import type { Template } from '../types';

/** Every question kind of the "Thinking" topic (biases, thinking traps, dissonance, paradoxes, fake proofs, persuasion, myths). The fallacies keep their own list. */
export const LORE_TEMPLATES: Template[] = [...BIAS_TEMPLATES, ...DISTORTION_TEMPLATES, ...DISSONANCE_TEMPLATES, ...PARADOX_TEMPLATES, ...MATHFALLACY_TEMPLATES, ...PERSUASION_TEMPLATES, ...MYTH_TEMPLATES];
