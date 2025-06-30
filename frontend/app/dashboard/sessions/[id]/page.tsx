'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createMessageStream, getAllMessages, getMedia } from '@/lib/api';
import Header from '@/components/dashboard/Header';
import { Loader2, MessageSquare, Forward, Clock, Eye, Image, Video, FileText, Mic, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useParams } from 'next/navigation';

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
  const { token } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [newMessageIds, setNewMessageIds] = useState<Set<string>>(new Set());
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const [modalImage, setModalImage] = useState<string | null>(null);

  useEffect(() => {
    if (token && sessionId) {
      loadInitialMessages();
    }

    // Cleanup on unmount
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
      
      // Load all saved messages first
      const savedMessages = await getAllMessages(sessionId);
      console.log(`Loaded ${savedMessages.length} saved messages`);
      
      if (savedMessages.length > 0) {
        setMessages(savedMessages);
      }
      
      setHasLoadedInitial(true);
      setIsLoadingInitial(false);
      
      // Start streaming for new messages after loading initial messages
      startMessageStream();
      
    } catch (error) {
      console.error('Error loading initial messages:', error);
      setIsLoadingInitial(false);
      toast({
        variant: 'destructive',
        title: 'Error Loading Messages',
        description: 'Failed to load saved messages. Will attempt to stream new messages.',
      });
      
      // Still try to start streaming even if initial load fails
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
        console.log('Received new message:', newMessage.message_id, 'Type:', newMessage.type, 'Media path:', newMessage.media_path);
        
        // Log media messages specifically for debugging
        if (newMessage.media_path) {
          console.log('Media message received:', {
            type: newMessage.type,
            media_path: newMessage.media_path,
            body: newMessage.body,
            message_id: newMessage.message_id
          });
        }
        
        setMessages(prevMessages => {
          // Avoid duplicates by checking message_id
          const exists = prevMessages.some(msg => msg.message_id === newMessage.message_id);
          if (exists) {
            console.log('Message already exists, skipping:', newMessage.message_id);
            return prevMessages;
          }
          
          // Mark as new message for indicator (only if we've loaded initial messages)
          if (hasLoadedInitial) {
            setNewMessageIds(prev => new Set(prev).add(newMessage.message_id));
          }
          
          // Add new message and sort by timestamp
          const updatedMessages = [...prevMessages, newMessage];
          return updatedMessages.sort((a, b) => a.timestamp - b.timestamp);
        });

      } catch (error) {
        console.error('Error parsing SSE message:', error, 'Raw data:', event.data);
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

      // Attempt to reconnect after 3 seconds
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

  // Group messages into conversations
const updateConversations = (allMessages: Message[]) => {
  const conversationMap = new Map<string, ChatConversation>();

  allMessages.forEach(message => {
    let conversationId: string;
    let conversationName: string;
    let isGroup: boolean;

    if (message.is_group_msg === 1) {
      // Group message - use the group identifier from from_number for WhatsApp groups
      // WhatsApp group IDs typically end with @g.us
      conversationId = message.from_number; // This is actually the group ID
      conversationName = message.group_name || 'Unknown Group';
      isGroup = true;
    } else {
      // Individual message - use from_number/to_number based on direction
      if (message.from_me === 1) {
        // Sent message - conversation is with the recipient
        conversationId = message.to_number;
        conversationName = message.group_name || message.to_number; // Could be enhanced with contact name lookup
      } else {
        // Received message - conversation is with the sender
        conversationId = message.from_number;
        conversationName = message.sender_name || message.group_name || message.from_number;
      }
      isGroup = false;
    }

    // Create conversation if it doesn't exist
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
    
    // Update conversation name if we have a better one
    // For groups, prefer group_name, for individuals prefer sender_name
    if (isGroup && message.group_name) {
      conversation.name = message.group_name;
    } else if (!isGroup && message.sender_name && message.from_me === 0) {
      conversation.name = message.sender_name;
    }
    
    // Add message if not already exists (prevent duplicates)
    const messageExists = conversation.messages.some(msg => msg.message_id === message.message_id);
    if (!messageExists) {
      conversation.messages.push(message);
    }
  });

  // Process each conversation
  const conversations = Array.from(conversationMap.values()).map(conversation => {
    // Sort messages by timestamp (oldest first)
    conversation.messages.sort((a, b) => a.timestamp - b.timestamp);
    
    // Set last message and time
    if (conversation.messages.length > 0) {
      const lastMessage = conversation.messages[conversation.messages.length - 1];
      conversation.last_message = lastMessage;
      conversation.last_message_time = new Date(lastMessage.timestamp * 1000).toLocaleString();
      
      // Check if conversation has new messages
      conversation.has_new_messages = hasLoadedInitial && conversation.messages.some(msg => 
        newMessageIds.has(msg.message_id)
      );
    }

    // Calculate unread count (received messages that are new)
    // For groups: count new messages from others
    // For individuals: count new messages from the other person
    if (hasLoadedInitial) {
      conversation.unread_count = conversation.messages.filter(msg => 
        msg.from_me === 0 && newMessageIds.has(msg.message_id)
      ).length;
    } else {
      conversation.unread_count = 0;
    }

    return conversation;
  });

  // Sort conversations by last message time (most recent first)
  conversations.sort((a, b) => {
    const timeA = a.messages.length > 0 ? a.messages[a.messages.length - 1].timestamp : 0;
    const timeB = b.messages.length > 0 ? b.messages[b.messages.length - 1].timestamp : 0;
    return timeB - timeA;
  });

  setConversations(conversations);
};

  // Update conversations whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      updateConversations(messages);
    }
  }, [messages, newMessageIds, hasLoadedInitial]);

  // Update active conversation when conversations change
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

  const formatTimestamp = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  const getMessageTypeColor = (messageType: string) => {
    switch (messageType.toLowerCase()) {
      case 'chat':
        return 'text-gray-700';
      case 'image':
        return 'text-blue-600';
      case 'video':
        return 'text-purple-600';
      case 'ptt':
        return 'text-green-600';
      case 'document':
        return 'text-orange-600';
      default:
        return 'text-gray-700';
    }
  };

  const getMediaIcon = (messageType: string) => {
    switch (messageType.toLowerCase()) {
      case 'image':
        return <Image className="w-4 h-4" />;
      case 'video':
        return <Video className="w-4 h-4" />;
      case 'ptt':
        return <Mic className="w-4 h-4" />;
      case 'document':
        return <FileText className="w-4 h-4" />;
      default:
        return null;
    }
  };

  // Fixed renderMediaContent function with better error handling and URL validation
  const renderMediaContent = (message: Message) => {
    // Check if media_path exists and is valid
    if (!message.media_path) {
      console.log('No media path for message:', message.message_id);
      return <p>{message.body}</p>;
    }

    let mediaUrl: string;
    try {
      mediaUrl = getMedia(message.media_path);
      console.log('Generated media URL for', message.type, ':', mediaUrl);
    } catch (error) {
      console.error('Error generating media URL:', error);
      return (
        <div>
          <div className="flex items-center gap-2 text-red-600 text-sm mb-2">
            <span>❌ Media unavailable</span>
          </div>
          {message.body && <p>{message.body}</p>}
        </div>
      );
    }
  
    if (message.type === 'image') {
      return (
        <div className="mt-2">
          <div className="flex items-center gap-2 text-blue-600 text-sm mb-2">
            <Image className="w-4 h-4" />
            <span>Image</span>
          </div>
          <div className="max-w-xs">
            <img 
              src={mediaUrl}
              alt="Shared image"
              className="rounded-lg max-w-full h-auto cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => setModalImage(mediaUrl)}
              onError={(e) => {
                console.error('Image failed to load:', mediaUrl);
                const target = e.target as HTMLImageElement;
                target.style.display = 'none';
                const fallback = target.nextElementSibling as HTMLElement;
                if (fallback) fallback.classList.remove('hidden');
              }}
              onLoad={() => {
                console.log('Image loaded successfully:', mediaUrl);
              }}
            />
            {/* Fallback content if image fails to load */}
            <div className="hidden flex items-center gap-2 p-3 bg-gray-100 rounded-lg">
              <Image className="w-4 h-4 text-gray-400" />
              <span className="text-sm text-gray-600">Image unavailable</span>
              <button 
                onClick={() => window.open(mediaUrl, '_blank')}
                className="ml-2 text-blue-600 hover:text-blue-800 text-sm underline"
              >
                Try opening directly
              </button>
            </div>
          </div>
          {message.body && <p className="mt-2 text-sm">{message.body}</p>}
        </div>
      );
    }
    
    if (message.type === 'video') {
      return (
        <div className="mt-2">
          <div className="flex items-center gap-2 text-purple-600 text-sm mb-2">
            <Video className="w-4 h-4" />
            <span>Video</span>
          </div>
          <div className="max-w-xs">
            <video 
              src={mediaUrl}
              controls
              className="rounded-lg max-w-full h-auto"
              preload="metadata"
              onError={(e) => {
                console.error('Video failed to load:', mediaUrl);
                const target = e.target as HTMLVideoElement;
                target.style.display = 'none';
                const fallback = target.nextElementSibling as HTMLElement;
                if (fallback) fallback.classList.remove('hidden');
              }}
              onLoadedMetadata={() => {
                console.log('Video metadata loaded:', mediaUrl);
              }}
            >
              Your browser does not support the video tag.
            </video>
            {/* Fallback content if video fails to load */}
            <div className="hidden flex items-center gap-2 p-3 bg-gray-100 rounded-lg">
              <Video className="w-4 h-4 text-gray-400" />
              <span className="text-sm text-gray-600">Video unavailable</span>
              <button 
                onClick={() => window.open(mediaUrl, '_blank')}
                className="ml-2 text-blue-600 hover:text-blue-800 text-sm underline"
              >
                Open in new tab
              </button>
            </div>
          </div>
          {message.body && <p className="mt-2 text-sm">{message.body}</p>}
        </div>
      );
    }
    
    if (message.type === 'ptt') {
      return (
        <div className="mt-2">
          <div className="flex items-center gap-2 text-green-600 text-sm mb-2">
            <Mic className="w-4 h-4" />
            <span>Voice Message</span>
          </div>
          <div className="max-w-xs">
            <audio 
              src={mediaUrl}
              controls
              className="w-full"
              preload="metadata"
              onError={(e) => {
                console.error('Audio failed to load:', mediaUrl);
                const target = e.target as HTMLAudioElement;
                target.style.display = 'none';
                const fallback = target.nextElementSibling as HTMLElement;
                if (fallback) fallback.classList.remove('hidden');
              }}
              onLoadedMetadata={() => {
                console.log('Audio metadata loaded:', mediaUrl);
              }}
            >
              Your browser does not support the audio tag.
            </audio>
            {/* Fallback content if audio fails to load */}
            <div className="hidden flex items-center gap-2 p-3 bg-gray-100 rounded-lg">
              <Mic className="w-4 h-4 text-gray-400" />
              <span className="text-sm text-gray-600">Voice message unavailable</span>
              <button 
                onClick={() => window.open(mediaUrl, '_blank')}
                className="ml-2 text-blue-600 hover:text-blue-800 text-sm underline"
              >
                Download
              </button>
            </div>
          </div>
          {message.body && <p className="mt-2 text-sm">{message.body}</p>}
        </div>
      );
    }
    
    if (message.type === 'document') {
      const fileName = message.media_path.split('/').pop() || 'Document';
      const fileExtension = fileName.split('.').pop()?.toLowerCase();
      const isPdf = fileExtension === 'pdf';
      
      return (
        <div className="mt-2">
          <div className="flex items-center gap-2 text-orange-600 text-sm mb-2">
            <FileText className="w-4 h-4" />
            <span>Document</span>
          </div>
          
          {isPdf ? (
            <div className="max-w-md">
              <embed
                src={mediaUrl}
                type="application/pdf"
                className="w-full h-64 rounded-lg border"
                onError={(e) => {
                  console.error('PDF failed to load:', mediaUrl);
                  const target = e.target as HTMLEmbedElement;
                  target.style.display = 'none';
                  const fallback = target.nextElementSibling as HTMLElement;
                  if (fallback) fallback.classList.remove('hidden');
                }}
              />
              {/* Fallback for PDF */}
              <div className="hidden flex items-center justify-between p-3 bg-gray-100 rounded-lg">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-gray-400" />
                  <span className="text-sm text-gray-600">{fileName}</span>
                </div>
                <button 
                  onClick={() => window.open(mediaUrl, '_blank')}
                  className="text-blue-600 hover:text-blue-800 text-sm underline"
                >
                  Open PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between p-3 bg-gray-100 rounded-lg max-w-md">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">{fileName}</span>
              </div>
              <button 
                onClick={() => window.open(mediaUrl, '_blank')}
                className="text-blue-600 hover:text-blue-800 text-sm underline"
              >
                Download
              </button>
            </div>
          )}
          
          {message.body && <p className="mt-2 text-sm">{message.body}</p>}
        </div>
      );
    }
    
    // Regular text message or unsupported media type
    return (
      <div>
        {message.media_path && (
          <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
            <span>📎 Media ({message.type})</span>
            <button 
              onClick={() => window.open(mediaUrl, '_blank')}
              className="text-blue-600 hover:text-blue-800 text-sm underline"
            >
              Open
            </button>
          </div>
        )}
        <p>{message.body}</p>
      </div>
    );
  };
  
  const getLastMessagePreview = (conversation: ChatConversation) => {
    if (!conversation.last_message) return '';
    
    const msg = conversation.last_message;
    if (msg.media_path && msg.type !== 'chat') {
      const mediaIcon = getMediaIcon(msg.type);
      return (
        <div className="flex items-center gap-1">
          {mediaIcon}
          <span className="capitalize">{msg.type}</span>
          {msg.body && <span className="ml-1">- {msg.body.substring(0, 30)}...</span>}
        </div>
      );
    }
    
    return msg.body ? msg.body.substring(0, 50) + (msg.body.length > 50 ? '...' : '') : '';
  };

  const handleConversationClick = (conversation: ChatConversation) => {
    setActiveConversation(conversation);
    
    // Clear new message indicators for this conversation
    const conversationMessageIds = conversation.messages.map(msg => msg.message_id);
    setNewMessageIds(prev => {
      const newSet = new Set(prev);
      conversationMessageIds.forEach(id => newSet.delete(id));
      return newSet;
    });
    
    // Mark messages as read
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

  if (!conversations.length && !isStreaming && hasLoadedInitial) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header title="Chat Sessions" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-300" />
            <h2 className="mt-2 text-xl font-bold">No chat sessions found</h2>
            <p className="mt-1 text-gray-500">
              {isStreaming ? 'Waiting for messages...' : 'Start a session to see chat data.'}
            </p>
            <button
              onClick={handleRefresh}
              className="mt-4 flex items-center gap-2 mx-auto px-4 py-2 bg-[#25D366] text-white rounded-lg hover:bg-[#1da851] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </main>
      </div>
    );
  }

  const totalMessages = messages.length;
  const newMessagesCount = newMessageIds.size;

  return (
    <div className="flex min-h-screen flex-col">
      <Header title="Chat Sessions" />
      
      {/* Status indicators */}
      <div className="bg-white border-b">
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-4">
            {/* Loading status */}
            {hasLoadedInitial && (
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>{totalMessages} messages loaded</span>
                {newMessagesCount > 0 && (
                  <span className="bg-red-100 text-red-800 px-2 py-1 rounded-full text-xs">
                    {newMessagesCount} new
                  </span>
                )}
              </div>
            )}
            
            {/* Streaming status */}
            {isStreaming && (
              <div className="flex items-center gap-2 text-sm">
                <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-green-700">Live streaming</span>
              </div>
            )}
          </div>
          
          <button
            onClick={handleRefresh}
            className="flex items-center gap-2 px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      <main className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-1/4 bg-gray-100 p-4 overflow-y-auto border-r">
          <h3 className="text-lg font-semibold mb-4">
            Conversations ({conversations.length})
          </h3>
          <div className="space-y-2">
            {conversations.map((conversation) => (
              <div
                key={conversation.conversation_id}
                className={`cursor-pointer rounded-lg p-3 shadow-sm border relative ${
                  activeConversation?.conversation_id === conversation.conversation_id
                    ? 'bg-green-100 border-green-500'
                    : 'bg-white hover:bg-gray-50'
                }`}
                onClick={() => handleConversationClick(conversation)}
              >
                {/* New message indicator */}
                {conversation.has_new_messages && (
                  <div className="absolute top-2 right-2">
                    <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
                  </div>
                )}
                
                <div className="flex justify-between items-start">
                  <div className="flex-1 pr-4">
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium truncate">{conversation.name}</h4>
                      {conversation.is_group && (
                        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                          Group
                        </span>
                      )}
                    </div>
                    
                    {/* Last message preview */}
                    <div className="text-sm text-gray-600 truncate mt-1">
                      {getLastMessagePreview(conversation)}
                    </div>
                    
                    <p className="text-xs text-gray-400 mt-1">
                      {conversation.last_message_time}
                    </p>
                    <p className="text-xs text-gray-400">
                      {conversation.messages.length} messages
                    </p>
                  </div>
                  
                  <div className="flex flex-col items-end gap-1">
                    {conversation.unread_count > 0 && (
                      <span className="bg-green-500 text-white text-xs rounded-full px-2 py-1 min-w-[20px] text-center">
                        {conversation.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Chat area */}
        <section className="flex-1 p-6 overflow-y-auto">
          {activeConversation ? (
            <div className="space-y-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-bold">{activeConversation.name}</h2>
                  {activeConversation.is_group && (
                    <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm">
                      Group Chat
                    </span>
                  )}
                </div>
                <p className="text-gray-500">{activeConversation.last_message_time}</p>
                <p className="text-sm text-gray-400">
                  {activeConversation.messages.length} messages
                </p>
              </div>

              <div className="space-y-4">
                {activeConversation.messages.map((msg) => (
                  <div
                    key={msg.message_id}
                    className={`flex ${
                      msg.from_me ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-xs lg:max-w-md xl:max-w-lg rounded-lg p-3 text-sm relative ${
                        msg.from_me
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-200 text-gray-800'
                      } ${
                        newMessageIds.has(msg.message_id) ? 'ring-2 ring-blue-400 ring-opacity-50' : ''
                      }`}
                    >
                      {/* New message indicator */}
                      {newMessageIds.has(msg.message_id) && (
                        <div className="absolute -top-1 -right-1">
                          <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
                        </div>
                      )}

                      {/* Sender info for group messages */}
                      {!msg.from_me && activeConversation.is_group && (
                        <p className="text-xs font-medium mb-1 text-gray-600">
                        {msg.sender_name}
                      </p>
                    )}
                    {/* Message content with media handling */}
                    <div className={msg.from_me ? 'text-white' : getMessageTypeColor(msg.type)}>
                      {renderMediaContent(msg)}
                    </div>
                    {/* Message metadata */}
                    <div className="flex items-center justify-between mt-2">
                      <p className={`text-[10px] ${msg.from_me ? 'text-green-100' : 'text-gray-500'}`}>
                        {formatTimestamp(msg.timestamp)}
                      </p>
                      <div className="flex items-center gap-1">
                        {msg.is_group_msg && (
                          <span className={`text-[10px] ${msg.from_me ? 'text-green-100' : 'text-blue-400'}`}>
                            Group
                          </span>
                        )}
                        <span className={`text-[10px] ${msg.from_me ? 'text-green-100' : 'text-gray-400'}`}>
                          {msg.direction}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center text-gray-500">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-300 mb-4" />
            <p>Select a conversation to view messages.</p>
            {isStreaming && (
              <p className="text-sm mt-2">Listening for new messages...</p>
            )}
          </div>
        )}
      </section>
    </main>
  </div>
);
}