'use client';
import { useState } from 'react';
import { 
  Ticket, 
  Clock, 
  User, 
  Calendar, 
  Tag, 
  MessageSquare, 
  Send, 
  Paperclip, 
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Edit3,
  Flag,
  Archive
} from 'lucide-react';

export default function TicketDetail({ 
  ticket, 
  messages, 
  currentUser,
  onSendMessage,
  onUpdateTicket,
  onCloseTicket,
  onReopenTicket,
  loading = false 
}) {
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [sending, setSending] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editData, setEditData] = useState({
    title: ticket?.title || '',
    description: ticket?.description || '',
    priority: ticket?.priority || 'medium'
  });

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'urgent':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'high':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'low':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'open':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'in_progress':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'waiting_user':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'resolved':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'closed':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'open':
        return <Ticket className="w-4 h-4" />;
      case 'in_progress':
        return <Clock className="w-4 h-4" />;
      case 'waiting_user':
        return <User className="w-4 h-4" />;
      case 'resolved':
        return <CheckCircle2 className="w-4 h-4" />;
      case 'closed':
        return <XCircle className="w-4 h-4" />;
      default:
        return <Ticket className="w-4 h-4" />;
    }
  };

  const formatMessageTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString();
  };

  const isOwnMessage = (message) => {
    return message.sender === currentUser?.id || message.is_own_message;
  };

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
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const handleUpdateTicket = async () => {
    try {
      await onUpdateTicket(editData);
      setShowEditForm(false);
    } catch (error) {
      console.error('Error updating ticket:', error);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!ticket) {
    return (
      <div className="flex items-center justify-center h-96 bg-white rounded-xl shadow-lg border border-gray-100">
        <div className="text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
            <Ticket className="w-10 h-10 text-gray-400" />
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">Select a ticket</h3>
          <p className="text-gray-500">Choose a ticket from the list to view details</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-emerald-50 to-emerald-100">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-xl font-bold text-gray-900">
                #{ticket.id} - {ticket.title}
              </h1>
              {ticket.is_overdue && (
                <AlertTriangle className="w-5 h-5 text-red-500" />
              )}
            </div>
            
            <p className="text-gray-600 mb-4">{ticket.description}</p>
            
            {/* Ticket metadata */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="text-gray-500">Created</p>
                  <p className="font-medium">{new Date(ticket.created_at).toLocaleDateString()}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="text-gray-500">Reporter</p>
                  <p className="font-medium">{ticket.user_name || ticket.user_email}</p>
                </div>
              </div>
              
              {ticket.assigned_to_name && (
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-gray-400" />
                  <div>
                    <p className="text-gray-500">Assigned to</p>
                    <p className="font-medium">{ticket.assigned_to_name}</p>
                  </div>
                </div>
              )}
              
              {ticket.category_name && (
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-gray-400" />
                  <div>
                    <p className="text-gray-500">Category</p>
                    <p className="font-medium">{ticket.category_name}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Status and Priority badges */}
          <div className="flex flex-col items-end space-y-2 ml-6">
            <span className={`px-3 py-1 rounded-full text-sm font-medium border flex items-center gap-2 ${getStatusColor(ticket.status)}`}>
              {getStatusIcon(ticket.status)}
              {ticket.status.replace('_', ' ')}
            </span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium border ${getPriorityColor(ticket.priority)}`}>
              {ticket.priority} priority
            </span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center justify-between mt-4">
          <div className="flex items-center space-x-2">
            {currentUser?.id === ticket.user && (
              <button
                onClick={() => setShowEditForm(!showEditForm)}
                className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm flex items-center gap-1"
              >
                <Edit3 className="w-4 h-4" />
                Edit
              </button>
            )}
            
            {ticket.status === 'closed' && currentUser?.id === ticket.user && (
              <button
                onClick={() => onReopenTicket(ticket.id)}
                className="px-3 py-1 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors text-sm"
              >
                Reopen
              </button>
            )}
            
            {ticket.status !== 'closed' && (
              <button
                onClick={() => onCloseTicket(ticket.id)}
                className="px-3 py-1 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm"
              >
                Close Ticket
              </button>
            )}
          </div>

          {/* Performance metrics */}
          <div className="flex items-center space-x-4 text-xs text-gray-500">
            {ticket.response_time_hours && (
              <div className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Response: {ticket.response_time_hours}h</span>
              </div>
            )}
            {ticket.resolution_time_hours && (
              <div className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>Resolution: {ticket.resolution_time_hours}h</span>
              </div>
            )}
          </div>
        </div>

        {/* Tags */}
        {ticket.tags && ticket.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {ticket.tags.map((tag, index) => (
              <span
                key={index}
                className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Edit form */}
      {showEditForm && (
        <div className="p-6 border-b border-gray-100 bg-yellow-50">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Edit Ticket</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <input
                type="text"
                value={editData.title}
                onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={editData.description}
                onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                rows="3"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                value={editData.priority}
                onChange={(e) => setEditData({ ...editData, priority: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={handleUpdateTicket}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Save Changes
              </button>
              <button
                onClick={() => setShowEditForm(false)}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex flex-col h-96">
        <div className="flex-1 p-6 overflow-y-auto bg-gray-50 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-500">
              <div className="text-center">
                <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-4" />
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
                            : message.is_internal
                            ? 'bg-red-100 text-red-800 border border-red-200'
                            : 'bg-white text-gray-900 border border-gray-200'
                        }`}
                      >
                        {/* Message type indicator */}
                        {message.message_type !== 'user_message' && (
                          <div className="flex items-center gap-1 text-xs mb-1 opacity-75">
                            <span>
                              {message.message_type === 'staff_response' ? '👨‍💼' : 
                               message.message_type === 'system_note' ? '🔔' : 
                               message.message_type === 'internal_note' ? '🔒' : '💬'}
                            </span>
                            <span>{message.message_type.replace('_', ' ')}</span>
                            {message.is_internal && <span>(Internal)</span>}
                          </div>
                        )}

                        {/* Sender info for staff messages */}
                        {!isOwn && showAvatar && (
                          <div className="text-xs opacity-75 mb-1">
                            {message.sender_name || message.sender_email}
                            {message.sender_role && ` (${message.sender_role})`}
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
                          <span>{formatMessageTime(message.created_at)}</span>
                          {message.edited_at && (
                            <span className="italic">(edited)</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Message input */}
        {ticket.status !== 'closed' && (
          <div className="p-6 border-t border-gray-100 bg-white">
            {attachment && (
              <div className="mb-3 p-2 bg-blue-50 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-blue-700">
                  <Paperclip className="w-4 h-4" />
                  <span>{attachment.name}</span>
                </div>
                <button
                  onClick={() => setAttachment(null)}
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
                  type="file"
                  onChange={(e) => setAttachment(e.target.files[0])}
                  className="hidden"
                  id="attachment-input"
                  accept="image/*,.pdf,.doc,.docx"
                />
                <button
                  onClick={() => document.getElementById('attachment-input').click()}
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
        )}
      </div>
    </div>
  );
}