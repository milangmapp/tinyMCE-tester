import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ChatMessage } from '../../models/message.model';
import { AgentService } from '../../services/agent.service';
import { FormatterService } from '../../services/formatter.service';
import { OpenAiService } from '../../services/openai.service';
import { ApiSettingsComponent } from '../api-settings/api-settings.component';
import { FormattedOutputComponent } from '../formatted-output/formatted-output.component';

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'agent',
  text: '',
  isFormatted: false,
  reply:
    "Hello! I'm your Mapp Template Formatter Agent.\n\n" +
    "Paste any text containing Mapp template expressions and I'll transform them.\n\n" +
    "Supported patterns:\n" +
    "  <%${user['FirstName']}%>  →  [FirstName]\n" +
    "  <%InsertIf...%>...</%InsertIf%>  →  [Personalization Rule]\n" +
    '  <%ForEach...%>...</%ForEach%>  →  [Expression]\n' +
    '  <%any expression%>  →  [Expression]\n\n' +
    'If something does not format correctly, the agent will explain why and suggest a fix.\n' +
    'Double-click any blue [token] to edit its original code.',
};

@Component({
  selector: 'app-chat',
  imports: [FormattedOutputComponent, ApiSettingsComponent],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatComponent {
  private readonly agent = inject(AgentService);
  private readonly regexFormatter = inject(FormatterService);
  protected readonly openai = inject(OpenAiService);

  private readonly messagesEndRef = viewChild<ElementRef<HTMLElement>>('messagesEnd');

  protected readonly messages = signal<ChatMessage[]>([WELCOME_MESSAGE]);
  protected readonly inputText = signal('');
  protected readonly isLoading = signal(false);
  protected readonly showSettings = signal(false);
  protected readonly copiedId = signal<string | null>(null);

  private scrollToBottom(): void {
    setTimeout(() => {
      this.messagesEndRef()?.nativeElement.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  send(): void {
    const text = this.inputText().trim();
    if (!text || this.isLoading()) return;

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', text };
    const loadingMsg: ChatMessage = { id: crypto.randomUUID(), role: 'agent', text, isLoading: true };

    this.messages.update(msgs => [...msgs, userMsg, loadingMsg]);
    this.inputText.set('');
    this.isLoading.set(true);
    this.scrollToBottom();

    const loadingId = loadingMsg.id;

    this.agent.process(text).subscribe({
      next: response => {
        this.messages.update(msgs =>
          msgs.map(m =>
            m.id === loadingId
              ? {
                  ...m,
                  isLoading: false,
                  isFormatted: response.hasTokens,
                  reply: response.reply ?? undefined,
                  suggestions: response.suggestions,
                  formattedBy: response.formattedBy,
                }
              : m
          )
        );
        this.isLoading.set(false);
        this.scrollToBottom();
      },
      error: () => {
        this.messages.update(msgs =>
          msgs.map(m =>
            m.id === loadingId
              ? { ...m, isLoading: false, reply: 'Something went wrong. Please try again.' }
              : m
          )
        );
        this.isLoading.set(false);
      },
    });
  }

  copySourceCode(message: ChatMessage): void {
    navigator.clipboard.writeText(message.text).then(() => {
      this.copiedId.set(message.id);
      setTimeout(() => this.copiedId.set(null), 2000);
    });
  }

  applyAllFixes(message: ChatMessage): void {
    let fixedText = message.text;
    for (const s of (message.suggestions ?? [])) {
      if (!s.fixedCode) continue;
      if (fixedText.includes(s.originalText)) {
        fixedText = fixedText.replace(s.originalText, s.fixedCode);
      } else {
        // AI sometimes adds/removes whitespace — try trimmed fallback
        const trimmed = s.originalText.trim();
        if (trimmed && fixedText.includes(trimmed)) {
          fixedText = fixedText.replace(trimmed, s.fixedCode.trim());
        }
      }
    }
    const newSegments = this.regexFormatter.format(fixedText);
    this.messages.update(msgs =>
      msgs.map(m =>
        m.id === message.id
          ? {
              ...m,
              text: fixedText,
              isFormatted: newSegments.some(s => s.type === 'token'),
              suggestions: [],
              fixApplied: true,
            }
          : m
      )
    );
  }

  hasFixes(message: ChatMessage): boolean {
    return (message.suggestions ?? []).some(s => !!s.fixedCode);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  onTextareaInput(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  }

  clearConversation(): void {
    this.agent.clearHistory();
    this.messages.set([
      {
        ...WELCOME_MESSAGE,
        id: crypto.randomUUID(),
        reply: 'Conversation cleared. Paste your template code to start again.',
      },
    ]);
  }
}
