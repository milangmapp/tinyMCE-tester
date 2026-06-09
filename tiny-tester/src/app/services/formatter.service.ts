import { inject, Injectable } from '@angular/core';
import { FormattedSegment } from '../models/formatted-segment.model';
import { TransformRulesService } from './transform-rules.service';

interface MatchEntry {
  start: number;
  end: number;
  originalCode: string;
  label: string;
}

@Injectable({ providedIn: 'root' })
export class FormatterService {
  private readonly rulesService = inject(TransformRulesService);

  format(input: string): FormattedSegment[] {
    if (!input) return [];

    const rules = this.rulesService.getRules();
    const matches: MatchEntry[] = [];

    for (const rule of rules) {
      const regex = new RegExp(rule.pattern.source, 'g');
      let match: RegExpExecArray | null;

      while ((match = regex.exec(input)) !== null) {
        const start = match.index;
        const end = start + match[0].length;

        const overlaps = matches.some(m => start < m.end && end > m.start);
        if (overlaps) continue;

        const captureGroups = match.slice(1);
        matches.push({
          start,
          end,
          originalCode: match[0],
          label: rule.getLabel(match[0], ...captureGroups),
        });
      }
    }

    matches.sort((a, b) => a.start - b.start);

    const segments: FormattedSegment[] = [];
    let cursor = 0;

    for (const m of matches) {
      if (m.start > cursor) {
        segments.push({ type: 'text', text: input.slice(cursor, m.start) });
      }
      segments.push({
        type: 'token',
        text: `[${m.label}]`,
        label: m.label,
        originalCode: m.originalCode,
      });
      cursor = m.end;
    }

    if (cursor < input.length) {
      segments.push({ type: 'text', text: input.slice(cursor) });
    }

    return segments;
  }
}
