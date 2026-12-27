
import React, { useState, useMemo } from 'react';
import Avatar from '../ui/Avatar';
import useChatStore from '../../context/chatStore';
import useAuthStore from '../../context/authStore';

export default function CallsPanel({ onStartCall }) {
  const { callLogs: logs, clearCallLogs } = useChatStore();

  const [filter, setFilter] = useState('all');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const filteredLogs = useMemo(() => {
    if (filter === 'missed') {
      return logs.filter(l => l.status === 'missed');
    }
    return logs;
  }, [logs, filter]);

  const handleClearHistory = () => {
    clearCallLogs();
    setShowClearConfirm(false);
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      background: 'var(--bg-dark)',
      overflow: 'hidden'
    }}>
      <style>{`
        @media (max-width: 600px) {
          .calls-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 12px;
          }
          .calls-list {
            padding: 0 12px !important;
          }
          .clear-modal {
            padding: 22px !important;
          }
          .clear-modal-actions {
            flex-direction: column-reverse !important;
          }
        }

        .clear-history-btn:hover {
          background: rgba(255,68,68,0.08) !important;
        }

        .clear-modal-btn {
          transition: all 0.2s ease;
        }

        .clear-modal-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.08);
        }

        .clear-modal-overlay {
          animation: clearFadeIn 0.2s ease;
        }

        .clear-modal {
          animation: clearModalIn 0.25s ease;
        }

        @keyframes clearFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes clearModalIn {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {/* Calls Header */}
      <div style={{
        padding: '20px 24px',
        background: 'var(--bg-card)',
        borderBottom: '1px solid var(--border2)'
      }}>
        <div className="calls-header" style={{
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
            Calls
          </h1>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setFilter('all')}
              style={{
                padding: '6px 16px',
                borderRadius: 20,
                border: 'none',
                background: filter === 'all' ? 'var(--teal-glow)' : 'transparent',
                color: filter === 'all' ? 'var(--teal)' : 'var(--text-dim)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              All
            </button>

            <button
              onClick={() => setFilter('missed')}
              style={{
                padding: '6px 16px',
                borderRadius: 20,
                border: 'none',
                background: filter === 'missed' ? 'rgba(255,68,68,0.1)' : 'transparent',
                color: filter === 'missed' ? 'var(--red)' : 'var(--text-dim)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              Missed
            </button>

            <button
              className="clear-history-btn"
              onClick={() => setShowClearConfirm(true)}
              style={{
                padding: '6px 16px',
                borderRadius: 20,
                border: '1px solid var(--border)',
                background: 'transparent',
                color: 'var(--red)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              Clear History
            </button>
          </div>
        </div>
      </div>

      {/* Calls List */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '12px 0'
      }}>
        {filteredLogs.length > 0 ? (
          <div
            className="calls-list"
            style={{
              maxWidth: 800,
              margin: '0 auto',
              padding: '0 24px'
            }}
          >
            {filteredLogs.map((log, i) => (
              <CallRow
                key={i}
                log={log}
                onStartCall={onStartCall}
              />
            ))}
          </div>
        ) : (
          <div style={{
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-dim)',
            textAlign: 'center',
            padding: 40
          }}>
            <div style={{ fontSize: 64, marginBottom: 20 }}>
              📞
            </div>

            <h2 style={{
              fontSize: 20,
              fontWeight: 700,
              margin: '0 0 10px 0',
              color: 'var(--text)'
            }}>
              No call history
            </h2>

            <p style={{
              maxWidth: 300,
              fontSize: 14
            }}>
              Calls you make or receive will show up here, just like on your mobile.
            </p>
          </div>
        )}
      </div>

      {/* Clear Call History Confirmation Modal */}
      {showClearConfirm && (
        <div
          className="clear-modal-overlay"
          onClick={() => setShowClearConfirm(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setShowClearConfirm(false);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.68)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 20
          }}
        >
          <div
            className="clear-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
            aria-describedby="clear-history-description"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 20,
              padding: 30,
              boxShadow: '0 24px 70px rgba(0,0,0,0.45)',
              textAlign: 'center'
            }}
          >
            {/* Delete Icon */}
            <div style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: 'rgba(255,68,68,0.12)',
              border: '1px solid rgba(255,68,68,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 28,
              margin: '0 auto 20px'
            }}>
              🗑️
            </div>

            {/* Modal Heading */}
            <h2
              id="clear-history-title"
              style={{
                color: 'var(--text)',
                fontSize: 21,
                fontWeight: 700,
                margin: '0 0 10px'
              }}
            >
              Clear Call History?
            </h2>

            {/* Modal Description */}
            <p
              id="clear-history-description"
              style={{
                color: 'var(--text-dim)',
                fontSize: 14,
                lineHeight: 1.7,
                margin: '0 0 26px'
              }}
            >
              Are you sure you want to clear your entire call history?
              This action cannot be undone.
            </p>

            {/* Modal Actions */}
            <div
              className="clear-modal-actions"
              style={{
                display: 'flex',
                gap: 12
              }}
            >
              <button
                className="clear-modal-btn"
                onClick={() => setShowClearConfirm(false)}
                style={{
                  flex: 1,
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-card2)',
                  color: 'var(--text)',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>

              <button
                className="clear-modal-btn"
                onClick={handleClearHistory}
                style={{
                  flex: 1,
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'var(--red)',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Clear History
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CallRow({ log, onStartCall }) {
  const isIncoming = log.direction === 'incoming';
  const isMissed = log.status === 'missed';
  const { user } = useAuthStore();
  const friendIds = (user?.friends || []).map(id => String(typeof id === 'object' ? id._id : id));
  const isFriend = friendIds.includes(String(log.user?._id));

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      padding: '12px 0',
      borderBottom: '1px solid var(--border2)',
      transition: 'all 0.2s'
    }}>
      <Avatar
        name={log.user.name}
        src={log.user.avatar}
        size={48}
        online={isFriend ? Boolean(log.user?.isOnline) : undefined}
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontWeight: 600,
          fontSize: 15,
          color: isMissed ? 'var(--red)' : 'var(--text)',
          display: 'flex',
          alignItems: 'center',
          gap: 6
        }}>
          {log.user.name}
          {log.type === 'video' ? '📹' : '📞'}
        </div>

        <div style={{
          fontSize: 12,
          color: 'var(--text-dim)',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          marginTop: 2
        }}>
          <span style={{
            color: isMissed
              ? 'var(--red)'
              : (isIncoming ? 'var(--green)' : 'var(--blue)'),
            fontSize: 14
          }}>
            {isIncoming ? '↙' : '↗'}
          </span>

          {isIncoming ? 'Incoming' : 'Outgoing'} •{' '}
          {new Date(log.timestamp).toLocaleString()}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          onClick={() => onStartCall(log.user, 'audio')}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            border: 'none',
            background: 'var(--bg-card2)',
            color: 'var(--teal)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          📞
        </button>

        <button
          onClick={() => onStartCall(log.user, 'video')}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            border: 'none',
            background: 'var(--bg-card2)',
            color: 'var(--purple)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          📹
        </button>
      </div>
    </div>
  );
}
