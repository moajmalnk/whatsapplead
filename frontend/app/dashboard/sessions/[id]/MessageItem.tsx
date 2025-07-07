import React, { memo } from 'react';
import { MediaContent } from './MediaContent';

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

interface MessageItemProps {
  message: Message;
  isNew: boolean;
  showGroupSender: boolean;
  onModalImage: (url: string) => void;
}

const formatTimestamp = (timestamp: number) => {
  return new Date(timestamp * 1000).toLocaleString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    day: 'numeric',
    hour12: true
  });
};

export const MessageItem = memo(({ message, isNew, showGroupSender, onModalImage }: MessageItemProps) => {
  const isFromMe = message.from_me === 1;
  
  return (
    <div className={`flex ${isFromMe ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-xs lg:max-w-md xl:max-w-lg rounded-2xl p-3 relative transition-all duration-200 ${
          isFromMe
            ? 'bg-[#25D366] text-white rounded-br-sm'
            : 'bg-white text-gray-800 border border-gray-200 rounded-bl-sm shadow-sm'
        } ${isNew ? 'ring-2 ring-blue-400 ring-opacity-50 animate-pulse' : ''}`}
      >
        {/* New message indicator */}
        {isNew && (
          <div className="absolute -top-1 -right-1">
            <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
          </div>
        )}

        {/* Group sender name */}
        {!isFromMe && showGroupSender && message.sender_name && (
          <div className="text-xs font-medium mb-2 text-[#25D366] border-b border-gray-200 pb-1">
            {message.sender_name}
          </div>
        )}

        {/* Message content */}
        <div className="break-words">
          <MediaContent 
            message={message} 
            isFromMe={isFromMe}
            onModalImage={onModalImage}
          />
        </div>

        {/* Message metadata */}
        <div className={`flex items-center justify-between mt-2 text-xs ${
          isFromMe ? 'text-green-100' : 'text-gray-500'
        }`}>
          <span>{formatTimestamp(message.timestamp)}</span>
          <div className="flex items-center gap-1">
            {message.is_group_msg === 1 && (
              <span className="bg-blue-500 text-white px-1 py-0.5 rounded text-[10px]">
                Group
              </span>
            )}
            <span className="capitalize text-[10px]">{message.direction}</span>
          </div>
        </div>
      </div>
    </div>
  );
});

MessageItem.displayName = 'MessageItem';