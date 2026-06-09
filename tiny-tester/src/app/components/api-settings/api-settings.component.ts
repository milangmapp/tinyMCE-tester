import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { OpenAiService } from '../../services/openai.service';

@Component({
  selector: 'app-api-settings',
  templateUrl: './api-settings.component.html',
  styleUrl: './api-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiSettingsComponent {
  private readonly openai = inject(OpenAiService);

  readonly closed = output<void>();

  protected readonly apiKey = signal(this.openai.getApiKey() ?? '');
  protected readonly showKey = signal(false);
  protected readonly saved = signal(false);

  get hasKey(): boolean {
    return this.openai.hasApiKey();
  }

  save(): void {
    const key = this.apiKey().trim();
    if (key) {
      this.openai.setApiKey(key);
      this.saved.set(true);
      setTimeout(() => this.saved.set(false), 2000);
    }
  }

  clear(): void {
    this.openai.clearApiKey();
    this.apiKey.set('');
  }

  close(): void {
    this.closed.emit();
  }
}
