import { observeDrawnRows, type DrawnRows } from '../../contract/drawnRows.js';
import type { ChartExportRecord } from '../provenance.js';
import { chartCsv } from './file.js';

/** The host authorizes this cut of rows and both columns for one recipient and source edition. */
export interface ChartCsvAccess {
  readonly table: string;
  readonly version: string;
  /** The grant under which the host obtained these rows and fields. */
  readonly grant: symbol;
  /** A stable symbol while this disclosure is allowed. Issue a new symbol on every authority change. */
  currentGrant(): symbol | undefined;
}

export const csvUnavailable = () => new Error('Chart CSV requires a current row grant and a supported scatter projection.');

export function admitCsv(access: ChartCsvAccess | undefined, basis: Pick<ChartExportRecord, 'sources'>) {
  if (!access) return undefined;
  const { table, version, grant, currentGrant } = access;
  if (!table || !version || !Object.hasOwn(basis.sources, table) || basis.sources[table] !== version) return undefined;
  const current = () => {
    try { return currentGrant.call(access); } catch { return undefined; }
  };
  if (typeof grant !== 'symbol' || current() !== grant) return undefined;
  let active = true;
  const authorized = () => {
    // A nested host notification can retire this grant while current() is answering.
    if (active && current() !== grant) active = false;
    return active;
  };
  let readRows: (() => DrawnRows | undefined) | undefined;
  return {
    observe<T>(element: Element, push: () => T) {
      return observeDrawnRows(element, read => { readRows = read; }, push);
    },
    writer(record: () => ChartExportRecord) {
      const rows = authorized() ? readRows?.() : undefined;
      if (!rows) return undefined;
      return () => {
        if (!authorized()) throw csvUnavailable();
        const file = chartCsv(rows, table, record());
        if (!authorized()) throw csvUnavailable();
        return file;
      };
    },
  };
}
