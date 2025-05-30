
'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getSessions, getSessionChatData } from '@/lib/api';
import { ChatSession } from '@/lib/utils';
import Header from '@/components/dashboard/Header';
import { Loader2, MessageSquare } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface SessionChatsClientProps {
  sessionId: number;
}

export default function SessionChatsClient({ sessionId }: SessionChatsClientProps) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetchChatSessions();
    }
  }, [token]);

  const fetchChatSessions = async () => {
    setIsLoading(true);
    try {
      const data = await getSessionChatData(Number(sessionId), token!);
      setChatSessions(data);
      if (data.length > 0) {
        setActiveSession(data[0]); // default to first session
      }
    } catch (error) {
      console.error('Failed to fetch chat sessions:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Unable to load chat data.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#25D366]" />
            <p className="mt-2 text-gray-500">Loading chats...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!chatSessions.length) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-300" />
            <h2 className="mt-2 text-xl font-bold">No chat sessions found</h2>
            <p className="mt-1 text-gray-500">Start a session to see chat data.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header title="Chat Sessions" />
      <main className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-1/4 bg-gray-100 p-4 overflow-y-auto border-r">
          <h3 className="text-lg font-semibold mb-4">Conversations</h3>
          <div className="space-y-2">
            {chatSessions.map((session) => (
              <div
                key={session.conversation_id}
                className={`cursor-pointer rounded-lg p-3 shadow-sm border ${
                  activeSession?.conversation_id === session.conversation_id
                    ? 'bg-green-100 border-green-500'
                    : 'bg-white hover:bg-gray-50'
                }`}
                onClick={() => setActiveSession(session)}
              >
                <h4 className="font-medium">{session.name}</h4>
                <p className="text-sm text-gray-500 truncate">
                  {session.last_message_time}
                </p>
              </div>
            ))}
          </div>
        </aside>

        {/* Chat area */}
        <section className="flex-1 p-6 overflow-y-auto">
          {activeSession ? (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold">{activeSession.name}</h2>
                <p className="text-gray-500">{activeSession.last_message_time}</p>
              </div>

              <div className="space-y-4">
                {activeSession.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.sender === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-xs rounded-lg p-3 text-sm ${
                        msg.sender === 'user'
                          ? 'bg-green-100 text-right'
                          : 'bg-gray-100 text-left'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <p className="text-[10px] text-gray-500 mt-1">
                        {msg.timestamp}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center text-gray-500">
              <p>Select a conversation to view messages.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}