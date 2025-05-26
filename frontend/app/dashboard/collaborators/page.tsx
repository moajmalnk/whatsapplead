'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Session, Collaborator } from '@/lib/utils';
import { getCollaborators, getSessions, inviteCollaborator, removeCollaborator, assignSession } from '@/lib/api';
import Header from '@/components/dashboard/Header';
import CollaboratorItem from '@/components/dashboard/CollaboratorItem';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Users, Plus, Loader2, Send, Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function CollaboratorsPage() {
  const { user, token } = useAuth();
  const { toast } = useToast();
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [removeCollaboratorId, setRemoveCollaboratorId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (token && user?.role === 'owner') {
      fetchData();
    }
  }, [token, user]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [collaboratorsData, sessionsData] = await Promise.all([
        getCollaborators(token!),
        getSessions(token!)
      ]);
      setCollaborators(collaboratorsData);
      setSessions(sessionsData);
    } catch (error) {
      console.error('Error fetching collaborators:', error);
      toast({
        variant: 'destructive',
        title: 'Error loading collaborators',
        description: 'Failed to load your collaborators',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInvite = async () => {
    if (!inviteEmail.trim()) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Email address is required',
      });
      return;
    }

    setIsInviting(true);
    try {
      // If no session is selected, just invite without assigning
      await inviteCollaborator(inviteEmail.trim(), '', token!);
      toast({
        title: 'Invitation sent',
        description: `Successfully invited ${inviteEmail}`,
      });
      setInviteEmail('');
      setOpenDialog(false);
      fetchData(); // Refresh data
    } catch (error) {
      console.error('Error inviting collaborator:', error);
      toast({
        variant: 'destructive',
        title: 'Error sending invitation',
        description: 'Failed to invite the collaborator',
      });
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveCollaborator = async (id: string) => {
    try {
      await removeCollaborator(id, token!);
      setCollaborators(collaborators.filter(c => c.id !== id));
      toast({
        title: 'Collaborator removed',
        description: 'The collaborator has been removed successfully',
      });
    } catch (error) {
      console.error('Error removing collaborator:', error);
      toast({
        variant: 'destructive',
        title: 'Error removing collaborator',
        description: 'Failed to remove the collaborator',
      });
    } finally {
      setRemoveCollaboratorId(null);
    }
  };

  const handleAssignSession = async (collaboratorId: string, sessionId: string) => {
    try {
      await assignSession(collaboratorId, sessionId, token!);
      
      // Update local state for immediate UI update
      setCollaborators(prev => prev.map(c => 
        c.id === collaboratorId ? { ...c, session_id: sessionId || undefined } : c
      ));
      
      toast({
        title: 'Session assigned',
        description: sessionId 
          ? 'Session assigned to collaborator successfully' 
          : 'Session unassigned from collaborator',
      });
    } catch (error) {
      console.error('Error assigning session:', error);
      toast({
        variant: 'destructive',
        title: 'Error assigning session',
        description: 'Failed to assign the session to the collaborator',
      });
    }
  };

  const filteredCollaborators = collaborators.filter(collaborator => 
    collaborator.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (user?.role !== 'owner') {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Unauthorized" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <Users className="mx-auto h-12 w-12 text-gray-300" />
            <h2 className="mt-2 text-xl font-bold">Access Denied</h2>
            <p className="mt-1 text-gray-500">
              Only owners can access the collaborator management page
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header title="Collaborators" />
      <main className="flex-1 p-4 md:p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search collaborators..."
              className="pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          
          <Dialog open={openDialog} onOpenChange={setOpenDialog}>
            <DialogTrigger asChild>
              <Button className="bg-[#25D366] hover:bg-[#128C7E]">
                <Plus className="mr-2 h-4 w-4" />
                Invite Collaborator
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite a collaborator</DialogTitle>
                <DialogDescription>
                  Send an invitation email to collaborate on WhatsApp sessions
                </DialogDescription>
              </DialogHeader>
              <div className="py-4">
                <Label htmlFor="email">Email Address</Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    id="email"
                    placeholder="colleague@example.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button 
                  variant="outline" 
                  onClick={() => setOpenDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  className="bg-[#25D366] hover:bg-[#128C7E]"
                  onClick={handleInvite}
                  disabled={isInviting || !inviteEmail.trim()}
                >
                  {isInviting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Inviting...
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Send Invitation
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between gap-4 p-4 border rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-200 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-4 w-40 bg-gray-200 rounded animate-pulse" />
                    <div className="h-3 w-24 bg-gray-200 rounded animate-pulse" />
                  </div>
                </div>
                <div className="h-8 w-28 bg-gray-200 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredCollaborators.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>All Collaborators</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {filteredCollaborators.map((collaborator) => (
                  <CollaboratorItem
                    key={collaborator.id}
                    collaborator={collaborator}
                    sessions={sessions}
                    onAssign={handleAssignSession}
                    onRemove={(id) => setRemoveCollaboratorId(id)}
                    isOwner={true}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="h-12 w-12 text-gray-300 mb-4" />
            {searchQuery ? (
              <>
                <h3 className="text-lg font-medium mb-1">No collaborators found</h3>
                <p className="text-gray-500">
                  No collaborators match your search query
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium mb-1">No collaborators yet</h3>
                <p className="text-gray-500">
                  Invite collaborators to help manage your WhatsApp sessions
                </p>
                <Button 
                  onClick={() => setOpenDialog(true)}
                  className="mt-4 bg-[#25D366] hover:bg-[#128C7E]"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Invite Collaborator
                </Button>
              </>
            )}
          </div>
        )}
      </main>

      <AlertDialog open={!!removeCollaboratorId} onOpenChange={() => setRemoveCollaboratorId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the collaborator's access to all sessions.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={() => removeCollaboratorId && handleRemoveCollaborator(removeCollaboratorId)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}