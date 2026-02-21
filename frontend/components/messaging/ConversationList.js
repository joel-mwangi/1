'use client';
import { useState } from 'react';
import { MessageSquare, User, Clock, AlertTriangle, Archive } from 'lucide-react';

export default function ConversationList({ 
  conversations, 
  selectedConversation, 
  onSelectConversation,
  onFlagConversation,
  onArchiveConversation,
  currentUser 
}) {
  const [filter, setFilter] = useState('all');

  const filteredConversations = conversations.filter(conv => {
    switch (filter) {
      case 'unread':
        return conv.unread_count > 0;
      case 'flagged':
        return conv.is_flagged;
      case 'archived':
        return conv.is_archived;
      default:
        return !conv.is_archived;
    }
  });

  const getConversationTypeIcon = (type) => {
    switch (type) {
      case 'property_inquiry':
        return '🏠';
      case 'booking_related':
        return '📅';
      case 'maintenance':
        return '🔧';
      default:
        return '💬';
    }
  };

  const formatLastMessageTime = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInHours = (now - date) / (1000 * 60 * 60);

    if (diffInHours < 1) {
      return 'Just now';
    } else if (diffInHours < 24) {
      return `${Math.floor(diffInHours)}h ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      {/* Header with filters */}
      <div className="p-4 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-blue-100">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-600" />
            Conversations
          </h2>
          <span className="text-sm text-gray-600">
            {filteredConversations.length} conversations
          </span>
        </div>
        
        {/* Filter tabs */}
        <div className="flex space-x-1">
          {[
            { key: 'all', label: 'All', count: conversations.filter(c => !c.is_archived).length },
            { key: 'unread', label: 'Unread', count: conversations.filter(c => c.unread_count > 0).length },
            { key: 'flagged', label: 'Flagged', count: conversations.filter(c => c.is_flagged).length },
            { key: 'archived', label: 'Archived', count: conversations.filter(c => c.is_archived).length }
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                filter === tab.key
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-gray-600 hover:bg-blue-50'
              }`}
            >
              {tab.label} {tab.count > 0 && `(${tab.count})`}
            </button>
          ))}
        </div>
      </div>

      {/* Conversations list */}
      <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
        {filteredConversations.length === 0 ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <MessageSquare className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {filter === 'all' ? 'No conversations yet' : `No ${filter} conversations`}
            </h3>
            <p className="text-gray-500">
              {filter === 'all' 
                ? 'Start a conversation to get connected' 
                : `No conversations match the ${filter} filter`
              }
            </p>
          </div>
        ) : (
          filteredConversations.map((conversation) => (
            <div
              key={conversation.id}
              onClick={() => onSelectConversation(conversation)}
              className={`p-4 cursor-pointer hover:bg-gradient-to-r hover:from-blue-50 hover:to-blue-100 transition-all duration-200 ${
                selectedConversation?.id === conversation.id 
                  ? 'bg-gradient-to-r from-blue-100 to-blue-200 border-r-4 border-blue-500' 
                  : ''
              }`}
            >
              <div className="flex items-start space-x-3">
                {/* Avatar */}
                <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-blue-200 rounded-full flex items-center justify-center flex-shrink-0">
                  <User className="w-6 h-6 text-blue-600" />
                </div>

                {/* Conversation info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">{getConversationTypeIcon(conversation.conversation_type)}</span>
                      <p className="font-semibold text-gray-900 truncate">
                        {conversation.other_participant?.name || 'Unknown User'}
                      </p>
                      {conversation.is_flagged && (
                        <AlertTriangle className="w-4 h-4 text-red-500" />
                      )}
                    </div>
                    {conversation.last_message && (
                      <span className="text-xs text-gray-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatLastMessageTime(conversation.last_message.created_at)}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-gray-600 truncate mb-1">
                    {conversation.last_message?.content || 'No messages yet'}
                  </p>

                  {/* Property info if available */}
                  {conversation.listing_info && (
                    <p className="text-xs text-gray-500 truncate">
                      📍 {conversation.listing_info.title}
                    </p>
                  )}

                  {/* Footer with badges */}
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-full">
                        {conversation.other_participant?.role || 'user'}
                      </span>
                      {conversation.conversation_type !== 'general' && (
                        <span className="text-xs px-2 py-1 bg-blue-100 text-blue-600 rounded-full">
                          {conversation.conversation_type.replace('_', ' ')}
                        </span>
                      )}
                    </div>

                    {conversation.unread_count > 0 && (
                      <span className="bg-gradient-to-r from-red-500 to-red-600 text-white text-xs px-2 py-1 rounded-full font-semibold shadow-sm">
                        {conversation.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action buttons (show on hover) */}
              <div className="flex items-center justify-end space-x-2 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                {currentUser?.role === 'admin' && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onFlagConversation(conversation);
                      }}
                      className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                      title="Flag conversation"
                    >
                      <AlertTriangle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onArchiveConversation(conversation);
                      }}
                      className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                      title="Archive conversation"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}