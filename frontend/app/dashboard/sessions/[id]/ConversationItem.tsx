import React, { memo } from 'react';
import { Users, Image, Video, FileText, Mic, Clock, MessageCircle } from 'lucide-react';

interface Message {
  id: number;
  message_id: string;
  body: string;
  type: string;
  timestamp: number;
  media_path: string | null;
  from_me: number;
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

interface ConversationItemProps {
  conversation: ChatConversation;
  isActive: boolean;
  onClick: () => void;
  newMessageIds: Set<string>;
}

const getMediaIcon = (messageType: string) => {
  switch (messageType.toLowerCase()) {
    case 'image':
      return <Image className="w-3 h-3" />;
    case 'video':
      return <Video className="w-3 h-3" />;
    case 'ptt':
      return <Mic className="w-3 h-3" />;
    case 'document':
      return <FileText className="w-3 h-3" />;
    default:
      return null;
  }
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
        {msg.body && <span className="ml-1">- {msg.body.substring(0, 20)}...</span>}
      </div>
    );
  }
  
  return msg.body ? msg.body.substring(0, 40) + (msg.body.length > 40 ? '...' : '') : '';
};

const formatRelativeTime = (timestamp: string) => {
  const now = new Date();
  const messageTime = new Date(timestamp);
  const diffInMinutes = Math.floor((now.getTime() - messageTime.getTime()) / (1000 * 60));
  
  if (diffInMinutes < 1) return 'Just now';
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
  
  return messageTime.toLocaleDateString();
};

export const ConversationItem = memo(({ conversation, isActive, onClick, newMessageIds }: ConversationItemProps) => {
  // Calculate new messages count for this conversation
  const newMessagesInConversation = conversation.messages.filter(msg => 
    newMessageIds.has(msg.message_id)
  ).length;

  // Calculate unread messages from others (not sent by me)
  const unreadFromOthers = conversation.messages.filter(msg => 
    msg.from_me === 0 && newMessageIds.has(msg.message_id)
  ).length;

  // Check if last message is new
  const isLastMessageNew = conversation.last_message && 
    newMessageIds.has(conversation.last_message.message_id);

  // Check if there are any unread messages from others
  const hasUnreadFromOthers = unreadFromOthers > 0;

  // Total unread count (including both new and existing unread)
  const totalUnreadCount = conversation.unread_count;

  return (
    <div
      className={`cursor-pointer rounded-lg p-3 transition-all duration-200 relative group ${
        isActive
          ? 'bg-[#25D366] shadow-md text-white'
          : hasUnreadFromOthers
          ? 'bg-blue-50 hover:bg-blue-100 border-2 border-blue-200 shadow-sm'
          : totalUnreadCount > 0
          ? 'bg-orange-50 hover:bg-orange-100 border-2 border-orange-200 shadow-sm'
          : 'bg-white hover:bg-gray-50 hover:shadow-sm border border-gray-200'
      } ${newMessagesInConversation > 0 ? 'animate-pulse' : ''}`}
      onClick={onClick}
    >
      {/* Multiple new message indicators */}
      <div className="absolute top-2 right-2 flex items-center gap-1">
        {/* Pulsing dot for any new messages */}
        {newMessagesInConversation > 0 && (
          <div className={`w-2 h-2 rounded-full animate-pulse ${
            isActive ? 'bg-white' : 'bg-red-500'
          }`}></div>
        )}
        
        {/* Special indicator for very recent messages (last 5 minutes) */}
        {isLastMessageNew && conversation.last_message && (
          (() => {
            const lastMessageTime = new Date(conversation.last_message.timestamp * 1000);
            const now = new Date();
            const diffInMinutes = (now.getTime() - lastMessageTime.getTime()) / (1000 * 60);
            
            return diffInMinutes <= 5 ? (
              <div className={`w-3 h-3 rounded-full animate-bounce ${
                isActive ? 'bg-yellow-300' : 'bg-green-500'
              }`}></div>
            ) : null;
          })()
        )}
      </div>
      
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0 pr-3">
          <div className="flex items-center gap-2 mb-1">
            <h4 className={`font-medium truncate ${
              isActive ? 'text-white' : 
              hasUnreadFromOthers ? 'text-blue-900 font-bold' : 
              totalUnreadCount > 0 ? 'text-orange-900 font-semibold' : 'text-gray-900'
            }`}>
              {conversation.name}
            </h4>
            {conversation.is_group && (
              <Users className={`w-3 h-3 ${
                isActive ? 'text-white' : 
                hasUnreadFromOthers ? 'text-blue-600' : 
                totalUnreadCount > 0 ? 'text-orange-600' : 'text-blue-500'
              }`} />
            )}
            
            {/* NEW badge for conversations with new messages */}
            {newMessagesInConversation > 0 && !isActive && (
              <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold animate-pulse">
                NEW
              </span>
            )}

            {/* UNREAD badge for conversations with unread messages */}
            {totalUnreadCount > 0 && newMessagesInConversation === 0 && !isActive && (
              <span className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                UNREAD
              </span>
            )}
          </div>
          
          {/* Last message preview with new message styling */}
          <div className={`text-sm truncate mb-1 ${
            isActive ? 'text-green-100' : 
            isLastMessageNew ? 'text-blue-700 font-medium' : 
            totalUnreadCount > 0 ? 'text-orange-700 font-medium' : 'text-gray-600'
          }`}>
            {(isLastMessageNew || totalUnreadCount > 0) && !isActive && (
              <span className={`inline-block w-2 h-2 rounded-full mr-2 animate-pulse ${
                isLastMessageNew ? 'bg-blue-500' : 'bg-orange-500'
              }`}></span>
            )}
            {getLastMessagePreview(conversation)}
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className={`w-3 h-3 ${
                isActive ? 'text-green-100' : 
                isLastMessageNew ? 'text-blue-500' : 
                totalUnreadCount > 0 ? 'text-orange-500' : 'text-gray-400'
              }`} />
              <span className={`text-xs ${
                isActive ? 'text-green-100' : 
                isLastMessageNew ? 'text-blue-600 font-medium' : 
                totalUnreadCount > 0 ? 'text-orange-600 font-medium' : 'text-gray-400'
              }`}>
                {conversation.last_message && conversation.last_message.timestamp
                ? formatRelativeTime(new Date(conversation.last_message.timestamp * 1000).toISOString())
                : 'No messages'
                }

              </span>
            </div>
            <div className="flex items-center gap-1">
              <MessageCircle className={`w-3 h-3 ${
                isActive ? 'text-green-100' : 
                newMessagesInConversation > 0 ? 'text-blue-600' : 
                totalUnreadCount > 0 ? 'text-orange-600' : 'text-gray-400'
              }`} />
              <span className={`text-xs ${
                isActive ? 'text-green-100' : 
                newMessagesInConversation > 0 ? 'text-blue-600 font-medium' : 
                totalUnreadCount > 0 ? 'text-orange-600 font-medium' : 'text-gray-400'
              }`}>
                {conversation.messages.length}
              </span>
            </div>
          </div>
        </div>
        
        {/* Enhanced unread count with different styles */}
        <div className="flex flex-col items-end gap-1">
          {/* Total unread count - Primary indicator */}
          {totalUnreadCount > 0 && (
            <div className={`${
              isActive ? 'bg-white text-[#25D366]' : 
              hasUnreadFromOthers ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'
            } text-xs rounded-full px-2 py-1 min-w-[24px] text-center font-bold shadow-lg border-2 border-white`}>
              {totalUnreadCount}
            </div>
          )}
          
          {/* New messages count indicator */}
          {newMessagesInConversation > 0 && (
            <div className={`${
              isActive ? 'bg-yellow-300 text-[#25D366]' : 'bg-blue-500 text-white'
            } text-[10px] rounded-full px-1.5 py-0.5 min-w-[18px] text-center font-bold animate-pulse shadow-md`}>
              +{newMessagesInConversation}
            </div>
          )}

          {/* Unread from others indicator (if different from total) */}
          {unreadFromOthers > 0 && unreadFromOthers !== totalUnreadCount && (
            <div className={`${
              isActive ? 'bg-red-300 text-[#25D366]' : 'bg-red-600 text-white'
            } text-[9px] rounded-full px-1 py-0.5 min-w-[16px] text-center font-bold`}>
              {unreadFromOthers}
            </div>
          )}
        </div>
      </div>
      
      {/* Bottom border animation for unread messages */}
      {(newMessagesInConversation > 0 || totalUnreadCount > 0) && !isActive && (
        <div className={`absolute bottom-0 left-0 right-0 h-1 animate-pulse ${
          newMessagesInConversation > 0 
            ? 'bg-gradient-to-r from-blue-500 to-green-500' 
            : 'bg-gradient-to-r from-orange-400 to-red-500'
        }`}></div>
      )}

      {/* Side indicator for high priority unread messages */}
      {totalUnreadCount > 5 && (
        <div className={`absolute left-0 top-1/2 transform -translate-y-1/2 w-1 h-8 rounded-r-full ${
          hasUnreadFromOthers ? 'bg-red-500' : 'bg-orange-500'
        } animate-pulse`}></div>
      )}
    </div>
  );
});

ConversationItem.displayName = 'ConversationItem';