import { createContext } from 'react';
import type { JcVitalController } from './useJcVital';

export const JcVitalContext = createContext<{ ownerId: string; controller: JcVitalController } | null>(null);
