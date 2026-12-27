import React, { useState, useEffect, useRef } from 'react';
import useAuthStore from '../../context/authStore';
import api from '../../utils/api';
import Avatar from '../ui/Avatar';
import { toast } from 'react-hot-toast';
import { getSocket, initSocket } from '../../utils/socket';
import styles from './StatusPanel.module.css';
import { getCachedPageData, setCachedPageData } from '../../utils/pageDataCache';
import { Eye } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

const BG_OPTIONS = [
  'linear-gradient(135deg,#00c9b1,#1a8cff)',
  'linear-gradient(135deg,#7c5cfc,#ff4fa3)',
  'linear-gradient(135deg,#ffb830,#ff4fa3)',
  'linear-gradient(135deg,#1a8cff,#7c5cfc)',
  'linear-gradient(135deg,#00c9b1,#7c5cfc)',
  'linear-gradient(135deg,#ff6b35,#ffb830)',
];

const FILTERS = [
  { name: 'None', id: 'none', css: 'none' },
  { name: 'Vivid', id: 'vivid', css: 'contrast(1.2) saturate(1.3)' },
  { name: 'Cool', id: 'cool', css: 'hue-rotate(200deg) saturate(0.8)' },
  { name: 'Warm', id: 'warm', css: 'hue-rotate(-20deg) saturate(1.2)' },
  { name: 'B&W', id: 'bw', css: 'grayscale(1)' },
  { name: 'Blur', id: 'blur', css: 'blur(3px)' },
  { name: 'Sepia', id: 'sepia', css: 'sepia(0.8)' },
  { name: 'Invert', id: 'invert', css: 'invert(1)' },
];

const REACTION_TYPES = [
  { name: 'heart', label: 'Love' },
  { name: 'fire', label: 'Fire' },
  { name: 'laugh', label: 'Laugh' },
  { name: 'clap', label: 'Wow' },
];

function ReactionEmoji({ type, size = 22 }) {
  const sharedProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true,
    focusable: false,
  };

  if (type === 'heart') {
    return (
      <svg {...sharedProps}>
        <path d="M12 21s-8-4.8-8-11.1C4 6.3 6.1 4 8.9 4c1.5 0 2.5.8 3.1 1.8C12.6 4.8 13.6 4 15.1 4 17.9 4 20 6.3 20 9.9 20 16.2 12 21 12 21Z" fill="#FF3B67" />
        <path d="M7.2 8.3c.3-1.2 1-1.9 2.1-2.1" stroke="#FF9AAF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === 'fire') {
    return (
      <svg {...sharedProps}>
        <path d="M13.5 2.5c.5 3.6-2.7 4.6-1.2 7.1.8-1.1 1.8-1.7 3.1-2.1 2.4 2.2 3.7 4.5 3.7 7.3a7.1 7.1 0 1 1-14.2 0c0-3.3 2-6.4 5.5-9.3-.1 2.5.5 3.5 1.5 4.1.6-2.7 2.5-4.3 1.6-7.1Z" fill="#FF6A24" />
        <path d="M12.5 12.3c.3 1.6-1.2 2.2-.6 3.5.4-.5.8-.8 1.4-1 1.1 1 1.7 2 1.7 3.2a3.2 3.2 0 1 1-6.4 0c0-1.5.9-2.9 2.5-4.2 0 1.1.2 1.6.7 1.9.3-1.2 1.1-1.9.7-3.4Z" fill="#FFD34E" />
      </svg>
    );
  }

  if (type === 'laugh') {
    return (
      <svg {...sharedProps}>
        <circle cx="12" cy="12" r="10" fill="#FFD43B" />
        <path d="M7.3 9.3c.4-.8 1-1.2 1.8-1.2s1.4.4 1.8 1.2M13.1 9.3c.4-.8 1-1.2 1.8-1.2s1.4.4 1.8 1.2" stroke="#744214" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M6.8 13.1c1.2 3.1 3 4.7 5.2 4.7s4-1.6 5.2-4.7H6.8Z" fill="#7A2830" />
        <path d="M8.3 13.4h7.4c-.5 1-1.1 1.7-1.8 2.2h-3.8c-.7-.5-1.3-1.2-1.8-2.2Z" fill="#FFF4DF" />
      </svg>
    );
  }

  return (
    <svg {...sharedProps}>
      <path d="M3.3 9.2c-.8-.8-.7-2 .1-2.7.8-.7 1.9-.6 2.6.2l3.6 3.8.1-5.2c0-1.1.8-1.9 1.8-1.9s1.8.8 1.8 1.9v5l.8-5.1c.2-1 1.1-1.6 2.1-1.4 1 .2 1.6 1.1 1.4 2.1l-.6 4.6 1.3-3.7c.4-1 1.4-1.4 2.3-1 .9.4 1.3 1.4.9 2.3l-2.4 6.3c-1.2 3.2-3 4.9-6.2 4.9-2.4 0-4.2-1.1-5.8-2.9l-3.8-4.2c-.7-.8-.6-2 .2-2.7.7-.6 1.7-.6 2.4 0L3.3 9.2Z" fill="#FFC45C" />
      <path d="M4.8 8.4 8 11.8m3.1-.1.1-4.7m4 .2-.5 4.1m4 .2-1.3 3.4" stroke="#FFE6A8" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  );
}

const getReactionUserId = (reaction) =>
  reaction?.user?._id?.toString()
  || reaction?.user?.toString()
  || reaction?.userId?.toString()
  || '';

export default function StatusPanel() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedStatusId = searchParams.get('statusId');
  const cachedStatusGroups = getCachedPageData(user?._id, 'status-groups');
  const friendIds = (user?.friends || []).map(id =>
    String(typeof id === 'object' ? id._id : id)
  );
  const initialStatusGroups = (Array.isArray(cachedStatusGroups) ? cachedStatusGroups : []).filter(group =>
    friendIds.includes(String(group?.user?._id)) ||
    String(group?.user?._id) === String(user?._id)
  );
  const [statusGroups, setStatusGroups] = useState(initialStatusGroups);
  const [statusesLoading, setStatusesLoading] = useState(
    !Array.isArray(cachedStatusGroups) || initialStatusGroups.length === 0
  );
  const [viewing, setViewing] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newStatus, setNewStatus] = useState({
    type: 'text',
    content: '',
    bg: BG_OPTIONS[0],
    file: null,
    fileName: '',
    filter: 'none',
    songFile: null,
    songFileName: '',
    addSongToMedia: false,
  });
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const statusesLoadedRef = useRef(
    Array.isArray(cachedStatusGroups) && initialStatusGroups.length > 0
  );
  const handledStatusRequestRef = useRef(null);

  useEffect(() => {
    fetchStatuses();
    
    window.fetchStatuses = fetchStatuses;
    return () => { delete window.fetchStatuses; };
  }, []);
  useEffect(() => {
    if (statusesLoadedRef.current) {
      setCachedPageData(user?._id, 'status-groups', statusGroups);
    }
  }, [statusGroups, user?._id]);

  useEffect(() => {
    const socket = getSocket() || initSocket(user?._id);
    if (!socket) return undefined;

    const handleStatusViewed = ({ statusId, viewer, viewedAt }) => {
      if (!statusId || !viewer?._id) return;

      const updateStatus = (status) => {
        if (String(status._id) !== String(statusId)) return status;
        const existingRecord = (status.viewRecords || []).some(record =>
          String(record.user?._id || record.user) === String(viewer._id)
        );
        if (existingRecord) return status;

        return {
          ...status,
          views: [...(status.views || []), viewer],
          viewRecords: [
            ...(status.viewRecords || []),
            { user: viewer, viewedAt },
          ],
        };
      };

      setStatusGroups(previous =>
        previous.map(group => ({
          ...group,
          statuses: group.statuses.map(updateStatus),
        }))
      );

      setViewing(previous => {
        if (!previous) return previous;
        return {
          ...previous,
          group: {
            ...previous.group,
            statuses: previous.group.statuses.map(updateStatus),
          },
        };
      });
    };

    const handleStatusNew = (status) => {
      if (!status?._id) return;
      const ownerId = String(status.userId?._id || status.userId || '');
      const friendIds = (user?.friends || []).map(id =>
        String(typeof id === 'object' ? id._id : id)
      );
      if (
        String(ownerId) !== String(user?._id) &&
        !friendIds.includes(String(ownerId))
      ) {
        return;
      }

      setStatusGroups(previous => {
        const existing = previous.some(group =>
          String(group.user?._id) === ownerId
        );

        if (existing) {
          return previous.map(group =>
            String(group.user?._id) === ownerId
              ? {
                  ...group,
                  statuses: [
                    status,
                    ...group.statuses.filter(item =>
                      String(item._id) !== String(status._id)
                    ),
                  ].sort((a, b) =>
                    new Date(b.createdAt) - new Date(a.createdAt)
                  ),
                }
              : group
          );
        }

        return [
          {
            user: status.userId,
            statuses: [status],
          },
          ...previous,
        ];
      });
    };

    const handleStatusUpdated = (status) => {
      if (!status?._id) return;
      const update = item => String(item._id) === String(status._id) ? status : item;

      setStatusGroups(previous => previous.map(group => ({
        ...group,
        statuses: group.statuses.map(update),
      })));
      setViewing(previous => previous ? {
        ...previous,
        group: {
          ...previous.group,
          statuses: previous.group.statuses.map(update),
        },
      } : previous);
    };

    const handleStatusDeleted = ({ statusId }) => {
      if (!statusId) return;
      const remove = items => items.filter(item => String(item._id) !== String(statusId));

      setStatusGroups(previous => previous
        .map(group => ({ ...group, statuses: remove(group.statuses) }))
        .filter(group => group.statuses.length > 0));
      setViewing(previous => {
        if (!previous) return previous;
        const deletedIndex = previous.group.statuses.findIndex(
          item => String(item._id) === String(statusId)
        );
        if (deletedIndex === previous.index) {
          return null;
        }
        return {
          ...previous,
          index: deletedIndex >= 0 && deletedIndex < previous.index
            ? previous.index - 1
            : previous.index,
          group: {
            ...previous.group,
            statuses: remove(previous.group.statuses),
          },
        };
      });
    };

    socket.on('status:viewed', handleStatusViewed);
    socket.on('status:new', handleStatusNew);
    socket.on('status:updated', handleStatusUpdated);
    socket.on('status:deleted', handleStatusDeleted);
    return () => {
      socket.off('status:viewed', handleStatusViewed);
      socket.off('status:new', handleStatusNew);
      socket.off('status:updated', handleStatusUpdated);
      socket.off('status:deleted', handleStatusDeleted);
    };
  }, [user?._id]);

  const fetchStatuses = async () => {
    if (!statusesLoadedRef.current) setStatusesLoading(true);
    try {
      setError(null);
      const res = await api.get('/status');
      if (!res.data.success) {
        setError(res.data.message || 'Failed to fetch statuses');
        return;
      }

      const nextGroups = (res.data.statusGroups || []).filter(group =>
        friendIds.includes(String(group?.user?._id)) ||
        String(group?.user?._id) === String(user?._id)
      );
      statusesLoadedRef.current = true;
      setCachedPageData(user?._id, 'status-groups', nextGroups);
      setStatusGroups(nextGroups);
      setViewing(previous => {
        if (!previous) return previous;
        const currentStatusId = previous.group.statuses[previous.index]?._id;
        const stillActive = nextGroups.some(group =>
          (group.statuses || []).some(status =>
            String(status._id) === String(currentStatusId)
          )
        );
        return stillActive ? previous : null;
      });
    } catch (err) {
      console.error('Error fetching statuses:', err);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else {
        setError(err.response?.data?.message || 'Failed to fetch statuses');
      }
    } finally {
      setStatusesLoading(false);
    }
  };

  useEffect(() => {
    const expiryTimes = statusGroups.flatMap(group =>
      (group.statuses || []).map(status =>
        new Date(status.createdAt).getTime() + 24 * 60 * 60 * 1000
      )
    );
    const nextExpiry = expiryTimes
      .filter(expiry => expiry > Date.now())
      .sort((a, b) => a - b)[0];

    if (!nextExpiry) return undefined;

    const timer = setTimeout(() => {
      fetchStatuses();
    }, nextExpiry - Date.now() + 100);

    return () => clearTimeout(timer);
  }, [statusGroups]);

  const handleFileSelect = (type, file) => {
    if (!file) return;
    setNewStatus((s) => ({
      ...s,
      type,
      file,
      fileName: file.name,
    }));

    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview({
        type,
        data: e.target.result,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSongSelect = (file) => {
    if (!file) return;
    setNewStatus((s) => ({
      ...s,
      songFile: file,
      songFileName: file.name,
    }));
  };

  const postStatus = async () => {
    if (!newStatus.content.trim() && !newStatus.file) {
      setError('Please add content or upload media');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('type', newStatus.type);
      formData.append('content', newStatus.content);
      formData.append('bg', newStatus.bg);
      formData.append('filter', newStatus.filter);

      if (newStatus.file) {
        formData.append('file', newStatus.file);
      }

      if (newStatus.songFile && newStatus.addSongToMedia) {
        formData.append('songFile', newStatus.songFile);
        formData.append('songFileName', newStatus.songFileName);
      }

      const response = await api.post('/status', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
 
      if (response.data.success) {
        setShowAdd(false);
        setNewStatus({
          type: 'text',
          content: '',
          bg: BG_OPTIONS[0],
          file: null,
          fileName: '',
          filter: 'none',
          songFile: null,
          songFileName: '',
          addSongToMedia: false,
        });
        setPreview(null);
        setError(null);
        fetchStatuses();
      }
    } catch (err) {
      console.error('Error posting status:', err);
      setError(err.response?.data?.message || 'Failed to post status');
    } finally {
      setLoading(false);
    }
  };

  const openViewer = (group, index = 0) =>
    setViewing({ group, index, openedAt: Date.now() });

  useEffect(() => {
    if (!requestedStatusId) {
      handledStatusRequestRef.current = null;
      return;
    }
    if (!statusesLoadedRef.current || statusesLoading
      || handledStatusRequestRef.current === requestedStatusId) return;

    handledStatusRequestRef.current = requestedStatusId;
    const group = statusGroups.find(item =>
      item.statuses?.some(itemStatus => String(itemStatus._id) === requestedStatusId)
    );
    const statusIndex = group?.statuses.findIndex(
      itemStatus => String(itemStatus._id) === requestedStatusId
    );

    if (group && statusIndex >= 0) {
      openViewer(group, statusIndex);
    } else {
      toast.error('This status is no longer available');
    }

    setSearchParams(params => {
      const nextParams = new URLSearchParams(params);
      nextParams.delete('statusId');
      return nextParams;
    }, { replace: true });
  }, [requestedStatusId, statusGroups, statusesLoading, setSearchParams]);

  const nextStatus = () => {
    if (!viewing) return;
    const { group, index } = viewing;
    if (index < group.statuses.length - 1) {
      setViewing({ group, index: index + 1, openedAt: Date.now() });
    } else {
      setViewing(null);
    }
  };

  const prevStatus = () => {
    if (!viewing) return;
    const { group, index } = viewing;
    if (index > 0) {
      setViewing({ group, index: index - 1, openedAt: Date.now() });
    }
  };

  const currentStatus = viewing ? viewing.group.statuses[viewing.index] : null;
  const myGroup = statusGroups.find(g => g.user?._id === user?._id);
  const myStatusViewCount = myGroup?.statuses.reduce(
    (total, status) => total + (status.views || []).length,
    0
  ) || 0;
  const otherGroups = statusGroups.filter(g => g.user?._id !== user?._id);

  return (
    <div
      className={styles.statusLayout}
    >
      
      <div
        className={`${styles.statusList} ${viewing ? styles.mobileHidden : ''}`}
      >
        
        <div
          style={{
            padding: '24px 20px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border2)',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '-0.5px',
              color: 'var(--text)',
            }}
          >
            Status
          </div>
          <button
            onClick={() => setShowAdd(true)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'linear-gradient(135deg, var(--teal), var(--blue))',
              border: 'none',
              color: '#fff',
              fontSize: 22,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
              transition: 'transform 0.2s, box-shadow 0.2s',
              boxShadow: '0 4px 12px rgba(0, 201, 177, 0.2)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.08)';
              e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 201, 177, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 201, 177, 0.2)';
            }}
          >
            +
          </button>
        </div>

        
        {error && (
          <div
            style={{
              background: 'rgba(255, 79, 163, 0.15)',
              border: '1px solid rgba(255, 79, 163, 0.3)',
              color: '#ff4fa3',
              padding: '12px 16px',
              fontSize: 12,
              borderRadius: 8,
              margin: '12px',
            }}
          >
            {error}
          </div>
        )}

        
        <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 12 }}>
          
          <div style={{ padding: '12px 12px 8px' }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: 'var(--text-dim)',
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
                padding: '8px 12px',
                opacity: 0.6,
              }}
            >
              My Status
            </div>
            <div
              onClick={() => {
                if (statusesLoading) return;
                myGroup ? openViewer(myGroup) : setShowAdd(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '12px 12px',
                borderRadius: 16,
                cursor: statusesLoading ? 'default' : 'pointer',
                transition: 'all 0.2s',
                background: 'transparent',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255,255,255,.06)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <div style={{ position: 'relative' }}>
                {myGroup ? (
                   <div style={{ padding: 3, borderRadius: '50%', background: 'linear-gradient(135deg, var(--teal), var(--blue))', boxShadow: '0 0 10px rgba(0, 201, 177, 0.3)' }}>
                     <div style={{ padding: 2, borderRadius: '50%', background: 'var(--bg-card2)' }}>
                       <Avatar
                         name={user?.name}
                         src={user?.avatar}
                         size={44}
                         gradient={`${user?.avatarColor || '#00c9b1'},var(--blue)`}
                       />
                     </div>
                   </div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <Avatar
                      name={user?.name}
                      src={user?.avatar}
                      size={48}
                      gradient={`${user?.avatarColor || '#00c9b1'},var(--blue)`}
                    />
                    {!statusesLoading && <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        right: 0,
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--teal), var(--blue))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        border: '2px solid var(--bg-card2)',
                        color: '#fff',
                        fontWeight: 700,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                      }}
                    >
                      +
                    </div>}
                  </div>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text)' }}>
                  My Status
                </div>
                {!statusesLoading && (
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-dim)',
                      marginTop: 2,
                    }}
                  >
                    {myGroup
                      ? myStatusViewCount > 0
                        ? `${myStatusViewCount} views · Tap to view updates`
                        : 'Tap to view updates'
                      : 'Add to your story'}
                  </div>
                )}
              </div>
            </div>
          </div>

          
          {otherGroups.length > 0 && (
            <div style={{ padding: '12px 12px 8px' }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: 'var(--text-dim)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.8px',
                  padding: '8px 12px',
                  opacity: 0.6,
                }}
              >
                Recent Updates
              </div>
              {otherGroups.map((group, gi) => (
                <div
                  key={gi}
                  onClick={() => openViewer(group)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '12px 12px',
                    borderRadius: 16,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    background: 'transparent',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,.06)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div style={{ position: 'relative' }}>
                    <div
                      style={{
                        padding: 2.5,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--teal), var(--blue))',
                      }}
                    >
                      <div
                        style={{
                          padding: 2.5,
                          borderRadius: '50%',
                          background: 'var(--bg-card2)',
                        }}
                      >
                        <Avatar
                          name={group.user?.name}
                          src={group.user?.avatar}
                          size={42}
                          gradient={`${group.user?.avatarColor || '#00c9b1'},var(--blue)`}
                        />
                      </div>
                    </div>
                    {group.unseen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: -2,
                          right: -2,
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: '#ff4fa3',
                          border: '2px solid var(--bg-card2)',
                        }}
                      />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>
                      {group.user?.name}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--text-dim)',
                        marginTop: 2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {group.statuses.length} update{group.statuses.length > 1 ? 's' : ''} •{' '}
                      {formatAgo(group.statuses[0]?.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!statusesLoading && !error && statusGroups.length === 0 && (
            <div
              style={{
                textAlign: 'center',
                padding: '60px 20px',
                color: 'var(--text-dim)',
              }}
            >
              <div style={{ fontSize: 42, marginBottom: 12 }}>📸</div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: 6,
                }}
              >
                No updates yet
              </div>
              <div style={{ fontSize: 12 }}>Status from contacts appear here</div>
            </div>
          )}
        </div>
      </div>

      
      <div
        className={`${styles.statusCanvas} ${viewing ? styles.mobileCanvasVisible : ''}`}
      >
        {!viewing ? (
          <div style={{ textAlign: 'center', color: 'var(--text-dim)' }}>
            <div style={{ fontSize: 72, marginBottom: 20, opacity: 0.4 }}>📸</div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 20,
                fontWeight: 700,
                color: 'var(--text)',
                marginBottom: 10,
              }}
            >
              View Status Updates
            </div>
            <div style={{ fontSize: 14, marginBottom: 28 }}>
              Select a contact to view their status
            </div>
            <button
              onClick={() => setShowAdd(true)}
              style={{
                padding: '14px 32px',
                background: 'linear-gradient(135deg, var(--teal), var(--blue))',
                border: 'none',
                borderRadius: 14,
                color: '#fff',
                fontFamily: 'var(--font-display)',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: '0 6px 16px rgba(0, 201, 177, 0.2)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 8px 20px rgba(0, 201, 177, 0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 201, 177, 0.2)';
              }}
            >
              + Add Status
            </button>
          </div>
        ) : (
          <StatusViewer
            key={`${currentStatus._id}-${viewing.openedAt || 0}`}
            status={currentStatus}
            user={viewing.group.user}
            total={viewing.group.statuses.length}
            current={viewing.index}
            onNext={nextStatus}
            onPrev={prevStatus}
            onClose={() => setViewing(null)}
          />
        )}
      </div>

      
      {showAdd && (
        <AddStatusModal
          newStatus={newStatus}
          setNewStatus={setNewStatus}
          preview={preview}
          setPreview={setPreview}
          loading={loading}
          error={error}
          onPost={postStatus}
          onClose={() => {
            setShowAdd(false);
            setNewStatus({
              type: 'text',
              content: '',
              bg: BG_OPTIONS[0],
              file: null,
              fileName: '',
              filter: 'none',
              songFile: null,
              songFileName: '',
              addSongToMedia: false,
            });
            setPreview(null);
            setError(null);
          }}
          onFileSelect={handleFileSelect}
          onSongSelect={handleSongSelect}
        />
      )}
    </div>
  );
}

function AddStatusModal({
  newStatus,
  setNewStatus,
  preview,
  setPreview,
  loading,
  error,
  onPost,
  onClose,
  onFileSelect,
  onSongSelect,
}) {
  const getFilterStyle = (filterId) => {
    const filter = FILTERS.find((f) => f.id === filterId);
    return filter ? filter.css : 'none';
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 13, 26, 0.92)',
        zIndex: 500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backdropFilter: 'blur(10px)',
        animation: 'fadeIn 0.3s ease-out',
      }}
      onClick={onClose}
    >
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1.5px solid var(--border)',
          borderRadius: 28,
          padding: 32,
          width: Math.min(540, window.innerWidth - 40),
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)',
          animation: 'slideUp 0.4s ease-out',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 24,
            paddingBottom: 16,
            borderBottom: '1px solid var(--border2)',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--text)',
            }}
          >
            📸 Add Status
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,.08)',
              border: 'none',
              color: 'var(--text-dim)',
              fontSize: 24,
              cursor: 'pointer',
              width: 36,
              height: 36,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,.08)';
            }}
          >
            ✕
          </button>
        </div>

        
        {error && (
          <div
            style={{
              background: 'rgba(255, 79, 163, 0.15)',
              border: '1px solid rgba(255, 79, 163, 0.3)',
              color: '#ff4fa3',
              padding: '12px 14px',
              fontSize: 12,
              borderRadius: 10,
              marginBottom: 18,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 16 }}>⚠️</span>
            {error}
          </div>
        )}

        
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-dim)',
              marginBottom: 10,
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
            }}
          >
            Status Type
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 10,
            }}
          >
            {[
              { type: 'text', icon: '📝', label: 'Text' },
              { type: 'photo', icon: '🖼️', label: 'Photo' },
              { type: 'video', icon: '🎥', label: 'Video' },
              { type: 'song', icon: '🎵', label: 'Song' },
            ].map(({ type, icon, label }) => (
              <button
                key={type}
                onClick={() => setNewStatus((s) => ({ ...s, type }))}
                style={{
                  padding: '14px 12px',
                  borderRadius: 14,
                  background:
                    newStatus.type === type
                      ? 'linear-gradient(135deg, var(--teal), var(--blue))'
                      : 'rgba(255,255,255,.06)',
                  border: `1.5px solid ${
                    newStatus.type === type ? 'transparent' : 'var(--border2)'
                  }`,
                  color: newStatus.type === type ? '#fff' : 'var(--text)',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  transition: 'all 0.2s',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
                onMouseEnter={(e) => {
                  if (newStatus.type !== type) {
                    e.currentTarget.style.background = 'rgba(255,255,255,.1)';
                    e.currentTarget.style.borderColor = 'var(--border)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (newStatus.type !== type) {
                    e.currentTarget.style.background = 'rgba(255,255,255,.06)';
                    e.currentTarget.style.borderColor = 'var(--border2)';
                  }
                }}
              >
                <span style={{ fontSize: 20 }}>{icon}</span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        
        {newStatus.type === 'text' && (
          <>
            <div style={{ marginBottom: 18 }}>
              <div
                style={{
                  height: 200,
                  borderRadius: 18,
                  background: newStatus.bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 24,
                  position: 'relative',
                  overflow: 'hidden',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 28,
                    fontWeight: 700,
                    color: '#fff',
                    textAlign: 'center',
                    textShadow: '0 2px 8px rgba(0,0,0,.3)',
                    zIndex: 1,
                    lineHeight: 1.4,
                  }}
                >
                  {newStatus.content || 'Your status text…'}
                </div>
              </div>
            </div>

            
            <div style={{ marginBottom: 18 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--text-dim)',
                  marginBottom: 10,
                  textTransform: 'uppercase',
                  letterSpacing: '0.8px',
                }}
              >
                Background
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {BG_OPTIONS.map((bg, i) => (
                  <button
                    key={i}
                    onClick={() => setNewStatus((s) => ({ ...s, bg }))}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      background: bg,
                      cursor: 'pointer',
                      border:
                        newStatus.bg === bg
                          ? '3px solid #fff'
                          : '3px solid transparent',
                      transition: 'all 0.2s',
                      boxShadow:
                        newStatus.bg === bg
                          ? '0 0 0 2px var(--border)'
                          : 'none',
                    }}
                  />
                ))}
              </div>
            </div>

            <textarea
              value={newStatus.content}
              onChange={(e) =>
                setNewStatus((s) => ({ ...s, content: e.target.value }))
              }
              placeholder="What's on your mind?"
              rows={3}
              style={{
                width: '100%',
                background: 'rgba(255,255,255,.06)',
                border: '1.5px solid var(--border2)',
                borderRadius: 12,
                padding: 12,
                color: 'var(--text)',
                fontSize: 14,
                fontFamily: 'var(--font-body)',
                outline: 'none',
                resize: 'none',
                transition: 'all 0.2s',
                marginBottom: 18,
              }}
              onFocus={(e) => {
                e.target.style.borderColor = 'var(--teal)';
                e.target.style.background = 'rgba(0, 201, 177, 0.08)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = 'var(--border2)';
                e.target.style.background = 'rgba(255,255,255,.06)';
              }}
            />
          </>
        )}

        
        {(newStatus.type === 'photo' ||
          newStatus.type === 'video' ||
          newStatus.type === 'song') && (
          <>
            
            {preview && (
              <>
                
                <div style={{ marginBottom: 18 }}>
                  <div
                    style={{
                      borderRadius: 18,
                      background: '#000',
                      border: '1.5px solid var(--border2)',
                      padding: 0,
                      overflow: 'hidden',
                      aspectRatio: '1/1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      maxHeight: 300,
                      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)',
                    }}
                  >
                    {newStatus.type === 'photo' && (
                      <img
                        src={preview.data}
                        alt="preview"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          filter: getFilterStyle(newStatus.filter),
                          transition: 'filter 0.3s ease',
                        }}
                      />
                    )}
                    {newStatus.type === 'video' && (
                      <video
                        src={preview.data}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          filter: getFilterStyle(newStatus.filter),
                          transition: 'filter 0.3s ease',
                        }}
                        controls
                      />
                    )}
                    {newStatus.type === 'song' && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 20,
                          padding: 40,
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: 60 }}>🎵</div>
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: 16,
                            fontWeight: 700,
                            color: 'var(--text)',
                            maxWidth: 200,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {preview.name}
                        </div>
                        <audio
                          src={preview.data}
                          controls
                          style={{
                            width: '100%',
                            marginTop: 10,
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                
                <div
                  style={{
                    borderRadius: 14,
                    background: 'rgba(255,255,255,.06)',
                    border: '1.5px solid var(--border2)',
                    padding: 14,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    marginBottom: 18,
                  }}
                >
                  <div
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 10,
                      background: 'rgba(0, 201, 177, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 24,
                      flexShrink: 0,
                    }}
                  >
                    {newStatus.type === 'photo' && '🖼️'}
                    {newStatus.type === 'video' && '🎥'}
                    {newStatus.type === 'song' && '🎵'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        color: 'var(--text)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {preview.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--text-dim)',
                        marginTop: 2,
                      }}
                    >
                      Ready to post
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setNewStatus((s) => ({
                        ...s,
                        file: null,
                        fileName: '',
                      }));
                      setPreview(null);
                    }}
                    style={{
                      background: 'rgba(255, 79, 163, 0.2)',
                      border: 'none',
                      color: '#ff4fa3',
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      cursor: 'pointer',
                      fontSize: 16,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    ✕
                  </button>
                </div>
              </>
            )}

            
            {!preview && (
              <div
                style={{
                  marginBottom: 18,
                  borderRadius: 16,
                  border: '2px dashed var(--border)',
                  padding: 40,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  background: 'rgba(0, 201, 177, 0.05)',
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.currentTarget.style.borderColor = 'var(--teal)';
                  e.currentTarget.style.background = 'rgba(0, 201, 177, 0.1)';
                }}
                onDragLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.background = 'rgba(0, 201, 177, 0.05)';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file) onFileSelect(newStatus.type, file);
                }}
              >
                <div style={{ fontSize: 40, marginBottom: 12 }}>
                  {newStatus.type === 'photo' && '🖼️'}
                  {newStatus.type === 'video' && '🎥'}
                  {newStatus.type === 'song' && '🎵'}
                </div>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: 15,
                    color: 'var(--text)',
                    marginBottom: 4,
                  }}
                >
                  {newStatus.type === 'photo' && 'Drop photo here'}
                  {newStatus.type === 'video' && 'Drop video here'}
                  {newStatus.type === 'song' && 'Drop song here'}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-dim)',
                    marginBottom: 16,
                  }}
                >
                  or click to browse
                </div>
                <input
                  type="file"
                  onChange={(e) =>
                    onFileSelect(newStatus.type, e.target.files?.[0])
                  }
                  accept={
                    newStatus.type === 'photo'
                      ? 'image/*'
                      : newStatus.type === 'video'
                      ? 'video/*'
                      : 'audio/*,video/*,.mp3,.wav,.mpeg,.acc'
                  }
                  style={{ display: 'none' }}
                  id={`file-input-${newStatus.type}`}
                />
                <label
                  htmlFor={`file-input-${newStatus.type}`}
                  style={{
                    display: 'inline-block',
                    padding: '11px 24px',
                    background: 'linear-gradient(135deg, var(--teal), var(--blue))',
                    color: '#fff',
                    borderRadius: 10,
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 600,
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 201, 177, 0.2)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  Browse Files
                </label>
              </div>
            )}

            
            {(newStatus.type === 'photo' || newStatus.type === 'video') && preview && (
              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--text-dim)',
                    marginBottom: 10,
                    textTransform: 'uppercase',
                    letterSpacing: '0.8px',
                  }}
                >
                  Filters (Live Preview)
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 10,
                  }}
                >
                  {FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      onClick={() =>
                        setNewStatus((s) => ({ ...s, filter: filter.id }))
                      }
                      style={{
                        padding: '10px 8px',
                        borderRadius: 12,
                        background:
                          newStatus.filter === filter.id
                            ? 'linear-gradient(135deg, var(--teal), var(--blue))'
                            : 'rgba(255,255,255,.06)',
                        border: `1.5px solid ${
                          newStatus.filter === filter.id
                            ? 'transparent'
                            : 'var(--border2)'
                        }`,
                        color:
                          newStatus.filter === filter.id
                            ? '#fff'
                            : 'var(--text)',
                        cursor: 'pointer',
                        fontSize: 11,
                        fontWeight: 600,
                        transition: 'all 0.2s',
                      }}
                    >
                      {filter.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            
            {(newStatus.type === 'photo' || newStatus.type === 'video') && preview && (
              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '14px',
                    background: 'rgba(0, 201, 177, 0.08)',
                    border: '1.5px solid rgba(0, 201, 177, 0.3)',
                    borderRadius: 12,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onClick={() =>
                    setNewStatus((s) => ({
                      ...s,
                      addSongToMedia: !s.addSongToMedia,
                    }))
                  }
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(0, 201, 177, 0.12)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(0, 201, 177, 0.08)';
                  }}
                >
                  <input
                    type="checkbox"
                    checked={newStatus.addSongToMedia}
                    onChange={(e) =>
                      setNewStatus((s) => ({
                        ...s,
                        addSongToMedia: e.target.checked,
                      }))
                    }
                    style={{
                      width: 18,
                      height: 18,
                      cursor: 'pointer',
                      accentColor: 'var(--teal)',
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        color: 'var(--text)',
                      }}
                    >
                      🎵 Add Song Background
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--text-dim)',
                        marginTop: 2,
                      }}
                    >
                      Add background music to your media
                    </div>
                  </div>
                </div>

                
                {newStatus.addSongToMedia && (
                  <div style={{ marginTop: 14 }}>
                    {newStatus.songFile ? (
                      <div
                        style={{
                          borderRadius: 12,
                          background: 'rgba(255,255,255,.06)',
                          border: '1.5px solid var(--border2)',
                          padding: 12,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 20,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          🎵
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 12,
                              color: 'var(--text)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {newStatus.songFileName}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setNewStatus((s) => ({
                              ...s,
                              songFile: null,
                              songFileName: '',
                            }))
                          }
                          style={{
                            background: 'rgba(255, 79, 163, 0.2)',
                            border: 'none',
                            color: '#ff4fa3',
                            width: 28,
                            height: 28,
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontSize: 14,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          borderRadius: 12,
                          border: '2px dashed var(--border)',
                          padding: 16,
                          textAlign: 'center',
                          background: 'rgba(255,255,255,.03)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--text-dim)',
                            marginBottom: 10,
                          }}
                        >
                          Select a song
                        </div>
                        <input
                          type="file"
                          onChange={(e) =>
                            onSongSelect(e.target.files?.[0])
                          }
                          accept="audio/*"
                          style={{ display: 'none' }}
                          id="song-input"
                        />
                        <label
                          htmlFor="song-input"
                          style={{
                            display: 'inline-block',
                            padding: '8px 16px',
                            background: 'linear-gradient(135deg, var(--teal), var(--blue))',
                            color: '#fff',
                            borderRadius: 8,
                            cursor: 'pointer',
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        >
                          Choose Song
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        
        {newStatus.type !== 'text' && (
          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-dim)',
                marginBottom: 8,
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
              }}
            >
              Caption (Optional)
            </div>
            <textarea
              value={newStatus.content}
              onChange={(e) =>
                setNewStatus((s) => ({ ...s, content: e.target.value }))
              }
              placeholder="Add a caption..."
              rows={2}
              style={{
                width: '100%',
                background: 'rgba(255,255,255,.06)',
                border: '1.5px solid var(--border2)',
                borderRadius: 12,
                padding: 12,
                color: 'var(--text)',
                fontSize: 13,
                fontFamily: 'var(--font-body)',
                outline: 'none',
                resize: 'none',
                transition: 'all 0.2s',
              }}
              onFocus={(e) => {
                e.target.style.borderColor = 'var(--teal)';
                e.target.style.background = 'rgba(0, 201, 177, 0.08)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = 'var(--border2)';
                e.target.style.background = 'rgba(255,255,255,.06)';
              }}
            />
          </div>
        )}

        
        <div
          style={{
            display: 'flex',
            gap: 12,
            marginTop: 24,
            paddingTop: 16,
            borderTop: '1px solid var(--border2)',
          }}
        >
          <button
            onClick={onClose}
            disabled={loading}
            style={{
              flex: 1,
              padding: 12,
              background: 'rgba(255,255,255,.08)',
              border: '1.5px solid var(--border2)',
              borderRadius: 12,
              color: 'var(--text)',
              fontFamily: 'var(--font-display)',
              fontSize: 14,
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
              opacity: loading ? 0.5 : 1,
            }}
            onMouseEnter={(e) => {
              if (!loading) {
                e.currentTarget.style.background = 'rgba(255,255,255,.12)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,.08)';
            }}
          >
            Cancel
          </button>
          <button
            onClick={onPost}
            disabled={
              loading ||
              (!newStatus.content.trim() && !newStatus.file)
            }
            style={{
              flex: 1,
              padding: 12,
              background:
                loading || (!newStatus.content.trim() && !newStatus.file)
                  ? 'rgba(0, 201, 177, 0.4)'
                  : 'linear-gradient(135deg, var(--teal), var(--blue))',
              border: 'none',
              borderRadius: 12,
              color: '#fff',
              fontFamily: 'var(--font-display)',
              fontSize: 14,
              fontWeight: 700,
              cursor:
                loading || (!newStatus.content.trim() && !newStatus.file)
                  ? 'not-allowed'
                  : 'pointer',
              transition: 'all 0.2s',
              boxShadow:
                loading || (!newStatus.content.trim() && !newStatus.file)
                  ? 'none'
                  : '0 6px 16px rgba(0, 201, 177, 0.2)',
            }}
            onMouseEnter={(e) => {
              if (!(loading || (!newStatus.content.trim() && !newStatus.file))) {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow =
                  '0 8px 20px rgba(0, 201, 177, 0.3)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            {loading ? 'Posting…' : 'Post Status 🚀'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusViewer({
  status,
  user: owner,
  total,
  current,
  onNext,
  onPrev,
  onClose,
}) {
  const { user: me } = useAuthStore();
  const statusOwnerId = status?.userId?._id || status?.userId;
  const isOwnStatus = Boolean(
    me?._id && statusOwnerId && String(me._id) === String(statusOwnerId)
  );
  const [reply, setReply] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [userReaction, setUserReaction] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSeenBy, setShowSeenBy] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [progress, setProgress] = useState(0);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef(null);

  useEffect(() => {
    elapsedRef.current = 0;
    startedAtRef.current = null;
    setProgress(0);
  }, [status?._id]);

  useEffect(() => {
    if (!status?._id || showSeenBy || isReplying) {
      if (startedAtRef.current !== null) {
        elapsedRef.current += Date.now() - startedAtRef.current;
        startedAtRef.current = null;
      }
      return undefined;
    }

    const duration = 8000;
    startedAtRef.current = Date.now();
    let finishTimer = null;
    const interval = setInterval(() => {
      const elapsed = elapsedRef.current + Date.now() - startedAtRef.current;
      const nextProgress = Math.min(100, (elapsed / duration) * 100);
      setProgress(nextProgress);

      if (nextProgress >= 100) {
        clearInterval(interval);
        elapsedRef.current = duration;
        startedAtRef.current = null;
        finishTimer = setTimeout(onNext, 80);
      }
    }, 50);

    return () => {
      clearInterval(interval);
      if (startedAtRef.current !== null) {
        elapsedRef.current += Date.now() - startedAtRef.current;
        startedAtRef.current = null;
      }
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [status?._id, showSeenBy, isReplying, onNext]);

  useEffect(() => {
    const interval = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!status) return;
    setShowSeenBy(false);
  }, [status?._id]);

  useEffect(() => {
    if (!status) return;
    let currentReaction = null;
    (status.reactions || []).forEach(r => {
      if (getReactionUserId(r) === me?._id?.toString()) {
        currentReaction = r.type;
      }
    });
    setUserReaction(currentReaction);
  }, [status?.reactions, me?._id]);

  useEffect(() => {
    if (!status) return;
    const myId = me?._id?.toString();
    const ownerId = status.userId?._id?.toString() || status.userId?.toString();
    
    if (myId && ownerId && myId !== ownerId) {
       console.log(`👁️ Viewing status ${status._id} by ${ownerId}`);
       api.put(`/status/${status._id}/view`).catch(err => console.error('View tracking failed:', err));
    }
  }, [status?._id, me?._id]);

  const handleDelete = async () => {
    if (!status?._id) return;
    try {
      const res = await api.delete(`/status/${status._id}`);
      if (res.data.success) {
        setShowDeleteConfirm(false);
        onClose();

        if (typeof window.fetchStatuses === 'function') {
          window.fetchStatuses();
        }
      }
    } catch (err) {
      toast.error('Failed to delete status');
    }
  };

  const sendReply = async (e) => {
    if (e.key !== 'Enter' || !reply.trim()) return;
    e.preventDefault();
    try {
      const res = await api.post(`/status/${status._id}/reply`, { message: reply });
      if (res.data.success) {
        setReply('');
        setIsReplying(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send reply');
    }
  };

  const toggleReaction = async (type) => {
    try {
      const res = await api.put(`/status/${status._id}/reaction`, { reactionType: type });
      if (res.data.success) {
        setUserReaction(type);
      }
    } catch (err) {
      toast.error('Failed to react');
    }
  };

  const getFilterStyle = (filterId) => {
    const filter = FILTERS.find((f) => f.id === filterId);
    return filter ? filter.css : 'none';
  };


  const seenViewers = (status?.viewRecords?.length
    ? status.viewRecords
    : (status?.views || []).map(viewer => ({ user: viewer }))
  ).slice().sort((a, b) =>
    new Date(b?.viewedAt || 0) - new Date(a?.viewedAt || 0)
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: status?.bg || 'linear-gradient(135deg, var(--teal), var(--blue))',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <style>{`
        @keyframes statusViewedPanelIn {
          from { opacity: 0; transform: translateX(100%) scale(.98); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        @keyframes statusSheetBackdropIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
      {showSeenBy && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 40,
            background: 'rgba(2,8,18,.18)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
          }}
        />
      )}
      
      <div style={{ display: 'flex', gap: 4, padding: '16px 16px 8px' }}>
        {Array.from({ length: total }).map((_, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: 3.5,
              borderRadius: 2,
              background: 'rgba(255,255,255,.2)',
              overflow: 'hidden',
              transition: 'all 0.3s',
            }}
          >
            <div
              style={{
                width: i < current
                  ? '100%'
                  : i === current
                    ? `${progress}%`
                    : '0%',
                height: '100%',
                background: '#fff',
                boxShadow: i === current
                  ? '0 0 10px rgba(255,255,255,.65)'
                  : 'none',
                transition: i === current ? 'width 50ms linear' : 'width .2s ease',
              }}
            />
          </div>
        ))}
      </div>

      
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '8px 16px 16px',
        }}
      >
        <Avatar
          name={owner?.name}
          src={owner?.avatar}
          size={40}
          gradient={`${owner?.avatarColor || '#00c9b1'},var(--blue)`}
        />
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              color: '#fff',
              fontSize: 15,
            }}
          >
            {owner?.name}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.75)' }}>
            {formatAgo(status?.createdAt)}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(me?._id === owner?._id || me?._id === status?.user?._id) && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              style={{
                background: 'rgba(255,79,163,.22)',
                border: 'none',
                borderRadius: '50%',
                width: 36,
                height: 36,
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background .2s, transform .2s',
              }}
              onMouseEnter={(event) => {
                event.currentTarget.style.background = 'rgba(255,79,163,.38)';
                event.currentTarget.style.transform = 'scale(1.08)';
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.background = 'rgba(255,79,163,.22)';
                event.currentTarget.style.transform = 'scale(1)';
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v5M14 11v5" />
              </svg>
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,.2)',
              border: 'none',
              borderRadius: '50%',
              width: 36,
              height: 36,
              color: '#fff',
              fontSize: 18,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,.2)';
            }}
          >
            ✕
          </button>
        </div>
      </div>

      
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0, 
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        
        {(status?.type === 'photo' || status?.type === 'video') && status?.songUrl && (
           <audio src={status.songUrl} autoPlay loop hidden={true} />
        )}
        {status?.type === 'text' ? (
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 36,
              fontWeight: 700,
              color: '#fff',
              textAlign: 'center',
              textShadow: '0 2px 12px rgba(0,0,0,.4)',
              lineHeight: 1.5,
              maxWidth: '80%',
            }}
          >
            {status?.content}
          </div>
        ) : status?.type === 'photo' ? (
          <img
            src={status?.fileUrl}
            alt="status"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain', 
              filter: getFilterStyle(status?.filter),
              background: 'rgba(0,0,0,0.2)'
            }}
          />
        ) : status?.type === 'video' ? (
          <video
            src={status?.fileUrl}
            controls
            autoPlay
            style={{
              width: 'min(360px, 92vw)',
              height: '100%',
              objectFit: 'cover',
              filter: getFilterStyle(status?.filter),
            }}
          />
        ) : status?.type === 'song' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 30,
              padding: 40,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 80 }}>🎵</div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 20,
                fontWeight: 700,
                color: '#fff',
                textShadow: '0 2px 8px rgba(0,0,0,.4)',
                maxWidth: 300,
              }}
            >
              {status?.fileName || 'Playing...'}
            </div>
            {status?.content && (
              <div
                style={{
                  fontSize: 14,
                  color: 'rgba(255,255,255,.85)',
                  maxWidth: 300,
                  marginTop: 10
                }}
              >
                {status?.content}
              </div>
            )}
            
            {status?.fileUrl?.match(/\.(mpeg|mp4|webm|mov)$/i) ? (
              <video
                src={status?.fileUrl}
                controls
                autoPlay
                style={{
                  width: '90%',
                  borderRadius: 16,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                  marginTop: 20,
                }}
              />
            ) : (
              <audio
                src={status?.fileUrl}
                controls
                autoPlay
                style={{
                  width: '80%',
                  marginTop: 20,
                }}
              />
            )}
          </div>
        ) : null}

        
        {isOwnStatus && (
          <>
          <button
            type="button"
            aria-label={`${(status?.views || []).length} views. Open viewers`}
            style={{
              position: 'absolute',
              bottom: 20,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(255,255,255,.94)',
              border: '1px solid rgba(255,255,255,.9)',
              padding: '7px 14px',
              borderRadius: 999,
              color: '#1f2937',
              fontSize: 12,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
              zIndex: 30,
              fontFamily: 'var(--font-body)',
              boxShadow: '0 4px 14px rgba(0,0,0,.12)',
            }}
            onClick={(e) => {
              e.stopPropagation();
              setShowSeenBy(value => !value);
            }}
          >
            <Eye size={15} strokeWidth={2.2} aria-hidden="true" />
            {(status?.views || []).length} views
          </button>

          {showSeenBy && isOwnStatus && (
            <div
              role="presentation"
              onClick={() => setShowSeenBy(false)}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100000,
                display: 'flex',
                justifyContent: 'flex-end',
                animation: 'statusSheetBackdropIn .22s ease-out',
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Status viewers"
                onClick={(event) => event.stopPropagation()}
                style={{
                  width: 'min(360px, 92vw)',
                  height: '100dvh',
                  overflowY: 'auto',
                  zIndex: 1,
                  background:
                    'radial-gradient(circle at 92% 8%, rgba(26,140,255,.24), transparent 34%), radial-gradient(circle at 12% 92%, rgba(0,201,177,.16), transparent 38%), linear-gradient(180deg, rgba(12,22,38,.96), rgba(4,10,20,.98))',
                  borderLeft: '1px solid rgba(255,255,255,.18)',
                  borderRadius: 0,
                  padding: '22px 22px 18px',
                  boxShadow: '-32px 0 110px rgba(0,0,0,.72), inset 1px 0 rgba(255,255,255,.05)',
                  animation: 'statusViewedPanelIn .38s cubic-bezier(.22,.8,.3,1)',
                  pointerEvents: 'auto',
                }}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 16,
                  maxWidth: 760,
                  marginLeft: 'auto',
                  marginRight: 'auto',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 850, fontSize: 17, letterSpacing: '-.2px' }}>Viewed by</div>
                      <div style={{ color: 'rgba(255,255,255,.48)', fontSize: 11, marginTop: 4 }}>
                        {seenViewers.length} {seenViewers.length === 1 ? 'person' : 'people'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSeenBy(false)}
                    aria-label="Close seen by panel"
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      border: 'none',
                      background: 'rgba(255,255,255,.08)',
                      color: '#fff',
                      cursor: 'pointer',
                      fontSize: 17,
                      transition: 'background .2s, transform .2s',
                    }}
                    onMouseEnter={(event) => {
                      event.currentTarget.style.background = 'rgba(255,255,255,.14)';
                      event.currentTarget.style.transform = 'rotate(90deg)';
                    }}
                    onMouseLeave={(event) => {
                      event.currentTarget.style.background = 'rgba(255,255,255,.08)';
                      event.currentTarget.style.transform = 'rotate(0)';
                    }}
                  >
                    ✕
                  </button>
                </div>

                {seenViewers.length === 0 ? (
                  <div style={{
                    padding: '42px 12px',
                    color: 'rgba(255,255,255,.55)',
                    textAlign: 'center',
                    fontSize: 13,
                  }}>
                    No views yet
                  </div>
                ) : (
                  (() => {
                    const seen = new Set();
                    return seenViewers.filter(viewer => {
                      const id = String(viewer?.user?._id || viewer?._id || viewer);
                      if (seen.has(id)) return false;
                      seen.add(id);
                      return true;
                    }).map(viewer => {
                      const viewerId = String(viewer?.user?._id || viewer?._id || '');
                      const reaction = (status?.reactions || []).find(item =>
                        getReactionUserId(item) === viewerId
                      );
                      const reactionType = REACTION_TYPES.find(item => item.name === reaction?.type);

                      return (
                        <div
                          key={viewerId || String(viewer)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: '10px 0',
                            borderRadius: 0,
                            background: 'transparent',
                            border: 'none',
                            marginBottom: 0,
                            borderBottom: '1px solid rgba(255,255,255,.07)',
                            boxShadow: 'none',
                            transition: 'background .2s',
                            maxWidth: 'none',
                          }}
                        >
                        <div style={{ position: 'relative', flexShrink: 0 }}>
                          <Avatar
                            name={viewer?.user?.name || viewer?.name || 'Viewer'}
                            src={viewer?.user?.avatar || viewer?.avatar}
                            size={44}
                            gradient={`${viewer?.user?.avatarColor || viewer?.avatarColor || '#00c9b1'},var(--blue)`}
                          />
                          {reactionType && (
                            <span
                              title={reactionType.label}
                              style={{
                                position: 'absolute',
                                right: -4,
                                bottom: -4,
                                width: 27,
                                height: 27,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '50%',
                                background: '#fff',
                                fontSize: 13,
                                lineHeight: 1,
                                border: '1px solid rgba(15,23,42,.12)',
                                boxShadow: '0 2px 6px rgba(0,0,0,.2)',
                              }}
                            >
                              <ReactionEmoji type={reactionType.name} size={19} />
                            </span>
                          )}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{
                            color: '#fff',
                            fontSize: 14,
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}>
                            {viewer?.user?.name || viewer?.name || 'KimiChat user'}
                          </div>
                        </div>
                        <div style={{
                          marginLeft: 'auto',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexShrink: 0,
                        }}>
                          <span style={{
                            color: 'rgba(255,255,255,.68)',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                          title={viewer?.viewedAt
                            ? `${formatAgo(viewer.viewedAt, clock)} · ${new Date(viewer.viewedAt).toLocaleString()}`
                            : undefined}
                          >
                            {formatSeenTime(viewer?.viewedAt || viewer?.createdAt)}
                          </span>
                        </div>
                        </div>
                      );
                    });
                  })()
                )}
                <div style={{
                  marginTop: 16,
                  paddingTop: 14,
                  color: 'rgba(255,255,255,.42)',
                  fontSize: 11,
                  textAlign: 'center',
                }}>
                  Only you can see who viewed your status.
                </div>
              </div>
            </div>
          )}
          </>
        )}
      </div>

      
      
      <div
        onClick={onPrev}
        style={{
          position: 'absolute',
          top: 80,
          bottom: 80,
          left: 0,
          width: '35%',
          cursor: current > 0 ? 'pointer' : 'default',
          zIndex: 20, 
        }}
      />
      <div
        onClick={onNext}
        style={{
          position: 'absolute',
          top: 80,
          bottom: 80,
          right: 0,
          width: '35%',
          cursor: 'pointer',
          zIndex: 20, 
        }}
      />

      
      {!isOwnStatus && (
        <div className={styles.statusReplyFooter}>
          <input
            className={styles.statusReplyInput}
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
              setIsReplying(true);
            }}
            onKeyDown={sendReply}
            onFocus={() => setIsReplying(true)}
            onBlur={() => setIsReplying(false)}
            placeholder={`Reply to ${owner?.name}…`}
          />
          {REACTION_TYPES.map(({ name, label }) => {
            return (
              <button
                key={name}
                type="button"
                className={`${styles.statusReaction} ${userReaction === name ? styles.statusReactionActive : ''}`}
                onClick={() => toggleReaction(name)}
                title={label}
                aria-label={label}
              >
                <ReactionEmoji type={name} size={29} />
              </button>
            );
          })}
        </div>
      )}

      {showDeleteConfirm && (
        <div
          role="presentation"
          onClick={() => setShowDeleteConfirm(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowDeleteConfirm(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            background: 'rgba(2, 8, 18, 0.72)',
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
            animation: 'statusDeleteFade 0.18s ease-out',
          }}
        >
          <style>{`
            @keyframes statusDeleteFade {
              from { opacity: 0; }
              to { opacity: 1; }
            }
            @keyframes statusDeletePop {
              from { opacity: 0; transform: translateY(10px) scale(.97); }
              to { opacity: 1; transform: translateY(0) scale(1); }
            }
          `}</style>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-status-title"
            aria-describedby="delete-status-description"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 410,
              padding: 28,
              borderRadius: 22,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              boxShadow: '0 24px 70px rgba(0,0,0,.5)',
              textAlign: 'center',
              animation: 'statusDeletePop 0.22s ease-out',
            }}
          >
            <div style={{
              width: 62,
              height: 62,
              margin: '0 auto 18px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 27,
              color: 'var(--red)',
              background: 'rgba(255,68,68,.12)',
              border: '1px solid rgba(255,68,68,.2)',
            }}>
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18" />
                <path d="M8 6V4h8v2" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v5M14 11v5" />
              </svg>
            </div>
            <h2 id="delete-status-title" style={{
              margin: '0 0 10px',
              color: 'var(--text)',
              fontSize: 21,
              fontWeight: 700,
              fontFamily: 'var(--font-display)',
            }}>
              Delete Status?
            </h2>
            <p id="delete-status-description" style={{
              margin: '0 0 25px',
              color: 'var(--text-dim)',
              fontSize: 14,
              lineHeight: 1.65,
            }}>
              Are you sure you want to delete this status? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                style={{
                  flex: 1,
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-card2)',
                  color: 'var(--text)',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                style={{
                  flex: 1,
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'var(--red)',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 5px 14px rgba(255,68,68,.2)',
                }}
              >
                Delete Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatAgo(dateStr, now = Date.now()) {
  if (!dateStr) return '';
  const diff = now - new Date(dateStr);
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

function formatSeenTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}