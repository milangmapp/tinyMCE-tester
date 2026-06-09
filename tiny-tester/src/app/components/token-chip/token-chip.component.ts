import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface CodeChangedEvent {
  index: number;
  oldCode: string;
  newCode: string;
}

@Component({
  selector: 'app-token-chip',
  templateUrl: './token-chip.component.html',
  styleUrl: './token-chip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: inline-flex; align-items: center; vertical-align: middle;' },
})
export class TokenChipComponent {
  readonly label = input.required<string>();
  readonly originalCode = input.required<string>();
  readonly segmentIndex = input<number>(0);

  readonly codeChanged = output<CodeChangedEvent>();

  protected readonly isEditing = signal(false);
  protected readonly editValue = signal('');

  private readonly editInputRef = viewChild<ElementRef<HTMLTextAreaElement>>('editInput');

  onDblClick(): void {
    this.editValue.set(this.originalCode());
    this.isEditing.set(true);
    setTimeout(() => {
      const el = this.editInputRef()?.nativeElement;
      if (el) {
        this.autoResize(el);
        el.focus();
        el.select();
      }
    }, 0);
  }

  onEditInput(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    this.editValue.set(el.value);
    this.autoResize(el);
  }

  onBlur(): void {
    this.commit();
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.commit();
    } else if (event.key === 'Escape') {
      this.isEditing.set(false);
    }
  }

  private commit(): void {
    const newCode = this.editValue().trim();
    if (newCode && newCode !== this.originalCode()) {
      this.codeChanged.emit({
        index: this.segmentIndex(),
        oldCode: this.originalCode(),
        newCode,
      });
    }
    this.isEditing.set(false);
  }

  private autoResize(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
}
