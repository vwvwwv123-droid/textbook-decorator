import type { EngineName } from '../domain/types';
import { apiKey, model } from '../store/settings';
import { createClaudeEngine } from './claude';
import { freeEngine } from './free';
import type { Engine } from './types';

export function getEngine(name: EngineName): Engine {
  return name === 'claude' ? createClaudeEngine({ apiKey: apiKey(), model: model() }) : freeEngine;
}
