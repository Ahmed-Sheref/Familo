export function Brand({ compact = false }: { compact?: boolean; })
{
    return (
        <span className={`familo-brand ${compact ? 'compact' : ''}`} dir='ltr'>
            <img src='/familo-logo.png' width='196' height='76' alt='FAMILO' />
        </span>
    );
}
