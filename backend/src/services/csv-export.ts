export function csv(rows: Record<string, unknown>[])
{
    if (!rows.length)
    {
        return '\uFEFFلا توجد بيانات\r\n';
    }
    const keys = Object.keys(rows[0]!);
    const escape = (value: unknown) =>
    {
        let s = value == null ? '' : String(value);
        if (/^[=+\-@\t\r]/.test(s))
        {
            s = `'${s}`;
        }
        return `"${s.replace(/"/g, '""')}"`;
    };
    return (
        '\uFEFF'
        + [
            keys.map(escape).join(','),
            ...rows.map((row) => keys.map((k) => escape(row[k])).join(',')),
        ].join('\r\n')
    );
}
