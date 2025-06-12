'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getSessionChatData } from '@/lib/api';
import { ChatSession } from '@/lib/utils';
import Header from '@/components/dashboard/Header';
import { Loader2, MessageSquare, Forward, Clock, Eye, AlertCircle, CheckCircle, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useParams } from 'next/navigation';

// Cache storage (in real environment, replace with localStorage)
const chatCache = new Map<number, ChatSession[]>();

export default function SessionChatsPage() {
  const params = useParams();
  const sessionId = Number(params.id);
  const { token } = useAuth();
  const { toast } = useToast();
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [hasAttemptedLoad, setHasAttemptedLoad] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (token && !hasAttemptedLoad) {
      setHasAttemptedLoad(true);
      // Always show confirmation popup on page load
      setShowConfirmation(true);
    }
  }, [token, hasAttemptedLoad]);

  // Scroll to bottom when activeSession changes or messages update
  useEffect(() => {
    scrollToBottom();
  }, [activeSession, chatSessions]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleConfirmationResponse = async (shouldFetch: boolean) => {
    setShowConfirmation(false);
    
    if (shouldFetch) {
      await fetchChatSessions();
    } else {
      // Check cache again
      const cachedData = chatCache.get(sessionId);
      if (cachedData && cachedData.length > 0) {
        setChatSessions(cachedData);
        setActiveSession(cachedData[0]);
        toast({
          title: 'Loaded from cache',
          description: 'Chat data loaded from local cache.',
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'No cached data',
          description: 'No cached chat data found for this session.',
        });
      }
    }
  };

  const fetchChatSessions = async () => {
    setIsLoading(true);
    try {
      const data = await getSessionChatData(sessionId, token!);
      setChatSessions(data);
      
      // Save to cache
      chatCache.set(sessionId, data);
      
      if (data.length > 0) {
        setActiveSession(data[0]); // default to first session
      }
      
      toast({
        title: 'Success',
        description: 'Chat data loaded and cached successfully.',
      });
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

  const getMessageTypeColor = (messageType: string) => {
    switch (messageType.toLowerCase()) {
      case 'text':
        return 'text-gray-700';
      case 'image':
        return 'text-blue-600';
      case 'video':
        return 'text-purple-600';
      case 'audio':
        return 'text-green-600';
      case 'document':
        return 'text-orange-600';
      default:
        return 'text-gray-700';
    }
  };

  const getMessageTypeIcon = (messageType: string) => {
    switch (messageType.toLowerCase()) {
      case 'image':
        return '📷';
      case 'video':
        return '🎥';
      case 'audio':
        return '🎵';
      case 'document':
        return '📄';
      default:
        return '';
    }
  };

  // Confirmation Modal Component
  const ConfirmationModal = () => (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
        <div className="flex items-center gap-3 mb-4">
          <AlertCircle className="h-6 w-6 text-amber-500" />
          <h3 className="text-lg font-semibold">Load Chat Data</h3>
        </div>
        
        <p className="text-gray-600 mb-6">
          Do you want to fetch the latest chat data from the server? 
          {chatCache.get(sessionId) && chatCache.get(sessionId)!.length > 0 
            ? " You have cached data available as an alternative." 
            : " No cached data is currently available."}
        </p>
        
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => handleConfirmationResponse(false)}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
            disabled={!chatCache.get(sessionId) || chatCache.get(sessionId)!.length === 0}
          >
            <X className="h-4 w-4" />
            {chatCache.get(sessionId) && chatCache.get(sessionId)!.length > 0 
              ? "No, use cache" 
              : "No cached data"}
          </button>
          <button
            onClick={() => handleConfirmationResponse(true)}
            className="px-4 py-2 bg-[#25D366] text-white rounded-lg hover:bg-[#22c55e] transition-colors flex items-center gap-2"
          >
            <CheckCircle className="h-4 w-4" />
            Yes, fetch data
          </button>
        </div>
      </div>
    </div>
  );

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

  if (!chatSessions.length && !showConfirmation) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-300" />
            <h2 className="mt-2 text-xl font-bold">No chat sessions found</h2>
            <p className="mt-1 text-gray-500">No cached data available.</p>
            <button
              onClick={() => setShowConfirmation(true)}
              className="mt-4 px-4 py-2 bg-[#25D366] text-white rounded-lg hover:bg-[#22c55e] transition-colors"
            >
              Fetch Chat Data
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <>
      {showConfirmation && <ConfirmationModal />}
      
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <aside className="w-1/4 bg-gray-100 p-4 overflow-y-auto border-r">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Conversations</h3>
              <button
                onClick={() => setShowConfirmation(true)}
                className="text-sm text-[#25D366] hover:text-[#22c55e] font-medium"
                title="Refresh chat data"
              >
                Refresh
              </button>
            </div>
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
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-medium">{session.name}</h4>
                      <p className="text-sm text-gray-500 truncate">
                        {session.last_message_time}
                      </p>
                    </div>
                    {session.unread_count > 0 && (
                      <span className="bg-green-500 text-white text-xs rounded-full px-2 py-1 min-w-[20px] text-center">
                        {session.unread_count}
                      </span>
                    )}
                  </div>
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
                  {activeSession.unread_count > 0 && (
                    <p className="text-sm text-green-600 font-medium">
                      {activeSession.unread_count} unread messages
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  {activeSession.messages.map((msg, index) => (
                    <div
                      key={index}
                      className={`flex ${
                        msg.is_outgoing ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-xs rounded-lg p-3 text-sm relative ${
                          msg.is_outgoing
                            ? 'bg-green-100 text-right'
                            : 'bg-gray-100 text-left'
                        } ${msg.is_disappearing ? 'opacity-75 border-2 border-dashed border-yellow-400' : ''}`}
                      >
                        {/* Message indicators */}
                        <div className="flex items-center gap-1 mb-1">
                          {msg.is_forwarded && (
                            <Forward className="w-3 h-3 text-gray-500" />
                          )}
                          {msg.is_disappearing && (
                            <Clock className="w-3 h-3 text-yellow-600" />
                          )}
                          {msg.message_type !== 'text' && (
                            <span className="text-xs">
                              {getMessageTypeIcon(msg.message_type)}
                            </span>
                          )}
                        </div>

                        {/* Message content */}
                        <div className={getMessageTypeColor(msg.message_type)}>
                          {msg.message_type !== 'text' && (
                            <p className="text-xs text-gray-500 mb-1 capitalize">
                              {msg.message_type}
                            </p>
                          )}
                          <p>{msg.message}</p>
                        </div>

                        {/* Message metadata */}
                        <div className="flex items-center justify-between mt-2">
                          <p className="text-[10px] text-gray-500">
                            {msg.timestamp}
                          </p>
                          <div className="flex items-center gap-1">
                            {msg.is_forwarded && (
                              <span className="text-[10px] text-gray-400">Forwarded</span>
                            )}
                            {msg.is_disappearing && (
                              <span className="text-[10px] text-yellow-600">Disappearing</span>
                            )}
                          </div>
                        </div>

                        {/* Sender info for incoming messages */}
                        {!msg.is_outgoing && (
                          <p className="text-[10px] text-gray-400 mt-1">
                            From: {msg.sender}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {/* Invisible element to scroll to */}
                  <div ref={messagesEndRef} />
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
    </>
  );
}