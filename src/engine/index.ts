import type { EngineName } from '../domain/types';
import { claudeEngine } from './claude';
import { freeEngine } from './free';
import type { Engine } from './types';

export function getEngine(name: EngineName): Engine {
  return name === 'claude' ? claudeEngine : freeEngine;
}
