import {
  ChangeDetectionStrategy,
  Component,
  inject,
  Input,
  OnChanges,
  signal,
  SimpleChanges,
} from '@angular/core';
import { FormattedSegment } from '../../models/formatted-segment.model';
import { FormatterService } from '../../services/formatter.service';
import { CodeChangedEvent, TokenChipComponent } from '../token-chip/token-chip.component';

@Component({
  selector: 'app-formatted-output',
  imports: [TokenChipComponent],
  templateUrl: './formatted-output.component.html',
  styleUrl: './formatted-output.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormattedOutputComponent implements OnChanges {
  private readonly formatter = inject(FormatterService);

  @Input({ required: true }) rawText = '';
  protected readonly segments = signal<FormattedSegment[]>([]);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['rawText']) {
      this.segments.set(this.formatter.format(this.rawText));
    }
  }

  onCodeChanged(event: CodeChangedEvent): void {
    const current = this.segments();
    const newText = current
      .map((s, i) =>
        i === event.index ? event.newCode : (s.type === 'text' ? s.text : (s.originalCode ?? ''))
      )
      .join('');
    this.segments.set(this.formatter.format(newText));
  }
}
