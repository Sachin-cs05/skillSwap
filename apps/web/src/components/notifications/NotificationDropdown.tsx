import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCheck, MessageSquare, UserPlus, PhoneCall } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../context/SocketContext.js';
import { apiService } from '../../services/api.js';
import { EmptyState } from '../ui/EmptyState.js';
import type { NotificationDto } from '@skillswap/shared';

export const NotificationDropdown: React.FC = () => {
  const { unreadNotificationsCount, setUnreadNotificationsCount } = useSocket();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await apiService.notifications.list(1, 20);
      if (res.data?.items) {
        setNotifications(res.data.items);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    if (!isOpen) {
      loadNotifications();
    }
    setIsOpen((prev) => !prev);
  };

  const handleMarkAllRead = async () => {
    await apiService.notifications.markAllAsRead();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
    );
    setUnreadNotificationsCount(0);
  };

  const handleNotificationClick = async (notif: NotificationDto) => {
    if (!notif.isRead) {
      await apiService.notifications.markAsRead(notif.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    }

    setIsOpen(false);

    if (notif.type === 'NEW_MESSAGE' && notif.data?.conversationId) {
      navigate(`/chat?conversationId=${notif.data.conversationId}`);
    } else if (
      notif.type === 'FRIEND_REQUEST_RECEIVED' ||
      notif.type === 'FRIEND_REQUEST_ACCEPTED'
    ) {
      navigate('/connections');
    } else if (notif.type === 'CALL_MISSED' || notif.type === 'CALL_INCOMING') {
      navigate('/chat');
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'NEW_MESSAGE':
        return <MessageSquare className="w-4 h-4 text-primary" aria-hidden="true" />;
      case 'FRIEND_REQUEST_RECEIVED':
      case 'FRIEND_REQUEST_ACCEPTED':
        return <UserPlus className="w-4 h-4 text-primary" aria-hidden="true" />;
      case 'CALL_MISSED':
      case 'CALL_INCOMING':
        return <PhoneCall className="w-4 h-4 text-primary" aria-hidden="true" />;
      default:
        return <Bell className="w-4 h-4 text-foreground-muted" aria-hidden="true" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={
          unreadNotificationsCount > 0
            ? `Notifications (${unreadNotificationsCount} unread)`
            : 'Notifications'
        }
        className="relative inline-flex items-center justify-center h-9 w-9 text-foreground-secondary hover:text-foreground hover:bg-surface-hover rounded-lg border border-transparent hover:border-border transition-colors cursor-pointer"
        title="Notifications"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadNotificationsCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground ring-2 ring-surface"
          >
            {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-elevated rounded-xl shadow-lg border border-border py-2 z-50 text-foreground animate-fade-in"
        >
          <div className="flex items-center justify-between px-4 py-2 border-b border-border">
            <h3 className="font-semibold text-foreground text-sm">Notifications</h3>
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs text-primary hover:text-primary-hover font-medium flex items-center gap-1 transition-colors hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark all as read</span>
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-border-subtle">
            {loading ? (
              <div className="p-6 text-center text-xs text-foreground-muted">Loading notifications...</div>
            ) : notifications.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Bell className="w-6 h-6" />}
                  title="No notifications yet"
                  description="You'll be alerted when partners connect or message you."
                  className="p-6! border-0 shadow-none bg-transparent"
                />
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={`w-full text-left p-3 hover:bg-surface-hover cursor-pointer flex items-start gap-3 transition-colors ${
                    !n.isRead ? 'bg-accent-subtle/40' : ''
                  }`}
                >
                  <div className="p-2 rounded-lg bg-surface border border-border shrink-0 mt-0.5">
                    {getNotificationIcon(n.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs font-semibold truncate ${!n.isRead ? 'text-foreground' : 'text-foreground-secondary'}`}>
                        {n.title}
                      </p>
                      <span className="text-[11px] text-foreground-muted shrink-0">
                        {new Date(n.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-foreground-secondary line-clamp-2 mt-0.5">{n.body}</p>
                  </div>
                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-primary shrink-0 mt-2" aria-label="Unread notification" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
