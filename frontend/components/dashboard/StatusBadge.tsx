import { cn, getStatusColor } from '@/lib/utils';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export default function StatusBadge({ status, className }: StatusBadgeProps) {
  const statusColor = getStatusColor(status);
  
  return (
    <div className={cn(
      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
      statusColor === 'bg-green-500' ? 'bg-green-100 text-green-800' : '',
      statusColor === 'bg-red-500' ? 'bg-red-100 text-red-800' : '',
      statusColor === 'bg-yellow-500' ? 'bg-yellow-100 text-yellow-800' : '',
      statusColor === 'bg-blue-500' ? 'bg-blue-100 text-blue-800' : '',
      statusColor === 'bg-gray-500' ? 'bg-gray-100 text-gray-800' : '',
      className
    )}>
      <span className={cn(
        'mr-1 h-2 w-2 rounded-full',
        statusColor
      )} />
      <span className="capitalize">{status}</span>
    </div>
  );
}