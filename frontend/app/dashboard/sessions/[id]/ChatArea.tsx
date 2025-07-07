import React, { memo, useEffect, useRef } from 'react';
import { MessageSquare, Users, Clock } from 'lucide-react';
import { MessageItem } from './MessageItem';

interface Message {
  id: number;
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

interface ChatAreaProps {
  activeConversation: ChatConversation | null;
  newMessageIds: Set<string>;
  isStreaming: boolean;
  onModalImage: (url: string) => void;
}

export const ChatArea = memo(({ activeConversation, newMessageIds, isStreaming, onModalImage }: ChatAreaProps) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConversation?.messages]);

  if (!activeConversation) {
    return (
      <section className="flex-1 flex items-center justify-center bg-gray-50 fixed left-[25%] top-16 right-0 bottom-0">
        <div className="text-center text-gray-500">
          <MessageSquare className="mx-auto h-16 w-16 text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Select a conversation</h3>
          <p className="text-sm">Choose a conversation from the sidebar to view messages</p>
          {isStreaming && (
            <div className="flex items-center justify-center gap-2 mt-3">
              <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm text-green-700">Listening for new messages...</span>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="flex-1 flex flex-col bg-white fixed left-[25%] top-16 right-0 bottom-0">
      {/* Chat Header - Fixed */}
      <div className="border-b bg-white p-4 shadow-sm flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center">
              {activeConversation.is_group ? (
                <Users className="w-5 h-5 text-gray-600" />
              ) : (
                <div className="w-5 h-5 bg-[#25D366] rounded-full"></div>
              )}
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">{activeConversation.name}</h2>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <span>{activeConversation.messages.length} messages</span>
                {activeConversation.is_group && (
                  <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs">
                    Group
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Clock className="w-4 h-4" />
            <span>{activeConversation.last_message_time}</span>
          </div>
        </div>
      </div>
      
      {/* Messages Area - Scrollable */}
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto p-4 bg-gray-50"
        style={{ scrollBehavior: 'smooth' }}
      >
        <div className="max-w-4xl mx-auto">
          {activeConversation.messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-500">
              <div className="text-center">
                <MessageSquare className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                <p>No messages in this conversation yet</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {activeConversation.messages.map((message) => (
                <MessageItem
                  key={message.message_id}
                  message={message}
                  isNew={newMessageIds.has(message.message_id)}
                  showGroupSender={activeConversation.is_group}
                  onModalImage={onModalImage}
                />
              ))}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>
    </section>
  );
});

ChatArea.displayName = 'ChatArea';