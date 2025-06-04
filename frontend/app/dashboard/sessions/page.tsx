"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Session, Collaborator, ChatSession } from '@/lib/utils';
import { getSession, getCollaborators, getSessionChatData, disconnectSession } from '@/lib/api';
import Header from '@/components/dashboard/Header';
import StatusBadge from '@/components/dashboard/StatusBadge';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { MessageSquare, BarChart, Users, QrCode, X, Loader2, Send, ArrowLeft } from 'lucide-react';
import Link from 'next/link';


export default function SessionDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = Number(params.id);
  const { user, token } = useAuth();
  const { toast } = useToast();
  const [session, setSession] = useState<Session | null>(null);
  const [conversations, setConversations] = useState<ChatSession[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetchData();
    }
  }, [token, sessionId]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [sessionData, chatData] = await Promise.all([
        getSession(sessionId, token!),
        getSessionChatData(sessionId, token!)
      ]);
      
      setSession(sessionData);
      setConversations(chatData);
      
      if (chatData.length > 0) {
        setSelectedConversation(chatData[0]);
      }
    } catch (error) {
      console.error('Error fetching session data:', error);
      toast({
        variant: 'destructive',
        title: 'Error loading session',
        description: 'Failed to load the session details',
      });
      router.push('/dashboard/sessions');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Session Details" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#25D366]" />
            <p className="mt-2 text-gray-500">Loading session details...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Session Not Found" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-300" />
            <h2 className="mt-2 text-xl font-bold">Session not found</h2>
            <p className="mt-1 text-gray-500">This session may have been deleted</p>
            <Button
              variant="outline"
              className="mt-4"
              asChild
            >
              <Link href="/dashboard/sessions">
                Back to Sessions
              </Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header title="Session Details" />
      <main className="flex-1 p-4 md:p-6">
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="mb-2"
              >
                <Link href="/dashboard/sessions">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Sessions
                </Link>
              </Button>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold">{session.name}</h1>
                <StatusBadge status='active' />
              </div>
              <p className="text-gray-500 mt-1">
                Created {formatDate(session.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {session.is_active && (
                <Button 
                  asChild
                  className="bg-[#25D366] hover:bg-[#128C7E]"
                >
                  <Link href={`/dashboard/sessions/${session.id}/connect`}>
                    <QrCode className="mr-2 h-4 w-4" />
                    Scan QR Code
                  </Link>
                </Button>
              )}
              {session.is_active! && (
                <Button
                  asChild
                  className="bg-[#25D366] hover:bg-[#128C7E]"
                >
                  <Link href={`/dashboard/sessions/${session.id}/connect`}>
                    <QrCode className="mr-2 h-4 w-4" />
                    Connect
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Conversations List */}
          <div className="md:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>Conversations</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {conversations.length > 0 ? (
                    conversations.map((conversation) => (
                      <div
                        key={conversation.conversation_id}
                        className={`p-3 rounded-lg cursor-pointer transition-colors ${
                          selectedConversation?.conversation_id === conversation.conversation_id
                            ? 'bg-[#25D366] text-white'
                            : 'hover:bg-gray-100'
                        }`}
                        onClick={() => setSelectedConversation(conversation)}
                      >
                        <div className="font-medium">{conversation.name}</div>
                        <div className="text-sm truncate">
                          {conversation.messages[conversation.messages.length - 1]?.message || 'No messages'}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-4 text-gray-500">
                      No conversations yet
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Chat Display */}
          <div className="md:col-span-2">
            <Card className="h-full">
              <CardHeader>
                <CardTitle>
                  {selectedConversation ? selectedConversation.name : 'Select a conversation'}
                </CardTitle>
                {selectedConversation && (
                  <p className="text-sm text-gray-500">{selectedConversation.last_message_time}</p>
                )}
              </CardHeader>
              <CardContent>
                {selectedConversation ? (
                  <div className="space-y-4">
                    {selectedConversation.messages.map((message) => (
                      <div
                        // key={message.id}
                        className={`flex ${
                          message.sender === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <div
                          className={`max-w-[70%] rounded-lg p-3 ${
                            message.sender === 'user'
                              ? 'bg-[#25D366] text-white'
                              : 'bg-gray-100'
                          }`}
                        >
                          <div className="text-sm">{message.message}</div>
                          <div className="text-xs mt-1 opacity-70">
                            {message.timestamp}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-64 text-gray-500">
                    Select a conversation to view messages
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}