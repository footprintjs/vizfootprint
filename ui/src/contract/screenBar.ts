/** Only the aggregate and the outline the chart drew. No source cells or row ids. */
export interface ScreenBar {
  readonly label: string;
  readonly measure: number;
  readonly outline: 'selected' | 'excluded' | 'none';
}
