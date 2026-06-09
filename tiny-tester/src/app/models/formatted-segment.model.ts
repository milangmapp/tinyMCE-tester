export type SegmentType = 'text' | 'token';

export interface FormattedSegment {
  type: SegmentType;
  text: string;
  label?: string;
  originalCode?: string;
}
