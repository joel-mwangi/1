'use client';
import { useState } from 'react';
import { 
  Ticket, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  User, 
  Calendar,
  Tag,
  MessageSquare,
  Filter,
  Search
} from 'lucide-react';

export default function TicketList({ 
  tickets, 
  selectedTicket, 
  onSelectTicket,
  onCreateTicket,
  currentUser,
  loading = false 
}) {
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('created_at');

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

  const getTicketTypeIcon = (type) => {
    switch (type) {
      case 'technical':
        return '🔧';
      case 'payment':
        return '💳';
      case 'account':
        return '👤';
      case 'booking':
        return '📅';
      case 'verification':
        return '✅';
      case 'dispute':
        return '⚖️';
      case 'feature_request':
        return '💡';
      default:
        return '❓';
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = (now - date) / (1000 * 60 * 60);

    if (diffInHours < 1) {
      return 'Just now';
    } else if (diffInHours < 24) {
      return `${Math.floor(diffInHours)}h ago`;
    } else if (diffInHours < 168) { // 7 days
      return `${Math.floor(diffInHours / 24)}d ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const filteredAndSortedTickets = (Array.isArray(tickets) ? tickets : [])
    .filter(ticket => {
      const matchesFilter = filter === 'all' || ticket.status === filter;
      const matchesSearch = ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           ticket.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           ticket.ticket_type.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesFilter && matchesSearch;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          const priorityOrder = { urgent: 4, high: 3, medium: 2, low: 1 };
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        case 'updated_at':
          return new Date(b.updated_at) - new Date(a.updated_at);
        case 'created_at':
        default:
          return new Date(b.created_at) - new Date(a.created_at);
      }
    });

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-8 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Loading tickets...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-blue-100">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <Ticket className="w-6 h-6 text-blue-600" />
            Support Tickets
          </h2>
          <button
            onClick={onCreateTicket}
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-sm hover:shadow-md flex items-center gap-2 font-medium"
          >
            <Ticket className="w-4 h-4" />
            New Ticket
          </button>
        </div>

        {/* Filters and Search */}
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search tickets..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
            />
          </div>

          {/* Status Filter */}
          <div className="relative">
            <Filter className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white"
            >
              <option value="all">All Status</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_user">Waiting for User</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
          >
            <option value="created_at">Newest First</option>
            <option value="updated_at">Recently Updated</option>
            <option value="priority">Priority</option>
          </select>
        </div>

        {/* Filter tabs */}
        <div className="flex space-x-1 mt-4">
          {[
            { key: 'all', label: 'All', count: tickets.length },
            { key: 'open', label: 'Open', count: tickets.filter(t => t.status === 'open').length },
            { key: 'in_progress', label: 'In Progress', count: tickets.filter(t => t.status === 'in_progress').length },
            { key: 'resolved', label: 'Resolved', count: tickets.filter(t => t.status === 'resolved').length }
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

      {/* Tickets List */}
      <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
        {filteredAndSortedTickets.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <Ticket className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {filter === 'all' ? 'No tickets yet' : `No ${filter} tickets`}
            </h3>
            <p className="text-gray-500 mb-4">
              {filter === 'all' 
                ? 'Create your first support ticket to get help' 
                : `No tickets match the ${filter} filter`
              }
            </p>
            {filter === 'all' && (
              <button
                onClick={onCreateTicket}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Create Ticket
              </button>
            )}
          </div>
        ) : (
          filteredAndSortedTickets.map((ticket) => (
            <div
              key={ticket.id}
              onClick={() => onSelectTicket(ticket)}
              className={`p-4 cursor-pointer hover:bg-gradient-to-r hover:from-blue-50 hover:to-blue-100 transition-all duration-200 ${
                selectedTicket?.id === ticket.id 
                  ? 'bg-gradient-to-r from-blue-100 to-blue-200 border-r-4 border-blue-500' 
                  : ''
              }`}
            >
              <div className="flex items-start space-x-4">
                {/* Ticket Type Icon */}
                <div className="w-12 h-12 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-lg">{getTicketTypeIcon(ticket.ticket_type)}</span>
                </div>

                {/* Ticket Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-gray-900 truncate">
                          #{ticket.id} - {ticket.title}
                        </h3>
                        {ticket.is_overdue && (
                          <AlertTriangle className="w-4 h-4 text-red-500" />
                        )}
                      </div>
                      <p className="text-sm text-gray-600 line-clamp-2 mb-2">
                        {ticket.description}
                      </p>
                    </div>
                    <div className="flex flex-col items-end space-y-1 ml-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(ticket.priority)}`}>
                        {ticket.priority}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border flex items-center gap-1 ${getStatusColor(ticket.status)}`}>
                        {getStatusIcon(ticket.status)}
                        {ticket.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Ticket metadata */}
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <div className="flex items-center space-x-4">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDate(ticket.created_at)}</span>
                      </div>
                      {ticket.category_name && (
                        <div className="flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          <span>{ticket.category_name}</span>
                        </div>
                      )}
                      {ticket.assigned_to_name && (
                        <div className="flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>Assigned to {ticket.assigned_to_name}</span>
                        </div>
                      )}
                    </div>
                    
                    {ticket.unread_messages_count > 0 && (
                      <div className="flex items-center gap-1 bg-red-100 text-red-700 px-2 py-1 rounded-full">
                        <MessageSquare className="w-3 h-3" />
                        <span>{ticket.unread_messages_count} new</span>
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  {ticket.tags && ticket.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {ticket.tags.slice(0, 3).map((tag, index) => (
                        <span
                          key={index}
                          className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs"
                        >
                          {tag}
                        </span>
                      ))}
                      {ticket.tags.length > 3 && (
                        <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs">
                          +{ticket.tags.length - 3} more
                        </span>
                      )}
                    </div>
                  )}

                  {/* SLA indicator */}
                  {ticket.due_date && (
                    <div className="mt-2">
                      <div className={`text-xs flex items-center gap-1 ${
                        ticket.is_overdue 
                          ? 'text-red-600' 
                          : new Date(ticket.due_date) - new Date() < 24 * 60 * 60 * 1000 
                            ? 'text-yellow-600' 
                            : 'text-gray-500'
                      }`}>
                        <Clock className="w-3 h-3" />
                        <span>
                          {ticket.is_overdue 
                            ? 'Overdue' 
                            : `Due ${formatDate(ticket.due_date)}`
                          }
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer with stats */}
      {tickets.length > 0 && (
        <div className="p-4 border-t border-gray-100 bg-gray-50">
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>
              Showing {filteredAndSortedTickets.length} of {Array.isArray(tickets) ? tickets.length : 0} tickets
            </span>
            <div className="flex items-center space-x-4">
              <span className="flex items-center gap-1">
                <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                {tickets.filter(t => t.priority === 'urgent').length} Urgent
              </span>
              <span className="flex items-center gap-1">
                <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                {tickets.filter(t => t.is_overdue).length} Overdue
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}