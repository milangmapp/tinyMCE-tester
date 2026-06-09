import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { FormattedSegment } from '../models/formatted-segment.model';
import { Suggestion } from '../models/suggestion.model';
import { FormatterService } from './formatter.service';
import { OpenAiMessage, OpenAiService } from './openai.service';
import { TransformRulesService } from './transform-rules.service';

export interface AgentResponse {
  segments: FormattedSegment[];
  hasTokens: boolean;
  reply: string | null;
  suggestions: Suggestion[];
  formattedBy: 'ai' | 'regex';
}

interface AiFormatterOutput {
  segments: Array<{
    type: 'text' | 'token';
    text: string;
    label?: string;
    originalCode?: string;
  }>;
  suggestions: Array<{
    originalText: string;
    issue: string;
    hint: string;
    fixedCode: string;
  }>;
  reply?: string;
}

@Injectable({ providedIn: 'root' })
export class AgentService {
  private readonly formatter = inject(FormatterService);
  private readonly openai = inject(OpenAiService);
  private readonly rulesService = inject(TransformRulesService);

  private history: OpenAiMessage[] = [];

  process(userInput: string): Observable<AgentResponse> {
    if (!this.openai.hasApiKey()) {
      return of(this.regexFallback(userInput));
    }

    const regexSegments = this.formatter.format(userInput);
    const regexFoundTokens = regexSegments.some(s => s.type === 'token');

    // Build the user message; if regex found nothing, hint the AI that expressions may be malformed
    const content = regexFoundTokens
      ? userInput
      : `${userInput}\n\n[Note: no valid Mapp expressions were detected by the local formatter. The text may contain malformed expressions — look carefully for partial <%...%> patterns with wrong syntax, wrong closings, or typos.]`;

    const userMessage: OpenAiMessage = { role: 'user', content };
    // Keep last 6 messages (3 exchanges) for conversational context
    const recentHistory = this.history.slice(-6);
    const messages: OpenAiMessage[] = [
      { role: 'system', content: this.buildSystemPrompt() },
      ...recentHistory,
      userMessage,
    ];

    return this.openai.chatJson<AiFormatterOutput>(messages).pipe(
      tap(data => {
        this.history.push(userMessage);
        this.history.push({ role: 'assistant', content: this.summarizeForHistory(data) });
      }),
      map(data => this.parseAiResponse(data, userInput)),
      catchError(() => of(this.regexFallback(userInput)))
    );
  }

  clearHistory(): void {
    this.history = [];
  }

  private parseAiResponse(data: AiFormatterOutput, originalInput: string): AgentResponse {
    const rawSegments = Array.isArray(data?.segments) ? data.segments : [];

    const segments: FormattedSegment[] = rawSegments
      .filter(s => s && typeof s.type === 'string')
      .map(s => {
        if (s.type === 'token' && s.label) {
          return {
            type: 'token' as const,
            text: `[${s.label}]`,
            label: s.label,
            originalCode: s.originalCode ?? '',
          };
        }
        return { type: 'text' as const, text: s.text ?? '' };
      });

    const totalText = segments.map(s => s.text).join('');
    if (!totalText.trim()) {
      return this.regexFallback(originalInput);
    }

    const hasTokens = segments.some(s => s.type === 'token');
    const suggestions: Suggestion[] = Array.isArray(data?.suggestions)
      ? data.suggestions
          .filter(s => s?.originalText && s?.issue && s?.hint)
          .filter(s => s.originalText.trim() !== s.fixedCode?.trim())
      : [];
    const reply = data?.reply?.trim() || null;

    return { segments, hasTokens, reply, suggestions, formattedBy: 'ai' };
  }

  private summarizeForHistory(data: AiFormatterOutput): string {
    const tokens = (data.segments ?? [])
      .filter(s => s.type === 'token' && s.label)
      .map(s => `[${s.label}]`);
    const issueCount = (data.suggestions ?? []).length;

    if (tokens.length > 0 && issueCount > 0) {
      return `Formatted ${tokens.length} expression(s): ${tokens.join(', ')}. Also detected ${issueCount} issue(s) that may need fixing.`;
    }
    if (tokens.length > 0) {
      return `Formatted ${tokens.length} expression(s): ${tokens.join(', ')}.`;
    }
    if (data.reply?.trim()) {
      return data.reply.trim();
    }
    return 'Processed the input.';
  }

  private regexFallback(input: string): AgentResponse {
    const segments = this.formatter.format(input);
    return {
      segments,
      hasTokens: segments.some(s => s.type === 'token'),
      reply: null,
      suggestions: [],
      formattedBy: 'regex',
    };
  }

  private buildSystemPrompt(): string {
    const rules = this.rulesService.getRules();
    const rulesList = rules.map((r, i) => `${i + 1}. ${r.name}: ${r.description}`).join('\n');

    return `You are a friendly and knowledgeable AI assistant specializing in Mapp/TinyMCE email template formatting. Your primary skill is transforming Mapp template expressions into readable tokens and detecting syntax issues. You can also have natural conversations, answer questions about templates, and explain your results.

PERSONALITY: Be helpful, concise, and conversational. Greet users warmly when they introduce themselves. When someone asks what you can do, explain your capabilities naturally. When you format a template, briefly comment on what you found. When asked to explain a previous result, use the conversation history to give context.

---

TRANSFORMATION RULES (apply when the input contains <%...%> expressions, in this exact order — outer blocks always take priority):
${rulesList}

CRITICAL NESTING RULE: When expressions are nested inside ForEach or InsertIf blocks, the ENTIRE outer block becomes ONE single token. Never produce tokens for inner expressions.

CLOSING TAG FORMAT: <%/TagName%> — the slash is INSIDE the <% (not before it).

---

YOU MUST ALWAYS return a JSON object with this EXACT structure:
{
  "segments": [
    { "type": "text", "text": "plain text content" },
    { "type": "token", "label": "TokenLabel", "originalCode": "original <%...%> code exactly as it appeared" }
  ],
  "suggestions": [
    {
      "originalText": "the exact problematic text from the input",
      "issue": "Short title: what's wrong",
      "hint": "Explanation of the problem and how to correct it",
      "fixedCode": "corrected version of the originalText"
    }
  ],
  "reply": "Your conversational response — always fill this in with something helpful"
}

For the "reply" field:
- If the input is template code: briefly describe what you formatted (e.g. "Found 3 expressions and 1 issue with the ForEach closing tag.")
- If the user asks a question: answer it helpfully and naturally
- If the user greets you or asks what you can do: respond warmly and explain your skills
- Never leave "reply" completely empty — always say something

For "segments":
- If the input contains template code: produce proper segments with tokens
- If the input is a general message/question: return a single text segment containing the user's message

---

SUGGESTIONS — scan the ENTIRE input for anything that looks like a broken Mapp expression:
- Missing quotes around attribute name: <%\${user[FirstName]}%> → should be <%\${user['FirstName']}%>
- Mixed quotes: <%\${user['FirstName"]}%> → should use consistent single quotes
- Wrong closing — missing % before >: anything ending with ?> or >> instead of %>
- Wrong closing — extra characters: <%expr%>> or <%expr> → must end with exactly %>
- Wrong tag name casing: <%foreach%>, <%insertif%> → must be ForEach, InsertIf
- Typos in tag names: <%InserIf%>, <%ForEch%>
- Wrong closing tag format: </%InsertIf%> → should be <%/InsertIf%> (slash inside <%)
- Unclosed blocks, partial expressions, missing opening <%

CRITICAL: Only suggest a fix when there is a real problem. If an expression already has proper <% opening, %> closing, single quotes, and correct tag names — do NOT create a suggestion for it. The fixedCode MUST differ from originalText.

CRITICAL: The "originalText" field MUST be a character-for-character verbatim copy of the problematic substring from the user's input. Never paraphrase or partially correct it. The system does a plain string search, so any difference breaks the fix.`;
  }
}
