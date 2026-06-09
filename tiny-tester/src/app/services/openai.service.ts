import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, map, Observable, throwError } from 'rxjs';

export interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAiResponse {
  choices: Array<{ message: { content: string } }>;
}

interface OpenAiErrorResponse {
  error?: { message?: string };
}

@Injectable({ providedIn: 'root' })
export class OpenAiService {
  private readonly http = inject(HttpClient);
  private readonly API_URL = 'https://api.openai.com/v1/chat/completions';
  private readonly KEY_STORAGE = 'mapp_tester_openai_key';

  getApiKey(): string | null {
    return localStorage.getItem(this.KEY_STORAGE);
  }

  setApiKey(key: string): void {
    localStorage.setItem(this.KEY_STORAGE, key.trim());
  }

  clearApiKey(): void {
    localStorage.removeItem(this.KEY_STORAGE);
  }

  hasApiKey(): boolean {
    return !!this.getApiKey();
  }

  chat(messages: OpenAiMessage[], model = 'gpt-4o-mini'): Observable<string> {
    return this.request<string>(messages, model, undefined, r => r.choices[0].message.content);
  }

  chatJson<T>(messages: OpenAiMessage[], model = 'gpt-4o-mini'): Observable<T> {
    return this.request<T>(
      messages,
      model,
      { type: 'json_object' },
      r => JSON.parse(r.choices[0].message.content) as T
    );
  }

  private request<T>(
    messages: OpenAiMessage[],
    model: string,
    responseFormat: { type: string } | undefined,
    extract: (r: OpenAiResponse) => T
  ): Observable<T> {
    const key = this.getApiKey();
    if (!key) return throwError(() => new Error('API key not configured'));

    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`,
    });

    const body: Record<string, unknown> = { model, messages, temperature: 0.1, max_tokens: 2000 };
    if (responseFormat) body['response_format'] = responseFormat;

    return this.http.post<OpenAiResponse>(this.API_URL, body, { headers }).pipe(
      map(extract),
      catchError(e => {
        const msg = (e.error as OpenAiErrorResponse | undefined)?.error?.message ?? 'OpenAI request failed';
        return throwError(() => new Error(msg));
      })
    );
  }
}
