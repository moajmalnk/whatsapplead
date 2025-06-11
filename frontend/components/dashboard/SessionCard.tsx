import Link from 'next/link';
import { useState } from 'react';
import { Session } from '@/lib/utils';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { buildSessionUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/dashboard/StatusBadge';
import { formatDate } from '@/lib/utils';
import { QrCode, MessageSquare, MoreVertical, Loader2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SessionCardProps {
  session: Session;
  onDelete?: (id: number) => void;
  onConnect?: (id: number) => void;
  onDisconnect?: (id: number) => void;
  isOwner?: boolean;
  token: string | null;
}

export default function SessionCard({
  session,
  onDelete,
  onConnect,
  onDisconnect,
  isOwner = false,
  token = ''
}: SessionCardProps) {
  const status = session.is_active ? 'active' : 'inactive';
  const [loading, setLoading] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);

  const handleViewDetails = async (token: string | null) => {
    try {
      setLoading(true);
      const url = buildSessionUrl(session.id, session.name, token!);

      const response = await fetch(url);
      if (!response.ok) throw new Error(`Error: ${response.status}`);

      const data = await response.json();
      alert(JSON.stringify(data, null, 2));  // You can replace alert with a nicer toast/notification
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to fetch session details.');
    } finally {
      setLoading(false);
    }
  };

  const handleQrCodeClick = async (session_id: number |null) => {
    setShowQrModal(true);
    setQrCode(null); // Reset QR code to show loading state
    
    try {
      // Import getQRCode and getSessionStatus from your API
      const { getQRCode, getSessionStatus, createSession } = require('@/lib/api');

      const session = await createSession(token!,session_id);
      await new Promise((resolve) => setTimeout(resolve, 12000));

      let qrResponse;
      let attempts = 0;
      const maxAttempts = 3;

      // Retry logic for QR code fetching
      while (attempts < maxAttempts) {
        try {
          qrResponse = await getQRCode(session.id, session.name, token!);
          break; // Success, exit loop
        } catch (err) {
          attempts++;
          console.warn(`QR fetch attempt ${attempts} failed.`);
          if (attempts < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 8000)); // wait 8s before retry
          } else {
            throw new Error('Failed to fetch QR code after 3 attempts');
          }
        }
      }

      setQrCode(qrResponse ?? null);

      // Poll session status until connected
      const pollSessionStatus = async () => {
        try {
          const isConnected = await getSessionStatus(session.id, token!);
          if (isConnected === true) {
            setShowQrModal(false);
            // You might want to call a callback to refresh the parent component
            if (onConnect) {
              onConnect(session.id);
            }
            // If you have access to toast, show success message
            // toast({ title: 'Connected', description: 'WhatsApp session connected successfully' });
          } else {
            setTimeout(pollSessionStatus, 5000); // poll again in 5s
          }
        } catch (err) {
          console.error('Error polling session status:', err);
          setTimeout(pollSessionStatus, 5000); // retry even on failure
        }
      };

      pollSessionStatus();
      
    } catch (error) {
      console.error('Error fetching QR code:', error);
      // You might want to show a toast notification here if available
      // toast({ variant: 'destructive', title: 'Error', description: 'Failed to load QR code' });
    }
  };

  return (
    <>
      <Card className="overflow-hidden transition-all hover:shadow-md">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl">{session.name}</CardTitle>
            {isOwner && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreVertical className="h-4 w-4" />
                    <span className="sr-only">Menu</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    {/* <Link href={buildSessionUrl(session.id, session.name, token!)}> */}
                    <Link href={`/dashboard/sessions/${session.id}`}>
                      View Details
                    </Link>
                  </DropdownMenuItem>
                  {!session.is_active && (
                    <DropdownMenuItem
                      // onClick={() => onConnect && onConnect(session.id)}
                    >
                      Connect
                    </DropdownMenuItem>
                  )}
                  {session.is_active && (
                    <DropdownMenuItem
                      // onClick={() => onDisconnect && onDisconnect(session.id)}
                      className="text-red-500 focus:text-red-500"
                    >
                      Disconnect
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() => onDelete && onDelete(session.id)}
                    className="text-red-500 focus:text-red-500"
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          {!isOwner && (
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
                <span className="sr-only">Menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => onDelete && onDelete(session.id)}
                    className="text-red-500 focus:text-red-500"
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
            
            </DropdownMenu>
          )}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={status} />
            <span className="text-xs text-gray-500">
              {session.user_id ? 'Assigned' : 'Unassigned'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-gray-500">
            <p className="flex items-center gap-1">
              <MessageSquare className="h-4 w-4" />
              Session ID: {session.id.toString().slice(0, 8)}...
            </p>
            <p className="mt-1">Created: {formatDate(session.created_at)}</p>
            {session.updated_at && <p>Last Updated: {formatDate(session.updated_at)}</p>}
            {session.last_connected && <p>Last Connected: {formatDate(session.last_connected)}</p>}
          </div>
        </CardContent>
        <CardFooter className="bg-gray-50 p-3">
          <div className="flex w-full items-center justify-between">
            {status === 'inactive' ? (
              <Button 
              variant="outline" 
              size="sm" 
              className="w-full"
              onClick={() => handleQrCodeClick(session.id)}
            >
              <QrCode className="mr-2 h-4 w-4" />
              Scan QR Code
            </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                asChild
              >
                <Link href={`/dashboard/sessions/${session.id}`}>
                  View Details
                </Link>
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>

      {/* QR Code Modal */}
      <AlertDialog open={showQrModal} onOpenChange={setShowQrModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Scan QR Code</AlertDialogTitle>
            <AlertDialogDescription>
              Open WhatsApp on your phone and scan this QR code to connect your session.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex justify-center py-4">
            {qrCode ? (
              <img src={qrCode} alt="QR Code" className="max-w-full h-auto max-h-64" />
            ) : (
              <div className="flex flex-col items-center">
                <Loader2 className="h-8 w-8 animate-spin text-[#25D366] mb-2" />
                <p>Loading QR Code...</p>
              </div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}