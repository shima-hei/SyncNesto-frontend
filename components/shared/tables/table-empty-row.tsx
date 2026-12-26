import { TableCell, TableRow } from "@/components/ui/table";

type TableEmptyRowProps = {
  colSpan: number;
  message: string;
};

export function TableEmptyRow({ colSpan, message }: TableEmptyRowProps) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="h-24 px-0 text-center whitespace-normal text-muted-foreground"
      >
        <div className="sticky start-0 w-[min(100%,100cqw)] px-3 wrap-anywhere">
          {message}
        </div>
      </TableCell>
    </TableRow>
  );
}
