'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, Plus, Search } from 'lucide-react';
import { toast } from 'react-toastify';
import ConversationList from '@/components/messaging/ConversationList';
import MessageThread from '@/components/messaging/MessageThread';
import NewConversationModal from '@/components/messaging/NewConversationModal';

export default function InboxPanel({ session, currentUser, allowNewConversation = false }) {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewConversationModal, setShowNewConversationModal] = useState(false);

  useEffect(() => {
    if (session?.accessToken) {
      fetchConversations();
    }
  }, [session?.accessToken]);

  const fetchConversations = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/conversations/`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        setError('Failed to fetch conversations');
        return;
      }

      const data = await response.json();
      const list = Array.isArray(data) ? data : data.results || [];
      setConversations(list);
    } catch (fetchError) {
      console.error('Error fetching conversations:', fetchError);
      setError(fetchError.message || 'Failed to fetch conversations');
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (conversationId) => {
    try {
      setMessagesLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${conversationId}/messages/`, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        setError('Failed to fetch messages');
        return;
      }

      const data = await response.json();
      setMessages(Array.isArray(data) ? data : data.results || []);
      await markConversationAsRead(conversationId);
    } catch (fetchError) {
      console.error('Error fetching messages:', fetchError);
      setError(fetchError.message || 'Failed to fetch messages');
    } finally {
      setMessagesLoading(false);
    }
  };

  const markConversationAsRead = async (conversationId) => {
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${conversationId}/mark_as_read/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      setConversations((prev) =>
        prev.map((conv) => (conv.id === conversationId ? { ...conv, unread_count: 0 } : conv))
      );
    } catch (markError) {
      console.error('Error marking conversation as read:', markError);
    }
  };

  const handleSelectConversation = (conversation) => {
    setSelectedConversation(conversation);
    fetchMessages(conversation.id);
  };

  const handleSendMessage = async (messageData) => {
    if (!selectedConversation) return;

    try {
      const formData = new FormData();
      formData.append('content', messageData.content);
      if (messageData.attachment) {
        formData.append('attachment', messageData.attachment);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${selectedConversation.id}/send/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        setError('Failed to send message');
        return;
      }

      await fetchMessages(selectedConversation.id);
      await fetchConversations();
    } catch (sendError) {
      console.error('Error sending message:', sendError);
      setError(sendError.message || 'Failed to send message');
    }
  };

  const handleFlagMessage = async (message) => {
    if (!selectedConversation) return;

    try {
      const reason = prompt('Please provide a reason for flagging this message:');
      if (!reason) return;

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${selectedConversation.id}/messages/${message.id}/flag_message/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({ reason }),
        }
      );

      if (!response.ok) {
        setError('Failed to flag message');
        return;
      }

      toast.success('Message flagged successfully');
      fetchMessages(selectedConversation.id);
    } catch (flagError) {
      console.error('Error flagging message:', flagError);
      setError(flagError.message || 'Failed to flag message');
    }
  };

  const handleFlagConversation = async (conversation) => {
    try {
      const reason = prompt('Please provide a reason for flagging this conversation:');
      if (!reason) return;

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${conversation.id}/flag_conversation/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ reason }),
      });

      if (!response.ok) {
        setError('Failed to flag conversation');
        return;
      }

      toast.success('Conversation flagged successfully');
      fetchConversations();
    } catch (flagError) {
      console.error('Error flagging conversation:', flagError);
      setError(flagError.message || 'Failed to flag conversation');
    }
  };

  const handleArchiveConversation = async (conversation) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/${conversation.id}/archive/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        setError('Failed to archive conversation');
        return;
      }

      await fetchConversations();
      if (selectedConversation?.id === conversation.id) {
        setSelectedConversation(null);
        setMessages([]);
      }
    } catch (archiveError) {
      console.error('Error archiving conversation:', archiveError);
      setError(archiveError.message || 'Failed to archive conversation');
    }
  };

  const handleCreateConversation = async (conversationData) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/messages/conversations/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(conversationData),
      });

      if (!response.ok) {
        setError('Failed to create conversation');
        return;
      }

      const newConversation = await response.json();
      await fetchConversations();
      setSelectedConversation(newConversation);
      await fetchMessages(newConversation.id);
      setShowNewConversationModal(false);
    } catch (createError) {
      console.error('Error creating conversation:', createError);
      setError(createError.message || 'Failed to create conversation');
    }
  };

  const filteredConversations = conversations.filter((conv) => {
    const participant = conv.other_participant?.name?.toLowerCase() || '';
    const listing = conv.listing_info?.title?.toLowerCase() || '';
    const query = searchTerm.toLowerCase();
    return participant.includes(query) || listing.includes(query);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-blue-600" />
            Inbox
          </h2>
          <p className="text-sm text-gray-600">Manage your conversations in one place</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search conversations..."
              className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          {allowNewConversation && (
            <button
              onClick={() => setShowNewConversationModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              New Message
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          {loading ? (
            <div className="bg-white rounded-xl shadow-lg p-8 text-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Loading conversations...</p>
            </div>
          ) : (
            <ConversationList
              conversations={filteredConversations}
              selectedConversation={selectedConversation}
              onSelectConversation={handleSelectConversation}
              onFlagConversation={handleFlagConversation}
              onArchiveConversation={handleArchiveConversation}
              currentUser={currentUser}
            />
          )}
        </div>
        <div className="lg:col-span-2">
          <MessageThread
            conversation={selectedConversation}
            messages={messages}
            currentUser={currentUser}
            onSendMessage={handleSendMessage}
            onFlagMessage={handleFlagMessage}
            loading={messagesLoading}
          />
        </div>
      </div>

      {allowNewConversation && (
        <NewConversationModal
          isOpen={showNewConversationModal}
          onClose={() => setShowNewConversationModal(false)}
          onCreateConversation={handleCreateConversation}
          currentUser={currentUser}
          session={session}
        />
      )}
    </div>
  );
}
