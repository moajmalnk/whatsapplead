import React, { memo } from 'react';
import { MessageSquare, RefreshCw, Bell, BellOff, AlertCircle, MessageCircle } from 'lucide-react';
import { ConversationItem } from './ConversationItem';

interface ChatConversation {
  conversation_id: string;
  name: string;
  last_message_time: string;
  unread_count: number;
  messages: any[];
  is_group: boolean;
  has_new_messages?: boolean;
  last_message?: any;
}

interface ConversationSidebarProps {
  conversations: ChatConversation[];
  activeConversation: ChatConversation | null;
  onConversationClick: (conversation: ChatConversation) => void;
  onRefresh: () => void;
  isStreaming: boolean;
  totalMessages: number;
  newMessagesCount: number;
  newMessageIds: Set<string>;
}

export const ConversationSidebar = memo(({
  conversations,
  activeConversation,
  onConversationClick,
  onRefresh,
  isStreaming,
  totalMessages,
  newMessagesCount,
  newMessageIds
}: ConversationSidebarProps) => {
  // Calculate conversations with new messages
  const conversationsWithNewMessages = conversations.filter(conv => 
    conv.messages.some(msg => newMessageIds.has(msg.message_id))
  ).length;

  // Calculate total unread messages across all conversations
  const totalUnreadMessages = conversations.reduce((total, conv) => total + conv.unread_count, 0);

  // Calculate conversations with unread messages
  const conversationsWithUnread = conversations.filter(conv => conv.unread_count > 0).length;

  // Calculate unread messages from others (not sent by me)
  const unreadFromOthers = conversations.reduce((total, conv) => {
    return total + conv.messages.filter(msg => 
      msg.from_me === 0 && newMessageIds.has(msg.message_id)
    ).length;
  }, 0);

  return (
    <aside className="w-1/4 min-w-[320px] bg-gray-50 border-r flex flex-col fixed left-0 top-16 bottom-0 z-20">
      {/* Header - Fixed */}
      <div className="p-4 border-b bg-white shadow-sm flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold text-gray-900">
              Conversations ({conversations.length})
            </h3>
            {conversationsWithNewMessages > 0 && (
              <div className="bg-red-500 text-white text-xs rounded-full px-2 py-1 font-bold animate-pulse">
                {conversationsWithNewMessages} active
              </div>
            )}
          </div>
          <button
            onClick={onRefresh}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
        
        {/* Enhanced status indicators */}
        <div className="space-y-2">
          {/* First row - Message counts */}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <MessageCircle className="w-4 h-4 text-gray-500" />
                <span className="text-gray-600">{totalMessages} total</span>
              </div>
              
              {newMessagesCount > 0 && (
                <div className="flex items-center gap-1 bg-red-100 text-red-800 px-2 py-1 rounded-full text-xs font-medium animate-pulse">
                  <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  <span>{newMessagesCount} new</span>
                </div>
              )}
              
              {totalUnreadMessages > 0 && (
                <div className="flex items-center gap-1 bg-orange-100 text-orange-800 px-2 py-1 rounded-full text-xs font-medium">
                  <AlertCircle className="w-3 h-3" />
                  <span>{totalUnreadMessages} unread</span>
                </div>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {/* Notification status */}
              {newMessagesCount > 0 ? (
                <Bell className="w-4 h-4 text-red-500 animate-bounce" />
              ) : totalUnreadMessages > 0 ? (
                <Bell className="w-4 h-4 text-orange-500" />
              ) : (
                <BellOff className="w-4 h-4 text-gray-400" />
              )}
              
              {/* Streaming status */}
              {isStreaming && (
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-green-700 text-xs">Live</span>
                </div>
              )}
            </div>
          </div>

          {/* Second row - Conversation counts */}
          {(conversationsWithUnread > 0 || unreadFromOthers > 0) && (
            <div className="flex items-center gap-3 text-xs text-gray-600">
              {conversationsWithUnread > 0 && (
                <span className="bg-orange-50 text-orange-700 px-2 py-1 rounded">
                  {conversationsWithUnread} chats with unread
                </span>
              )}
              
              {unreadFromOthers > 0 && (
                <span className="bg-red-50 text-red-700 px-2 py-1 rounded">
                  {unreadFromOthers} from others
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Conversations List - Scrollable */}
      <div className="flex-1 overflow-y-auto">
        {conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500 p-4">
            <MessageSquare className="w-8 h-8 mb-2" />
            <p className="text-sm text-center">No conversations yet</p>
            <p className="text-xs mt-1 text-center">
              {isStreaming ? 'Waiting for messages...' : 'Start a session to see chats'}
            </p>
          </div>
        ) : (
          <div className="p-3 space-y-2">
            {/* Priority section for conversations with new messages */}
            {conversationsWithNewMessages > 0 && (
              <>
                <div className="px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 rounded-md mb-2 border border-red-200">
                  🔔 {conversationsWithNewMessages} conversation{conversationsWithNewMessages > 1 ? 's' : ''} with new messages
                </div>
                {conversations
                  .filter(conv => conv.messages.some(msg => newMessageIds.has(msg.message_id)))
                  .map((conversation) => (
                    <ConversationItem
                      key={`new-${conversation.conversation_id}`}
                      conversation={conversation}
                      isActive={activeConversation?.conversation_id === conversation.conversation_id}
                      onClick={() => onConversationClick(conversation)}
                      newMessageIds={newMessageIds}
                    />
                  ))}
                
                {/* Separator if there are other conversations */}
                {conversations.length > conversationsWithNewMessages && (
                  <div className="border-t border-gray-200 my-3">
                    <div className="px-2 py-1 text-xs font-medium text-gray-500">
                      Other conversations
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Section for conversations with unread messages (but no new messages) */}
            {conversationsWithUnread > conversationsWithNewMessages && (
              <>
                {conversationsWithNewMessages === 0 && (
                  <div className="px-3 py-2 text-xs font-semibold text-orange-600 bg-orange-50 rounded-md mb-2 border border-orange-200">
                    📬 {conversationsWithUnread} conversation{conversationsWithUnread > 1 ? 's' : ''} with unread messages
                  </div>
                )}
                {conversations
                  .filter(conv => conv.unread_count > 0 && !conv.messages.some(msg => newMessageIds.has(msg.message_id)))
                  .map((conversation) => (
                    <ConversationItem
                      key={`unread-${conversation.conversation_id}`}
                      conversation={conversation}
                      isActive={activeConversation?.conversation_id === conversation.conversation_id}
                      onClick={() => onConversationClick(conversation)}
                      newMessageIds={newMessageIds}
                    />
                  ))}
                
                {/* Separator for read conversations */}
                {conversations.some(conv => conv.unread_count === 0 && !conv.messages.some(msg => newMessageIds.has(msg.message_id))) && (
                  <div className="border-t border-gray-200 my-3">
                    <div className="px-2 py-1 text-xs font-medium text-gray-500">
                      Read conversations
                    </div>
                  </div>
                )}
              </>
            )}
            
            {/* All conversations or remaining conversations */}
            {conversations
              .filter(conv => 
                (conversationsWithNewMessages === 0 && conversationsWithUnread === 0) ||
                (!conv.messages.some(msg => newMessageIds.has(msg.message_id)) && conv.unread_count === 0)
              )
              .map((conversation) => (
                <ConversationItem
                  key={conversation.conversation_id}
                  conversation={conversation}
                  isActive={activeConversation?.conversation_id === conversation.conversation_id}
                  onClick={() => onConversationClick(conversation)}
                  newMessageIds={newMessageIds}
                />
              ))}
          </div>
        )}
      </div>
    </aside>
  );
});

ConversationSidebar.displayName = 'ConversationSidebar';