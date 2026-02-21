'use client';
import { useState, useRef, useEffect } from 'react';
import { Send, Paperclip, Flag, User, Clock, CheckCircle2 } from 'lucide-react';

export default function MessageThread({ 
  conversation, 
  messages, 
  currentUser,
  onSendMessage,
  onFlagMessage,
  loading = false 
}) {
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!newMessage.trim() && !attachment) return;

    setSending(true);
    try {
      const messageData = {
        content: newMessage,
        attachment: attachment
      };

      await onSendMessage(messageData);
      setNewMessage('');
      setAttachment(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setAttachment(file);
    }
  };

  const formatMessageTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const isOwnMessage = (message) => {
    return message.sender === currentUser?.id || message.is_own_message;
  };

  const getMessageTypeIcon = (messageType) => {
    switch (messageType) {
      case 'system_note':
        return '🔔';
      case 'staff_response':
        return '👨‍💼';
      default:
        return null;
    }
  };

  if (!conversation) {
    return (
      <div className="flex items-center justify-center h-96 bg-white rounded-xl shadow-lg border border-gray-100">
        <div className="text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
            <User className="w-10 h-10 text-gray-400" />
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">Select a conversation</h3>
          <p className="text-gray-500">Choose a conversation from the list to view messages</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 to-emerald-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-100 to-emerald-200 rounded-full flex items-center justify-center">
              <User className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {conversation.other_participant?.name || 'Unknown User'}
              </h2>
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <span>{conversation.other_participant?.role || 'user'}</span>
                {conversation.listing_info && (
                  <>
                    <span>•</span>
                    <span>{conversation.listing_info.title}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Conversation actions */}
          <div className="flex items-center space-x-2">
            {conversation.conversation_type && (
              <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                {conversation.conversation_type.replace('_', ' ')}
              </span>
            )}
            {conversation.is_flagged && (
              <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium flex items-center gap-1">
                <Flag className="w-3 h-3" />
                Flagged
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex flex-col h-96">
        <div className="flex-1 p-4 overflow-y-auto bg-gray-50 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-500">
              <div className="text-center">
                <div className="w-16 h-16 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
                  <User className="w-8 h-8 text-gray-400" />
                </div>
                <p>No messages yet</p>
                <p className="text-sm">Start the conversation!</p>
              </div>
            </div>
          ) : (
            messages.map((message, index) => {
              const isOwn = isOwnMessage(message);
              const showAvatar = index === 0 || messages[index - 1].sender !== message.sender;
              
              return (
                <div
                  key={message.id}
                  className={`flex ${isOwn ? 'justify-end' : 'justify-start'} ${
                    showAvatar ? 'mt-4' : 'mt-1'
                  }`}
                >
                  <div className={`flex items-end space-x-2 max-w-xs lg:max-w-md ${
                    isOwn ? 'flex-row-reverse space-x-reverse' : ''
                  }`}>
                    {/* Avatar */}
                    {showAvatar && !isOwn && (
                      <div className="w-8 h-8 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center flex-shrink-0">
                        <User className="w-4 h-4 text-gray-600" />
                      </div>
                    )}
                    {!showAvatar && !isOwn && <div className="w-8" />}

                    {/* Message bubble */}
                    <div className="group relative">
                      <div
                        className={`px-4 py-3 rounded-2xl shadow-sm ${
                          isOwn
                            ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white'
                            : message.message_type === 'system_note'
                            ? 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                            : 'bg-white text-gray-900 border border-gray-200'
                        }`}
                      >
                        {/* Message type indicator */}
                        {message.message_type !== 'user_message' && message.message_type !== 'staff_response' && (
                          <div className="flex items-center gap-1 text-xs mb-1 opacity-75">
                            <span>{getMessageTypeIcon(message.message_type)}</span>
                            <span>{message.message_type.replace('_', ' ')}</span>
                          </div>
                        )}

                        {/* Message content */}
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {message.content}
                        </p>

                        {/* Attachment */}
                        {message.attachment && (
                          <div className="mt-2 p-2 bg-gray-100 rounded-lg">
                            <a 
                              href={message.attachment} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800"
                            >
                              <Paperclip className="w-4 h-4" />
                              View attachment
                            </a>
                          </div>
                        )}

                        {/* Message footer */}
                        <div className={`flex items-center justify-between mt-2 text-xs ${
                          isOwn ? 'text-blue-100' : 'text-gray-500'
                        }`}>
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatMessageTime(message.created_at)}</span>
                            {message.edited_at && (
                              <span className="italic">(edited)</span>
                            )}
                          </div>
                          
                          {isOwn && message.read_by_count > 0 && (
                            <div className="flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Read</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Message actions */}
                      {currentUser?.role === 'admin' && (
                        <button
                          onClick={() => onFlagMessage(message)}
                          className="absolute top-0 right-0 -mt-2 -mr-2 p-1 bg-white rounded-full shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Flag message"
                        >
                          <Flag className="w-3 h-3 text-gray-400 hover:text-red-500" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message input */}
        <div className="p-4 border-t border-gray-100 bg-white">
          {attachment && (
            <div className="mb-2 p-2 bg-blue-50 rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-blue-700">
                <Paperclip className="w-4 h-4" />
                <span>{attachment.name}</span>
              </div>
              <button
                onClick={() => {
                  setAttachment(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-blue-600 hover:text-blue-800"
              >
                ×
              </button>
            </div>
          )}

          <div className="flex items-end space-x-3">
            <div className="flex-1">
              <textarea
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Type your message... (Press Enter to send, Shift+Enter for new line)"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 bg-gray-50 hover:bg-white resize-none"
                rows="2"
                disabled={sending}
              />
            </div>

            <div className="flex items-center space-x-2">
              {/* File attachment */}
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileSelect}
                className="hidden"
                accept="image/*,.pdf,.doc,.docx"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-3 text-gray-400 hover:text-gray-600 transition-colors"
                title="Attach file"
                disabled={sending}
              >
                <Paperclip className="w-5 h-5" />
              </button>

              {/* Send button */}
              <button
                onClick={handleSendMessage}
                disabled={(!newMessage.trim() && !attachment) || sending}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md flex items-center gap-2 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sending ? 'Sending...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}