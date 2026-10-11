import { useTranslations } from 'next-intl';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

/**
 * The table twin every chart carries (docs/06-PAGINAS-E-UX.md: "todo
 * gráfico com alternativa textual acessível"). Collapsed by default; the
 * cells arrive already formatted.
 */
export function DataTable({
  columns,
  rows,
  className,
  numericFrom = 1,
}: {
  columns: string[];
  rows: string[][];
  className?: string;
  /** Columns from this index on are right-aligned numbers. */
  numericFrom?: number;
}) {
  const t = useTranslations('common');
  return (
    <details className={cn('group mt-3 text-sm', className)}>
      <summary className="cursor-pointer text-xs text-muted-foreground underline-offset-4 select-none hover:text-foreground hover:underline">
        {t('showTable')}
      </summary>
      <div className="mt-3 max-h-80 overflow-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column, i) => (
                <TableHead key={column} className={cn(i >= numericFrom && 'text-right')}>
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, r) => (
              <TableRow key={r}>
                {row.map((cell, i) => (
                  <TableCell key={i} className={cn(i >= numericFrom && 'text-right font-mono tabular')}>
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
