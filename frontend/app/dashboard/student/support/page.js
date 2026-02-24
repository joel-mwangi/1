'use client';

import { toast } from 'react-toastify';
import { getFriendlyErrorMessage } from '@/utils/errorHandling';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import TicketList from '@/components/support/TicketList';
import TicketDetail from '@/components/support/TicketDetail';
import { studentSidebarItems } from '../page';
import { 
  Ticket, 
  Plus, 
  HelpCircle, 
  MessageSquare, 
  Clock, 
  CheckCircle2,
  AlertTriangle,
  Search,
  BookOpen
} from 'lucide-react';

export default function SupportPage() {
  const { data: session } = useSession();
  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketMessages, setTicketMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [error, setError] = useState('');
  const [showNewTicketForm, setShowNewTicketForm] = useState(false);
  const [categories, setCategories] = useState([]);
  const [knowledgeBase, setKnowledgeBase] = useState([]);
  const [showKnowledgeBase, setShowKnowledgeBase] = useState(false);

  const [newTicket, setNewTicket] = useState({
    title: '',
    description: '',
    ticket_type: 'other',
    priority: 'medium',
    category: '',
    tags: []
  });

  useEffect(() => {
    if (session) {
      fetchTickets();
      fetchCategories();
      fetchKnowledgeBase();
    }
  }, [session]);

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/my_tickets/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      if (!response.ok) {
        setError('Failed to fetch tickets');
        setTickets([]);
        return;
      }
      const data = await response.json();
      
      // Ensure data is an array
      if (Array.isArray(data)) {
        setTickets(data);
      } else if (data.results && Array.isArray(data.results)) {
        // Handle paginated response
        setTickets(data.results);
      } else {
        console.warn('Unexpected API response format:', data);
        setTickets([]);
      }
    } catch (error) {
      console.error('Error fetching tickets:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      setTickets([]); // Ensure tickets is always an array
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/categories/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        setCategories(data);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const fetchKnowledgeBase = async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/knowledge-base/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        setKnowledgeBase(data.results || data);
      }
    } catch (error) {
      console.error('Error fetching knowledge base:', error);
    }
  };

  const fetchTicketMessages = async (ticketId) => {
    try {
      setMessagesLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/${ticketId}/`, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
      
      if (!response.ok) {
        setError('Failed to fetch ticket details');
        return;
      }
      const data = await response.json();
      setTicketMessages(data.messages || []);
    } catch (error) {
      console.error('Error fetching ticket messages:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleSelectTicket = (ticket) => {
    setSelectedTicket(ticket);
    fetchTicketMessages(ticket.id);
  };

  const handleCreateTicket = async () => {
    if (!newTicket.title.trim() || !newTicket.description.trim()) {
      setError('Please fill in all required fields');
      return;
    }

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(newTicket),
      });

      if (!response.ok) {
        setError('Failed to create ticket');
        return;
      }
      
      const createdTicket = await response.json();
      setTickets(prev => [createdTicket, ...prev]);
      setNewTicket({
        title: '',
        description: '',
        ticket_type: 'other',
        priority: 'medium',
        category: '',
        tags: []
      });
      setShowNewTicketForm(false);
      setSelectedTicket(createdTicket);
      fetchTicketMessages(createdTicket.id);
    } catch (error) {
      console.error('Error creating ticket:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleSendMessage = async (messageData) => {
    if (!selectedTicket) return;

    try {
      const formData = new FormData();
      formData.append('content', messageData.content);
      if (messageData.attachment) {
        formData.append('attachment', messageData.attachment);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/${selectedTicket.id}/add_message/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        setError('Failed to send message');
        return;
      }
      
      // Refresh messages and tickets
      await fetchTicketMessages(selectedTicket.id);
      await fetchTickets();
    } catch (error) {
      console.error('Error sending message:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleUpdateTicket = async (updateData) => {
    if (!selectedTicket) return;

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/${selectedTicket.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(updateData),
      });

      if (!response.ok) {
        setError('Failed to update ticket');
        return;
      }
      
      const updatedTicket = await response.json();
      setSelectedTicket(updatedTicket);
      setTickets(prev => prev.map(t => t.id === updatedTicket.id ? updatedTicket : t));
    } catch (error) {
      console.error('Error updating ticket:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleCloseTicket = async (ticketId) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/${ticketId}/close_ticket/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          resolution_notes: 'Closed by user'
        }),
      });

      if (!response.ok) {
        setError('Failed to close ticket');
        return;
      }
      
      await fetchTickets();
      if (selectedTicket?.id === ticketId) {
        await fetchTicketMessages(ticketId);
      }
    } catch (error) {
      console.error('Error closing ticket:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  const handleReopenTicket = async (ticketId) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/support-tickets/tickets/${ticketId}/reopen_ticket/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });

      if (!response.ok) {
        setError('Failed to reopen ticket');
        return;
      }
      
      await fetchTickets();
      if (selectedTicket?.id === ticketId) {
        await fetchTicketMessages(ticketId);
      }
    } catch (error) {
      console.error('Error reopening ticket:', error);
      setError(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
      toast.error(getFriendlyErrorMessage(error, 'Something went wrong. Please try again.'));
    }
  };

  if (!session) {
    return (
      <DashboardLayout sidebarItems={studentSidebarItems}>
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout sidebarItems={studentSidebarItems}>
      <div className="p-6">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-3">
              <HelpCircle className="w-8 h-8 text-blue-600" />
              Support Center
            </h1>
            <p className="text-gray-600">Get help with your account, bookings, and platform issues</p>
          </div>

          <div className="flex items-center space-x-4">
            <button
              onClick={() => setShowKnowledgeBase(!showKnowledgeBase)}
              className="px-4 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors flex items-center gap-2"
            >
              <BookOpen className="w-4 h-4" />
              Knowledge Base
            </button>
            <button
              onClick={() => setShowNewTicketForm(true)}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md flex items-center gap-2 font-medium"
            >
              <Plus className="w-4 h-4" />
              New Ticket
            </button>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Tickets</p>
                <p className="text-2xl font-bold text-gray-900">{tickets.length}</p>
              </div>
              <Ticket className="w-8 h-8 text-blue-600" />
            </div>
          </div>
          
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Open Tickets</p>
                <p className="text-2xl font-bold text-blue-600">
                  {tickets.filter(t => ['open', 'in_progress', 'waiting_user'].includes(t.status)).length}
                </p>
              </div>
              <Clock className="w-8 h-8 text-blue-600" />
            </div>
          </div>
          
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Resolved</p>
                <p className="text-2xl font-bold text-green-600">
                  {tickets.filter(t => t.status === 'resolved').length}
                </p>
              </div>
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
          </div>
          
          <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Urgent</p>
                <p className="text-2xl font-bold text-red-600">
                  {tickets.filter(t => t.priority === 'urgent').length}
                </p>
              </div>
              <AlertTriangle className="w-8 h-8 text-red-600" />
            </div>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-lg">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-500" />
              </div>
              <div className="ml-3">
                <p className="text-red-800 font-medium">Error</p>
                <p className="text-red-600 text-sm mt-1">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Knowledge Base */}
        {showKnowledgeBase && (
          <div className="mb-8 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-green-50 to-green-100">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-green-600" />
                  Knowledge Base
                </h2>
                <button
                  onClick={() => setShowKnowledgeBase(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="p-6">
              {knowledgeBase.length === 0 ? (
                <p className="text-gray-500 text-center py-8">No articles available</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {knowledgeBase.slice(0, 6).map((article) => (
                    <div key={article.id} className="p-4 border border-gray-200 rounded-lg hover:shadow-md transition-shadow">
                      <h3 className="font-semibold text-gray-900 mb-2">{article.title}</h3>
                      <p className="text-sm text-gray-600 mb-3 line-clamp-2">{article.meta_description}</p>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500">{article.category_name}</span>
                        <button className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                          Read More
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Tickets List */}
          <div className="lg:col-span-1">
            <TicketList
              tickets={tickets}
              selectedTicket={selectedTicket}
              onSelectTicket={handleSelectTicket}
              onCreateTicket={() => setShowNewTicketForm(true)}
              currentUser={session.user}
              loading={loading}
            />
          </div>

          {/* Ticket Detail */}
          <div className="lg:col-span-2">
            <TicketDetail
              ticket={selectedTicket}
              messages={ticketMessages}
              currentUser={session.user}
              onSendMessage={handleSendMessage}
              onUpdateTicket={handleUpdateTicket}
              onCloseTicket={handleCloseTicket}
              onReopenTicket={handleReopenTicket}
              loading={messagesLoading}
            />
          </div>
        </div>

        {/* New Ticket Modal */}
        {showNewTicketForm && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-xl font-semibold text-gray-900">Create New Support Ticket</h3>
              </div>
              
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newTicket.title}
                    onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })}
                    placeholder="Brief description of your issue"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={newTicket.description}
                    onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })}
                    placeholder="Detailed description of your issue..."
                    rows="4"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
                    <select
                      value={newTicket.ticket_type}
                      onChange={(e) => setNewTicket({ ...newTicket, ticket_type: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="technical">Technical Issue</option>
                      <option value="payment">Payment Issue</option>
                      <option value="account">Account Issue</option>
                      <option value="booking">Booking Issue</option>
                      <option value="verification">Verification Issue</option>
                      <option value="dispute">Dispute</option>
                      <option value="feature_request">Feature Request</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                    <select
                      value={newTicket.priority}
                      onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                {categories.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
                    <select
                      value={newTicket.category}
                      onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select a category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-gray-200 flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowNewTicketForm(false);
                    setNewTicket({
                      title: '',
                      description: '',
                      ticket_type: 'other',
                      priority: 'medium',
                      category: '',
                      tags: []
                    });
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateTicket}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Create Ticket
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

