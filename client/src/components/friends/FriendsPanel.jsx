import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useAuthStore from '../../context/authStore';
import useChatStore from '../../context/chatStore';
import { getSocket, initSocket } from '../../utils/socket';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import Avatar from '../ui/Avatar';
import toast from 'react-hot-toast';
import { getCachedPageData, setCachedPageData } from '../../utils/pageDataCache';

export default function FriendsPanel({ onStartCall }) {
  const { user, setUser } = useAuthStore();
  const { openDirectChat } = useChatStore();
  const navigate = useNavigate();
  const cachedFriends = getCachedPageData(user?._id, 'friends');
  const cachedRequests = getCachedPageData(user?._id, 'friend-requests');
  const cachedRandomUsers = getCachedPageData(user?._id, 'random-friends');

  const [tab, setTab] = useState('list');
  const [friends, setFriends] = useState(Array.isArray(cachedFriends) ? cachedFriends : []);
  const [friendsLoading, setFriendsLoading] = useState(
    !Array.isArray(cachedFriends) || cachedFriends.length === 0
  );
  const [friendsError, setFriendsError] = useState(null);
  const [requests, setRequests] = useState(Array.isArray(cachedRequests) ? cachedRequests : []);
  const [requestsLoading, setRequestsLoading] = useState(
    !Array.isArray(cachedRequests) || cachedRequests.length === 0
  );
  const [requestsError, setRequestsError] = useState(null);
  const [randomUsers, setRandomUsers] = useState(Array.isArray(cachedRandomUsers) ? cachedRandomUsers : []);
  const [loading, setLoading] = useState(
    !Array.isArray(cachedRandomUsers) || cachedRandomUsers.length === 0
  );
  const [randomError, setRandomError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const friendsLoadedRef = useRef(Array.isArray(cachedFriends) && cachedFriends.length > 0);
  const requestsLoadedRef = useRef(Array.isArray(cachedRequests) && cachedRequests.length > 0);
  const randomLoadedRef = useRef(Array.isArray(cachedRandomUsers));
  const randomRequestRef = useRef(false);
  const searchRequestRef = useRef(0);

  
  const fetchFriends = useCallback(async () => {
    if (!friendsLoadedRef.current) {
      setFriendsLoading(true);
      setFriendsError(null);
    }
    try {
      const res = await api.get('/friends');
      const nextFriends = Array.isArray(res.data?.friends) ? res.data.friends : [];
      setCachedPageData(user?._id, 'friends', nextFriends);
      setFriends(nextFriends);
      friendsLoadedRef.current = true;
      setFriendsError(null);
    } catch (error) {
      console.error('Failed to fetch friends:', error);
      toast.error('Failed to load friends');
      setFriendsError(error.response?.data?.message || 'Failed to load friends');
      if (!friendsLoadedRef.current) setFriends([]);
    } finally {
      setFriendsLoading(false);
    }
  }, [user?._id]);

  
  const fetchRequests = useCallback(async () => {
    if (!requestsLoadedRef.current) {
      setRequestsLoading(true);
      setRequestsError(null);
    }
    try {
      const res = await api.get('/friends/requests');
      const nextRequests = Array.isArray(res.data?.requests) ? res.data.requests : [];
      setCachedPageData(user?._id, 'friend-requests', nextRequests);
      setRequests(nextRequests);
      requestsLoadedRef.current = true;
      setRequestsError(null);
    } catch (error) {
      console.error('Failed to fetch requests:', error);
      setRequestsError(error.response?.data?.message || 'Failed to load friend requests');
      if (!requestsLoadedRef.current) setRequests([]);
    } finally {
      setRequestsLoading(false);
    }
  }, [user?._id]);

  
  const fetchRandom = useCallback(async () => {
    if (randomRequestRef.current) return;
    randomRequestRef.current = true;
    setLoading(true);
    setRandomError(null);
    try {
      const res = await api.get('/users/random');
      const nextUsers = Array.isArray(res.data?.users) ? res.data.users : [];
      randomLoadedRef.current = true;
      setCachedPageData(user?._id, 'random-friends', nextUsers);
      setRandomUsers(nextUsers);
    } catch (error) {
      console.error('Failed to fetch random users:', error);
      setRandomError(error.response?.data?.message || 'Failed to load suggestions');
      if (!randomLoadedRef.current) setRandomUsers([]);
      toast.error('Failed to load suggestions');
    } finally {
      randomRequestRef.current = false;
      setLoading(false);
    }
  }, [user?._id]);

  
  const handleSearch = useCallback(async (query) => {
    setSearchQuery(query);
    const requestId = ++searchRequestRef.current;
    setSearchError(null);
    
    if (!query?.trim()) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    setSearchResults([]);
    try {
      const res = await api.get(`/users/search?q=${encodeURIComponent(query)}`);
      if (requestId !== searchRequestRef.current) return;
      setSearchResults(Array.isArray(res.data?.users) ? res.data.users : []);
    } catch (error) {
      if (requestId !== searchRequestRef.current) return;
      console.error('Search failed:', error);
      setSearchResults([]);
      setSearchError(error.response?.data?.message || 'Search failed');
    } finally {
      if (requestId === searchRequestRef.current) setSearchLoading(false);
    }
  }, []);

  
  const sendRequest = useCallback(async (userId, userName) => {
    if (!userId) {
      toast.error('Invalid user');
      return;
    }

    try {
      await api.post(`/friends/request/${userId}`);
      toast.success(`Request sent to ${userName}!`);
      setRandomUsers(prev => prev.filter(u => u._id !== userId));
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to send request';
      toast.error(message);
      console.error('Send request error:', error);
    }
  }, []);

  
  const acceptRequest = useCallback(async (fromId, fromName) => {
    if (!fromId) {
      toast.error('Invalid request');
      return;
    }

    try {
      await api.post(`/friends/accept/${fromId}`);
      toast.success(`You are now friends with ${fromName}!`);
      setRequests(prev => prev.filter(r => r.from?._id !== fromId));
      await fetchFriends();
      
      
      if (user) {
        setUser({
          ...user,
          friends: [...(user.friends || []), fromId]
        });
      }
    } catch (error) {
      toast.error('Failed to accept request');
      console.error('Accept error:', error);
    }
  }, [fetchFriends, user, setUser]);

  
  const rejectRequest = useCallback(async (fromId) => {
    if (!fromId) {
      toast.error('Invalid request');
      return;
    }

    try {
      await api.delete(`/friends/request/${fromId}`);
      setRequests(prev => prev.filter(r => r.from?._id !== fromId));
      toast.success('Request rejected');
    } catch (error) {
      toast.error('Failed to reject request');
      console.error('Reject error:', error);
    }
  }, []);

  
  const messageUser = useCallback(async (userId) => {
    if (!userId) {
      toast.error('Invalid user');
      return;
    }

    try {
      const chat = await openDirectChat(userId);
      if (chat) {
        navigate('/app/chats');
      }
    } catch (error) {
      toast.error('Failed to open chat');
      console.error('Message error:', error);
    }
  }, [openDirectChat, navigate]);

  
  useEffect(() => {
    fetchFriends();
    fetchRequests();
    fetchRandom();

    const socket = getSocket() || initSocket(user?._id);
    if (!socket) return;

    const handleFriendRequest = ({ from }) => {
      if (from?.name) {
        toast(`👥 ${from.name} sent you a friend request!`);
        fetchRequests();
      }
    };

    const handleFriendAccepted = ({ by }) => {
      if (by?.name) {
        toast.success(`🎉 ${by.name} accepted your friend request!`);
        fetchFriends();
      }
    };

    const handleFriendRemoved = ({ userId }) => {
      setFriends(previous => previous.filter(friend => String(friend._id) !== String(userId)));
      if (user) {
        setUser({
          ...user,
          friends: (user.friends || []).filter(friendId => String(friendId) !== String(userId)),
        });
      }
    };

    const handleUserStatus = ({ userId, isOnline, lastSeen }) => {
      setFriends(previous => previous.map(friend =>
        String(friend._id) === String(userId)
          ? { ...friend, isOnline, lastSeen: lastSeen || friend.lastSeen }
          : friend
      ));
    };

    socket.on('friend:request', handleFriendRequest);
    socket.on('friend:accepted', handleFriendAccepted);
    socket.on('friend:removed', handleFriendRemoved);
    socket.on('user:status', handleUserStatus);

    return () => {
      socket.off('friend:request', handleFriendRequest);
      socket.off('friend:accepted', handleFriendAccepted);
      socket.off('friend:removed', handleFriendRemoved);
      socket.off('user:status', handleUserStatus);
    };
  }, [fetchFriends, fetchRequests, fetchRandom, user, setUser]);

  useEffect(() => {
    if (friendsLoadedRef.current) {
      setCachedPageData(user?._id, 'friends', friends);
    }
    if (requestsLoadedRef.current) {
      setCachedPageData(user?._id, 'friend-requests', requests);
    }
    if (randomLoadedRef.current) {
      setCachedPageData(user?._id, 'random-friends', randomUsers);
    }
  }, [friends, requests, randomUsers, user?._id]);

  
  const filteredFriends = useMemo(() => {
    if (!searchQuery?.trim()) return friends;
    const query = searchQuery.toLowerCase();
    return friends.filter(f => 
      f?.name?.toLowerCase().includes(query) || 
      f?.username?.toLowerCase().includes(query)
    );
  }, [friends, searchQuery]);

  if (!user) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-dim)'
      }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      overflow: 'hidden'
    }}>
      
      <div style={{
        padding: '20px 24px 0',
        background: 'var(--bg-card)',
        borderBottom: '1px solid var(--border2)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16
        }}>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 22,
            fontWeight: 700,
            margin: 0
          }}>
            Friends
          </h1>
          <button
            onClick={() => setTab('add')}
            aria-label="Add friend"
            style={{
              padding: '8px 18px',
              background: 'linear-gradient(90deg, var(--teal), var(--blue))',
              border: 'none',
              borderRadius: 10,
              color: '#fff',
              fontFamily: 'var(--font-display)',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
            + Add Friend
          </button>
        </div>

        
        <div style={{ display: 'flex', gap: 10 }}>
          {[
            { key: 'list', label: 'Friends', count: friendsLoading && friends.length === 0 ? null : friends.length },
            { key: 'requests', label: 'Requests', count: requestsLoading && requests.length === 0 ? null : requests.length },
            { key: 'random', label: 'Discover', count: null },
          ].map(({ key, label, count }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              aria-current={tab === key ? 'page' : undefined}
              aria-label={label + (count !== null && count > 0 ? `, ${count} items` : '')}
              style={{
                padding: '10px 20px',
                borderRadius: '12px 12px 0 0',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
                border: 'none',
                transition: 'all 0.2s',
                background: tab === key ? 'var(--bg-dark)' : 'transparent',
                color: tab === key ? 'var(--teal)' : 'var(--text-dim)',
                borderBottom: tab === key ? '2px solid var(--teal)' : '2px solid transparent'
              }}>
              {label}
              {count !== null && count > 0 && (
                <span style={{
                  marginLeft: 6,
                  background: key === 'requests' ? 'var(--pink, #ff4fa3)' : 'var(--teal, #00c9b1)',
                  color: '#fff',
                  borderRadius: 10,
                  padding: '1px 7px',
                  fontSize: 11
                }}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      
      <div style={{
        flex: 1,
        overflowY: 'auto',
        background: 'var(--bg-dark)'
      }}>

        
        {tab === 'list' && (
          <div style={{
            maxWidth: 700,
            margin: '0 auto',
            padding: '20px 24px'
          }}>
            <div style={{ position: 'relative', marginBottom: 20 }}>
              <span style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-dim)',
                pointerEvents: 'none'
              }}>
                🔍
              </span>
              <input
                value={searchQuery}
                onChange={e => handleSearch(e.target.value)}
                placeholder="Search friends…"
                aria-label="Search friends"
                style={{
                  width: '100%',
                  background: 'var(--bg-card2)',
                  border: '1.5px solid var(--border2)',
                  borderRadius: 14,
                  padding: '12px 14px 12px 40px',
                  color: 'var(--text)',
                  fontSize: 14,
                  outline: 'none',
                  fontFamily: 'var(--font-body)',
                  transition: 'border 0.2s'
                }}
                onFocus={e => e.target.style.borderColor = 'var(--teal)'}
                onBlur={e => e.target.style.borderColor = 'var(--border2)'}
              />
            </div>

            {friendsError && friends.length > 0 && (
              <LoadError message={friendsError} onRetry={fetchFriends} />
            )}
            {friendsError && friends.length === 0 ? (
              <LoadError message={friendsError} onRetry={fetchFriends} />
            ) : filteredFriends.length > 0 ? (
              filteredFriends.map(friend => (
                <FriendCard
                  key={friend._id}
                  user={friend}
                  actions={[
                    {
                      icon: '💬',
                      label: 'Message',
                      color: 'rgba(26,140,255,.15)',
                      textColor: 'var(--blue)',
                      onClick: () => messageUser(friend._id)
                    },
                    {
                      icon: '📞',
                      label: 'Call',
                      color: 'rgba(0,201,177,.15)',
                      textColor: 'var(--teal)',
                      onClick: () => onStartCall?.(friend, 'audio')
                    },
                    {
                      icon: '📹',
                      label: 'Video',
                      color: 'rgba(124,92,252,.15)',
                      textColor: 'var(--purple)',
                      onClick: () => onStartCall?.(friend, 'video')
                    },
                  ]}
                />
              ))
            ) : !friendsLoading && (
              <EmptyState
                icon="👥"
                title={searchQuery ? 'No friends found' : 'No friends yet'}
                subtitle={searchQuery ? `No results for "${searchQuery}"` : 'Discover people in the Discover tab!'}
              />
            )}
          </div>
        )}

        
        {tab === 'requests' && (
          <div style={{
            maxWidth: 700,
            margin: '0 auto',
            padding: '20px 24px'
          }}>
            <h2 style={{
              fontFamily: 'var(--font-display)',
              fontSize: 16,
              fontWeight: 700,
              marginBottom: 16,
              color: 'var(--text-dim)',
              margin: 0
            }}>
              Pending Requests{requestsLoading ? '' : ` (${requests.length})`}
            </h2>

            {requestsError && requests.length === 0 ? (
              <LoadError message={requestsError} onRetry={fetchRequests} />
            ) : requests.length > 0 ? (
              requests.map(request => {
                if (!request?.from) return null;
                return (
                  <FriendCard
                    key={request.from._id}
                    user={request.from}
                    subtitle={`Sent ${formatAgo(request.sentAt)}`}
                    actions={[
                      {
                        icon: '✓ Accept',
                        label: '',
                        color: 'rgba(0,201,177,.15)',
                        textColor: 'var(--teal)',
                        fontSize: 14,
                        onClick: () => acceptRequest(request.from._id, request.from.name)
                      },
                      {
                        icon: '✕ Reject',
                        label: '',
                        color: 'rgba(255,68,68,.1)',
                        textColor: 'var(--red, #ff4444)',
                        fontSize: 14,
                        onClick: () => rejectRequest(request.from._id)
                      },
                    ]}
                  />
                );
              })
            ) : !requestsLoading && (
              <EmptyState
                icon="📭"
                title="No pending requests"
                subtitle="Share your profile link to get friend requests"
              />
            )}
          </div>
        )}

        
        {tab === 'random' && (
          <div style={{
            maxWidth: 700,
            margin: '0 auto',
            padding: '20px 24px'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(0,201,177,.1), rgba(26,140,255,.1))',
              border: '1px solid var(--border)',
              borderRadius: 16,
              padding: 20,
              marginBottom: 24,
              textAlign: 'center'
            }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🎲</div>
              <h2 style={{
                fontFamily: 'var(--font-display)',
                fontSize: 18,
                fontWeight: 700,
                marginBottom: 6,
                margin: 0
              }}>
                Random Friend Finder
              </h2>
              <p style={{
                fontSize: 13,
                color: 'var(--text-dim)',
                marginBottom: 16,
                margin: '6px 0 16px 0'
              }}>
                Discover and connect with new people automatically
              </p>
              <button
                onClick={fetchRandom}
                aria-label="Refresh suggestions"
                style={{
                  padding: '11px 28px',
                  background: 'linear-gradient(90deg, var(--teal), var(--blue))',
                  border: 'none',
                  borderRadius: 12,
                  color: '#fff',
                  fontFamily: 'var(--font-display)',
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}>
                🔄 Refresh Suggestions
              </button>
            </div>

            {randomError && randomUsers.length === 0 ? (
              <LoadError message={randomError} onRetry={fetchRandom} />
            ) : randomUsers.length > 0 ? (
              randomUsers.map(user => (
                <FriendCard
                  key={user._id}
                  user={user}
                  actions={[
                    {
                      icon: '💬',
                      label: 'Message',
                      color: 'rgba(26,140,255,.15)',
                      textColor: 'var(--blue)',
                      onClick: () => messageUser(user._id)
                    },
                    {
                      icon: '+ Connect',
                      label: '',
                      color: 'linear-gradient(90deg, var(--teal), var(--blue))',
                      textColor: '#fff',
                      fontSize: 13,
                      onClick: () => sendRequest(user._id, user.name)
                    },
                  ]}
                />
              ))
            ) : !loading && (
              <EmptyState
                icon="🌍"
                title="No new suggestions"
                subtitle="We've shown you everyone available! Try searching for a specific KimiChat ID or username in the Add Friend tab."
              />
            )}
          </div>
        )}

        
        {tab === 'add' && (
          <div style={{
            maxWidth: 600,
            margin: '0 auto',
            padding: '24px'
          }}>
            <h2 style={{
              fontFamily: 'var(--font-display)',
              fontSize: 18,
              fontWeight: 700,
              marginBottom: 20,
              margin: 0
            }}>
              Find People
            </h2>

            <div style={{ position: 'relative', marginBottom: 20 }}>
              <span style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-dim)',
                pointerEvents: 'none'
              }}>
                🔍
              </span>
              <input
                value={searchQuery}
                onChange={e => handleSearch(e.target.value)}
                placeholder="Search by name, @username or KimiChat ID…"
                aria-label="Search users"
                style={{
                  width: '100%',
                  background: 'var(--bg-card2)',
                  border: '1.5px solid var(--border2)',
                  borderRadius: 14,
                  padding: '14px 14px 14px 42px',
                  color: 'var(--text)',
                  fontSize: 14,
                  outline: 'none',
                  fontFamily: 'var(--font-body)',
                  transition: 'border 0.2s'
                }}
                onFocus={e => e.target.style.borderColor = 'var(--teal)'}
                onBlur={e => e.target.style.borderColor = 'var(--border2)'}
              />
            </div>

            {!searchLoading && searchError ? (
              <LoadError message={searchError} onRetry={() => handleSearch(searchQuery)} />
            ) : !searchLoading && searchResults.length > 0 ? (
              searchResults.map(searchUser => (
                <FriendCard
                  key={searchUser._id}
                  user={searchUser}
                  actions={[
                    {
                      icon: '+ Add',
                      label: '',
                      color: 'linear-gradient(90deg, var(--teal), var(--blue))',
                      textColor: '#fff',
                      fontSize: 13,
                      onClick: () => sendRequest(searchUser._id, searchUser.name)
                    },
                  ]}
                />
              ))
            ) : (
              searchQuery && !searchLoading && (
                <EmptyState
                  icon="🔍"
                  title="No users found"
                  subtitle={`No results for "${searchQuery}"`}
                />
              )
            )}

            
            <div style={{
              marginTop: 24,
              background: 'var(--bg-card2)',
              borderRadius: 16,
              padding: 20,
              border: '1px solid var(--border2)'
            }}>
              <h3 style={{
                fontFamily: 'var(--font-display)',
                fontSize: 15,
                fontWeight: 700,
                marginBottom: 10,
                margin: 0
              }}>
                Share Your Profile
              </h3>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  readOnly
                  value={`kimichat.app/u/${user?.username || 'me'}`}
                  style={{
                    flex: 1,
                    background: 'rgba(255,255,255,.05)',
                    border: '1px solid var(--border2)',
                    borderRadius: 10,
                    padding: '10px 14px',
                    color: 'var(--text-dim)',
                    fontSize: 13,
                    outline: 'none',
                    fontFamily: 'var(--font-body)'
                  }}
                  aria-label="Profile link"
                />
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`kimichat.app/u/${user?.username}`);
                    toast.success('Copied!');
                  }}
                  aria-label="Copy profile link"
                  style={{
                    padding: '10px 16px',
                    background: 'var(--teal)',
                    border: 'none',
                    borderRadius: 10,
                    color: '#000',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                  onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
                  Copy
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FriendCard({ user, subtitle, actions }) {
  if (!user) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 16px',
        background: 'var(--bg-card2)',
        borderRadius: 16,
        marginBottom: 10,
        border: '1px solid var(--border2)',
        transition: 'border 0.2s'
      }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border2)'}>

      <Avatar
        name={user.name}
        src={user.avatar}
        size={48}
        online={user.isOnline}
        gradient={`${user.avatarColor || '#00c9b1'},var(--blue)`}
        alt={user.name}
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text)' }}>
          {user.name}
        </div>
        <div style={{
          fontSize: 12,
          color: 'var(--text-dim)',
          marginTop: 2,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}>
          {subtitle || user.bio || `@${user.username}`}
        </div>
        {user.kimichatId && (
          <div style={{
            fontSize: 11,
            color: 'var(--teal)',
            marginTop: 2
          }}>
            🆔 {user.kimichatId}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        {actions?.map((action, i) => (
          <button
            key={i}
            onClick={action.onClick}
            aria-label={action.label || action.icon}
            title={action.label}
            style={{
              padding: action.label && action.icon.length > 2 ? '8px 14px' : '0',
              width: action.icon.length > 2 ? 'auto' : 36,
              height: 36,
              borderRadius: 10,
              border: 'none',
              background: action.color,
              color: action.textColor,
              fontSize: action.fontSize || 18,
              cursor: 'pointer',
              fontWeight: action.fontSize ? 600 : 400,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s'
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
            {action.icon}
          </button>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, subtitle }) {
  return (
    <div style={{
      textAlign: 'center',
      padding: '60px 20px',
      color: 'var(--text-dim)'
    }}>
      <div style={{ fontSize: 52, marginBottom: 14 }} aria-hidden="true">
        {icon}
      </div>
      <h3 style={{
        fontFamily: 'var(--font-display)',
        fontSize: 17,
        fontWeight: 700,
        color: 'var(--text)',
        marginBottom: 8,
        margin: '0 0 8px 0'
      }}>
        {title}
      </h3>
      <p style={{ fontSize: 13, margin: 0 }}>
        {subtitle}
      </p>
    </div>
  );
}

function LoadError({ message, onRetry }) {
  return (
    <div
      role="alert"
      style={{
        margin: '20px 0',
        padding: 16,
        textAlign: 'center',
        color: 'var(--text-dim)',
        background: 'rgba(255,79,163,.08)',
        border: '1px solid rgba(255,79,163,.2)',
        borderRadius: 14,
      }}
    >
      <div style={{ marginBottom: 10 }}>{message}</div>
      <button
        type="button"
        onClick={onRetry}
        style={{
          padding: '8px 14px',
          border: '1px solid var(--border)',
          borderRadius: 10,
          background: 'var(--teal-glow)',
          color: 'var(--teal)',
          cursor: 'pointer',
        }}
      >
        Try again
      </button>
    </div>
  );
}

function formatAgo(dateStr) {
  if (!dateStr) return '';
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  } catch {
    return '';
  }
}