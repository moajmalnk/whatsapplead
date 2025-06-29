'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Session } from '@/lib/utils';
import {
  getSessions,
  createSession,
  deleteSession,
  connectSession,
  disconnectSession,
  getQRCode,
  getSessionStatus,
} from '@/lib/api';
import Header from '@/components/dashboard/Header';
import SessionCard from '@/components/dashboard/SessionCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { MessageSquare, Plus, Search, Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function SessionsPage() {
  const { user, token } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteSessionId, setDeleteSessionId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (token) {
      fetchSessions();
    }
  }, [token]);

  const fetchSessions = async () => {
    setIsLoading(true);
    try {
      const data = await getSessions(token!);
      setSessions(data);
    } catch (error) {
      console.error('Error fetching sessions:', error);
      toast({
        variant: 'destructive',
        title: 'Error loading sessions',
        description: 'Failed to load your WhatsApp sessions',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateSession = async () => {
    if (user?.role === 'collaborator' && sessions.length > 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Collaborators can only create one session',
      });
      return;
    }
  
    setIsCreating(true);
  
    try {
      const session = await createSession(token!);
  
      // Wait 5 seconds before first status check
      await new Promise((resolve) => setTimeout(resolve, 5000));
  
      // Poll session status and handle QR code generation
      const pollSessionStatus = async () => {
        let statusAttempts = 0;
        const maxStatusAttempts = 3;
  
        while (statusAttempts < maxStatusAttempts) {
          try {
            const status = await getSessionStatus(session.id, token!);
            console.log(`Session status: ${status}`);
  
            if (status === 'qr_generated') {
              try {
                const qrResponse = await getQRCode(session.id, token!);
                setQrCode(qrResponse ?? null);
                setShowQrModal(true);
                
                toast({
                  title: 'Session created',
                  description: 'Scan the QR code to connect your WhatsApp',
                });
              } catch (qrError) {
                console.error('Error fetching QR code:', qrError);
                toast({
                  variant: 'destructive',
                  title: 'Error',
                  description: 'Failed to fetch QR code',
                });
              }
              break; // Exit status polling loop
            } else if (status === 'connected') {
              setShowQrModal(false);
              toast({
                title: 'Connected',
                description: 'WhatsApp session connected successfully',
              });
              break; // Exit status polling loop
            } else if (status === 'auth_failed') {
              setShowQrModal(false);
              toast({
                variant: 'destructive',
                title: 'Authentication Failed',
                description: 'WhatsApp authentication failed. Please try again.',
              });
              break; // Exit status polling loop
            } else if (status === 'initializing') {
              // Continue polling for initializing status
              statusAttempts++;
              if (statusAttempts < maxStatusAttempts) {
                await new Promise((resolve) => setTimeout(resolve, 10000)); 
              }
            }
          } catch (err) {
            statusAttempts++;
            console.warn(`Status check attempt ${statusAttempts} failed:`, err);
            
            if (statusAttempts < maxStatusAttempts) {
              await new Promise((resolve) => setTimeout(resolve, 10000)); 
            } else {
              throw new Error('Failed to check session status after 3 attempts');
            }
          }
        }
  
        // If we've exhausted all attempts and still initializing, show error
        if (statusAttempts >= maxStatusAttempts) {
          toast({
            variant: 'destructive',
            title: 'Session Timeout',
            description: 'Session is taking too long to initialize. Please try again.',
          });
        }
      };
  
      // Start continuous monitoring for status changes after QR is shown
      const monitorSessionStatus = async () => {
        try {
          const status = await getSessionStatus(session.id, token!);
          
          if (status === 'connected') {
            setShowQrModal(false);
            toast({
              title: 'Connected',
              description: 'WhatsApp session connected successfully',
            });
          } else if (status === 'auth_failed') {
            setShowQrModal(false);
            toast({
              variant: 'destructive',
              title: 'Authentication Failed',
              description: 'WhatsApp authentication failed. Please try again.',
            });
          } else if (status === 'qr_generated') {
            // Continue monitoring if QR is still active
            setTimeout(monitorSessionStatus, 5000);
          }
        } catch (err) {
          console.error('Error monitoring session status:', err);
          // Continue monitoring even on error
          setTimeout(monitorSessionStatus, 5000);
        }
      };
  
      // Start initial status polling
      await pollSessionStatus();
      
      // Start continuous monitoring after initial polling
      monitorSessionStatus();
  
      setSessions((prev) => [...prev, session]);
  
    } catch (error) {
      console.error('Error creating session:', error);
      toast({
        variant: 'destructive',
        title: 'Error creating session',
        description: 'Failed to create a new session',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteSession = async (id: number) => {
    try {
      await deleteSession(id, token!);
      setSessions(sessions.filter((session) => session.id !== id));
      toast({
        title: 'Session deleted',
        description: 'The session has been deleted successfully',
      });
    } catch (error) {
      console.error('Error deleting session:', error);
      toast({
        variant: 'destructive',
        title: 'Error deleting session',
        description: 'Failed to delete the session',
      });
    } finally {
      setDeleteSessionId(null);
    }
  };

  const handleConnectSession = async (id: number) => {
    try {
      await connectSession(id, token!);
      fetchSessions();
      toast({
        title: 'Connecting session',
        description: 'Please scan the QR code to connect',
      });
    } catch (error) {
      console.error('Error connecting session:', error);
      toast({
        variant: 'destructive',
        title: 'Error connecting session',
        description: 'Failed to start the connection process',
      });
    }
  };

  const handleDisconnectSession = async (id: number) => {
    try {
      await disconnectSession(id, token!);
      fetchSessions();
      toast({
        title: 'Session disconnected',
        description: 'The WhatsApp session has been disconnected',
      });
    } catch (error) {
      console.error('Error disconnecting session:', error);
      toast({
        variant: 'destructive',
        title: 'Error disconnecting session',
        description: 'Failed to disconnect the session',
      });
    }
  };

  const filteredSessions = sessions.filter((session) =>
    session.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const canCreateSession = user?.role === 'collaborator' && sessions.length === 0;

  return (
    <div className="flex min-h-screen flex-col">
      <Header title="WhatsApp Sessions" />
      <main className="flex-1 p-4 md:p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search sessions..."
              className="pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {canCreateSession && (
            <Button
              onClick={handleCreateSession}
              className="bg-[#25D366] hover:bg-[#128C7E]"
              disabled={isCreating}
            >
              {isCreating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" />
                  Create Session
                </>
              )}
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="border rounded-lg overflow-hidden">
                <div className="p-4">
                  <div className="h-5 w-24 animate-pulse rounded bg-gray-200" />
                  <div className="mt-2 h-4 w-16 animate-pulse rounded bg-gray-200" />
                  <div className="mt-4 space-y-2">
                    <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200" />
                  </div>
                </div>
                <div className="h-10 bg-gray-50" />
              </div>
            ))}
          </div>
        ) : filteredSessions.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredSessions.map((session) => (
              <div key={session.id}>
                <SessionCard
                  session={session}
                  onDelete={user?.role === 'collaborator' ? (id) => setDeleteSessionId(id) : undefined}
                  onConnect={handleConnectSession}
                  onDisconnect={handleDisconnectSession}
                  isOwner={user?.role === 'owner'}
                  token={token}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <MessageSquare className="h-12 w-12 text-gray-300 mb-4" />
            {searchQuery ? (
              <>
                <h3 className="text-lg font-medium mb-1">No sessions found</h3>
                <p className="text-gray-500">No sessions match your search query</p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium mb-1">No sessions available</h3>
                <p className="text-gray-500">
                  {user?.role === 'collaborator'
                    ? 'Create your WhatsApp session to get started'
                    : 'No collaborator sessions available yet'}
                </p>
                {canCreateSession && (
                  <Button
                    onClick={handleCreateSession}
                    className="mt-4 bg-[#25D366] hover:bg-[#128C7E]"
                    disabled={isCreating}
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Plus className="mr-2 h-4 w-4" />
                        Create Session
                      </>
                    )}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      <AlertDialog open={!!deleteSessionId} onOpenChange={() => setDeleteSessionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the session and all its data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={() => deleteSessionId && handleDeleteSession(deleteSessionId)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* QR Code Modal */}
      <AlertDialog open={showQrModal} onOpenChange={setShowQrModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Scan QR Code</AlertDialogTitle>
            <AlertDialogDescription>
              Open WhatsApp on your phone and scan this QR code to connect your session.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex justify-center">
            {qrCode ? (
              <img src={qrCode} alt="QR Code" className="max-w-full h-auto" />
            ) : (
              <p>Loading QR Code...</p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
