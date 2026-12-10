import { createContext } from 'react';
import type { TranstekController } from './useTranstek';

export const TranstekContext = createContext<{ ownerId: string; controller: TranstekController } | null>(null);
