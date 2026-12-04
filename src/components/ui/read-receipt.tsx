export function ReadReceipt({ className, read = true }: { className: string; read?: boolean }) {
  return (
    <svg
      className={className}
      width="16"
      height="14"
      viewBox="0 0 20 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      data-status={read ? 'read' : 'sent'}
      aria-label={read ? 'Просмотрено' : 'Отправлено'}
    >
      <path d={read ? 'M2 8.5 5.5 12 13 4.5M8.5 10.5 10 12l7.5-7.5' : 'm4.5 8.5 3.5 3.5 7.5-7.5'} />
    </svg>
  )
}
