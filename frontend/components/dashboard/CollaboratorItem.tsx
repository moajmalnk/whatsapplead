import { Collaborator, Session } from '@/lib/utils';
import StatusBadge from '@/components/dashboard/StatusBadge';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { User, Trash2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface CollaboratorItemProps {
  collaborator: Collaborator;
  sessions?: Session[];
  onAssign?: (collaboratorId: string, sessionId: string) => void;
  onRemove?: (id: string) => void;
  isOwner?: boolean;
}

export default function CollaboratorItem({
  collaborator,
  sessions = [],
  onAssign,
  onRemove,
  isOwner = false,
}: CollaboratorItemProps) {
  const availableSessions = sessions.filter(
    (session) => !session.collaborator_id || session.collaborator_id === collaborator.id
  );

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b py-4 last:border-0">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100">
          <User className="h-5 w-5 text-gray-600" />
        </div>
        <div>
          <div className="font-medium">{collaborator.email}</div>
          <div className="flex items-center gap-2 mt-1">
            <StatusBadge status={collaborator.status} />
            <span className="text-xs text-gray-500">
              Added {formatDate(collaborator.created_at)}
            </span>
          </div>
        </div>
      </div>
      
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full sm:w-auto">
        {isOwner && (
          <>
            <Select
              value={collaborator.session_id}
              onValueChange={(value) => onAssign && onAssign(collaborator.id, value)}
              disabled={availableSessions.length === 0}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Assign Session" />
              </SelectTrigger>
              <SelectContent>
                {collaborator.session_id && (
                  <SelectItem value="">Unassign</SelectItem>
                )}
                {availableSessions.map((session) => (
                  <SelectItem key={session.id} value={session.id}>
                    {session.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <Button
              variant="outline"
              size="icon"
              className="text-red-500 hover:text-red-600 hover:bg-red-50"
              onClick={() => onRemove && onRemove(collaborator.id)}
            >
              <Trash2 className="h-4 w-4" />
              <span className="sr-only">Remove</span>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}