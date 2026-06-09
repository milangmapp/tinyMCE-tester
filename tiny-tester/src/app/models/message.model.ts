import { Suggestion } from './suggestion.model';

export type MessageRole = 'user' | 'agent';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  isFormatted?: boolean;
  isLoading?: boolean;
  reply?: string;
  suggestions?: Suggestion[];
  formattedBy?: 'ai' | 'regex';
  fixApplied?: boolean;
}
