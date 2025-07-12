'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createMessageStream, getAllMessages } from '@/lib/api';
import Header from '@/components/dashboard/Header';
import { Loader2, MessageSquare } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ConversationSidebar } from './ConversationSidebar';
import { ChatArea } from './ChatArea';
import { ImageModal } from './ImageModal';
import { useSearchParams, useParams } from 'next/navigation';

// Message interface based on your data structure
interface Message {
  id: number;
  session_id: string;
  message_id: string;
  from_number: string;
  to_number: string;
  body: string;
  type: string;
  timestamp: number;
  is_group_msg: number;
  group_name: string | null;
  sender_name: string;
  media_path: string | null;
  from_me: number;
  direction: 'sent' | 'received';
  created_at: string;
}

// Chat session interface for grouping messages
interface ChatConversation {
  conversation_id: string;
  name: string;
  last_message_time: string;
  unread_count: number;
  messages: Message[];
  is_group: boolean;
  has_new_messages?: boolean;
  last_message?: Message;
}

export default function SessionChatsPage() {
  const params = useParams();
  const sessionId = String(params.id);
  const { user,token } = useAuth();
  const searchParams = useSearchParams();
  const sessionName = searchParams.get('name') || 'Session';
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [newMessageIds, setNewMessageIds] = useState<Set<string>>(new Set());
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const [modalImage, setModalImage] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  

  useEffect(() => {
    if (token && sessionId) {
      loadInitialMessages();
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [token, sessionId]);

  const loadInitialMessages = async () => {
    try {
      setIsLoadingInitial(true);
      console.log('Loading initial messages...');
      
      const savedMessages = await getAllMessages(sessionId);
      console.log(`Loaded ${savedMessages.length} saved messages`);
      
      if (savedMessages.length > 0) {
        setMessages(savedMessages);
      }
      
      setHasLoadedInitial(true);
      setIsLoadingInitial(false);
      
      startMessageStream();
      
    } catch (error) {
      console.error('Error loading initial messages:', error);
      setIsLoadingInitial(false);
      toast({
        variant: 'destructive',
        title: 'Error Loading Messages',
        description: 'Failed to load saved messages. Will attempt to stream new messages.',
      });
      
      startMessageStream();
    }
  };

  const startMessageStream = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    console.log('Starting message stream...');
    setIsStreaming(true);

    const eventSource = createMessageStream(sessionId, token || '');
    eventSourceRef.current = eventSource;
  
    eventSource.onopen = () => {
      console.log('SSE connection opened');
    };
    
    eventSource.onmessage = (event) => {
      try {
        const newMessage: Message = JSON.parse(event.data);
        console.log('Received new message:', newMessage.message_id);
        
        setMessages(prevMessages => {
          const exists = prevMessages.some(msg => msg.message_id === newMessage.message_id);
          if (exists) {
            return prevMessages;
          }
          
          if (hasLoadedInitial) {
            setNewMessageIds(prev => new Set(prev).add(newMessage.message_id));
            
            // Show toast notification for new messages
            toast({
              title: 'New Message',
              description: `From ${newMessage.sender_name || newMessage.from_number}`,
              duration: 3000,
            });
          }
          
          const updatedMessages = [...prevMessages, newMessage];
          return updatedMessages.sort((a, b) => a.timestamp - b.timestamp);
        });

      } catch (error) {
        console.error('Error parsing SSE message:', error);
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE error:', error);
      setIsStreaming(false);
      
      toast({
        variant: 'destructive',
        title: 'Connection Error',
        description: 'Lost connection to message stream. Attempting to reconnect...',
      });

      setTimeout(() => {
        if (token && sessionId) {
          startMessageStream();
        }
      }, 3000);
    };

    eventSource.addEventListener('end', () => {
      console.log('Stream ended');
      setIsStreaming(false);
      eventSource.close();
    });
  };

  const updateConversations = (allMessages: Message[]) => {
    const conversationMap = new Map<string, ChatConversation>();

    allMessages.forEach(message => {
      let conversationId: string;
      let conversationName: string;
      let isGroup: boolean;

      if (message.is_group_msg === 1) {
        conversationId = message.from_number;
        conversationName = message.group_name || 'Unknown Group';
        isGroup = true;
      } else {
        if (message.from_me === 1) {
          conversationId = message.to_number;
          conversationName = message.group_name || message.to_number;
        } else {
          conversationId = message.from_number;
          conversationName = message.sender_name || message.group_name || message.from_number;
        }
        isGroup = false;
      }

      if (!conversationMap.has(conversationId)) {
        conversationMap.set(conversationId, {
          conversation_id: conversationId,
          name: conversationName,
          last_message_time: '',
          unread_count: 0,
          messages: [],
          is_group: isGroup,
          has_new_messages: false
        });
      }

      const conversation = conversationMap.get(conversationId)!;
      
      if (isGroup && message.group_name) {
        conversation.name = message.group_name;
      } else if (!isGroup && message.sender_name && message.from_me === 0) {
        conversation.name = message.sender_name;
      }
      
      const messageExists = conversation.messages.some(msg => msg.message_id === message.message_id);
      if (!messageExists) {
        conversation.messages.push(message);
      }
    });

    const conversations = Array.from(conversationMap.values()).map(conversation => {
      conversation.messages.sort((a, b) => a.timestamp - b.timestamp);
      
      if (conversation.messages.length > 0) {
        const lastMessage = conversation.messages[conversation.messages.length - 1];
        conversation.last_message = lastMessage;
        conversation.last_message_time = new Date(lastMessage.timestamp * 1000).toLocaleString();
        
        conversation.has_new_messages = hasLoadedInitial && conversation.messages.some(msg => 
          newMessageIds.has(msg.message_id)
        );
      }

      if (hasLoadedInitial) {
        conversation.unread_count = conversation.messages.filter(msg => 
          msg.from_me === 0 && newMessageIds.has(msg.message_id)
        ).length;
      } else {
        conversation.unread_count = 0;
      }

      return conversation;
    });

    // Sort conversations: new messages first, then by last message time
    conversations.sort((a, b) => {
      const aHasNew = a.messages.some(msg => newMessageIds.has(msg.message_id));
      const bHasNew = b.messages.some(msg => newMessageIds.has(msg.message_id));
      
      if (aHasNew && !bHasNew) return -1;
      if (!aHasNew && bHasNew) return 1;
      
      const timeA = a.messages.length > 0 ? a.messages[a.messages.length - 1].timestamp : 0;
      const timeB = b.messages.length > 0 ? b.messages[b.messages.length - 1].timestamp : 0;
      return timeB - timeA;
    });

    setConversations(conversations);
  };

  useEffect(() => {
    if (messages.length > 0) {
      updateConversations(messages);
    }
  }, [messages, newMessageIds, hasLoadedInitial]);

  useEffect(() => {
    if (activeConversation && conversations.length > 0) {
      const updatedConversation = conversations.find(
        conv => conv.conversation_id === activeConversation.conversation_id
      );
      if (updatedConversation) {
        setActiveConversation(updatedConversation);
      }
    }
  }, [conversations]);

  const handleConversationClick = (conversation: ChatConversation) => {
    setActiveConversation(conversation);
    
    const conversationMessageIds = conversation.messages.map(msg => msg.message_id);
    setNewMessageIds(prev => {
      const newSet = new Set(prev);
      conversationMessageIds.forEach(id => newSet.delete(id));
      return newSet;
    });
    
    setConversations(prevConversations =>
      prevConversations.map(c =>
        c.conversation_id === conversation.conversation_id
          ? { ...c, unread_count: 0, has_new_messages: false }
          : c
      )
    );
  };

  const handleRefresh = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    setMessages([]);
    setConversations([]);
    setActiveConversation(null);
    setNewMessageIds(new Set());
    setHasLoadedInitial(false);
    loadInitialMessages();
  };

  if (isLoadingInitial) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#25D366]" />
            <p className="mt-2 text-gray-500">Loading saved messages...</p>
          </div>
        </main>
      </div>
    );
  }

  const totalMessages = messages.length;
  const newMessagesCount = newMessageIds.size;

  return (
    <div className="flex min-h-screen flex-col">
      <Header title={sessionName} />
      
      <main className="flex flex-1 overflow-hidden relative">
        <ConversationSidebar
          conversations={conversations}
          activeConversation={activeConversation}
          onConversationClick={handleConversationClick}
          onRefresh={handleRefresh}
          isStreaming={isStreaming}
          totalMessages={totalMessages}
          newMessagesCount={newMessagesCount}
          newMessageIds={newMessageIds}
        />
        
        <ChatArea
          activeConversation={activeConversation}
          newMessageIds={newMessageIds}
          isStreaming={isStreaming}
          onModalImage={setModalImage}
        />
      </main>

      {/* Image Modal */}
      {modalImage && (
        <ImageModal
          imageUrl={modalImage}
          onClose={() => setModalImage(null)}
        />
      )}
    </div>
  );
}