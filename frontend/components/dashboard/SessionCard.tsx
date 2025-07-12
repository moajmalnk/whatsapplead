import Link from 'next/link';
import { useState } from 'react';
import { Session } from '@/lib/utils';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/dashboard/StatusBadge';
const { getQRCode, getSessionStatus, createSession } = require('@/lib/api');
import { QrCode, MessageSquare, MoreVertical, Loader2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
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
  const status = session.status;
  const [loading, setLoading] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);

  const handleQrCodeClick = async (session_id: number |null) => {
    setShowQrModal(true);
    setQrCode(null); // Reset QR code to show loading state
    
    try {
      const session = await createSession(token!,session_id);
      await new Promise((resolve) => setTimeout(resolve, 12000));

      let qrResponse;
      let attempts = 0;
      const maxAttempts = 3;

      // Retry logic for QR code fetching
      while (attempts < maxAttempts) {
        try {
          qrResponse = await getQRCode(session.id, token!);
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
          if (isConnected === 'connected') {
            setShowQrModal(false);
            // You might want to call a callback to refresh the parent component
            if (onConnect) {
              onConnect(session.id);
            }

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
    }
  };

  return (
    <>
      <Card className="overflow-hidden transition-all hover:shadow-md">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl">{session.user?.full_name}</CardTitle>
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
                    <Link href={`/dashboard/sessions/${session.id}?name=${encodeURIComponent(session.user?.full_name)}`}>
                      View Details
                    </Link>
                  </DropdownMenuItem>
                  {session.status !== 'connected' && (
                    <DropdownMenuItem
                      // onClick={() => onConnect && onConnect(session.id)}
                    >
                      Connect
                    </DropdownMenuItem>
                  )}
                  {session.status === 'connected' && (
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
          </div>
          <div className="text-sm text-gray-500">
            <p className="flex items-center gap-1">
              <MessageSquare className="h-4 w-4" />
              Created by: {session.user?.full_name}
            </p>
          </div>
        </CardContent>
        <CardFooter className="bg-gray-50 p-3">
          <div className="flex w-full items-center justify-between">
            {status !== 'connected' ? (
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
                <Link href={`/dashboard/sessions/${session.id}?name=${encodeURIComponent(session.user?.full_name)}`}>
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