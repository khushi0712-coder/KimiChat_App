import React, { useEffect, useState } from 'react';
import Avatar from '../ui/Avatar';
import api from '../../utils/api';
import useAuthStore from '../../context/authStore';
import { toast } from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Image as ImageIcon } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const EMOJI_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

export default function MessageBubble({ message, isMe, showAvatar, isAI, searchHighlight }) {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [showReact, setShowReact] = useState(false);
  const [localReactions, setLocalReactions] = useState(message.reactions || []);
  const [hoveredEmoji, setHoveredEmoji] = useState(null);

  useEffect(() => {
    setLocalReactions((message.reactions || []).map(reaction => ({
      ...reaction,
      isMe: String(reaction.user?._id || reaction.user) === String(user?._id),
    })));
  }, [message.reactions, user?._id]);

  const time = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  const isDeleted = message.deleted;
  const senderName = message.sender?.name || 'Unknown';
  const statusReply = message.statusReply;
  const hasStatusReply = Boolean(statusReply?.statusId);
  const senderId = message.sender?._id || message.sender;
  const isReadByOther = (message.readBy || []).some(
    reader => String(reader?._id || reader) !== String(senderId)
  );

  const renderContent = () => {
    const rawContent = isDeleted ? '🚫 This message was deleted' : message.content;
    if (isDeleted || !rawContent) return rawContent;

    
    let stickerObj = message.sticker;
    if (!stickerObj && rawContent.startsWith('[sticker:')) {
      const parts = rawContent.match(/\[sticker:(.+):(.+)\]/);
      if (parts) stickerObj = { emoji: parts[1], label: parts[2] };
    }

    if ((message.type === 'sticker' || stickerObj) && stickerObj) {
      const { emoji, label, bg } = stickerObj;
      return (
        <div style={{
          background: bg || 'rgba(0,201,177,0.12)', borderRadius: 18,
          padding: '16px 12px 12px', display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: 6, width: 100, cursor: 'default',
          border: '1px solid rgba(0,201,177,0.2)'
        }}>
          <span style={{ fontSize: 48, lineHeight: 1 }}>{emoji}</span>
          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</span>
        </div>
      );
    }

    
    if (message.type === 'audio' || rawContent.startsWith('🎤 Voice note') || rawContent.startsWith('🎵 Audio file')) {
      const isVoice = rawContent.startsWith('🎤');
      
      if (message.fileUrl) {
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220 }}>
            <div style={{ fontSize: 13, color: isMe ? '#000' : 'var(--text-dim)', opacity: 0.8, display: 'flex', alignItems: 'center', gap: 4 }}>
              {isVoice ? '🎤 Voice Note' : '🎵 Audio File'}
            </div>
            <audio src={message.fileUrl} controls style={{ width: '100%', height: 36, borderRadius: 10 }} />
          </div>
        );
      }
    }

    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const isImage = (url) => /\.(jpg|jpeg|png|webp|avif|gif)$/i.test(url) || url.includes('tenor.com');

    
    if (rawContent.match(urlRegex) && isImage(rawContent.trim())) {
      return (
        <img 
          src={rawContent.trim()} 
          alt="media" 
          style={{ maxWidth: '100%', borderRadius: 12, marginTop: 4, display: 'block', border: '1px solid var(--border2)' }} 
        />
      );
    }

    if (isAI) {
      return (
        <div className="ai-markdown">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ children, ...props }) => (
                <a {...props} target="_blank" rel="noopener noreferrer">{children}</a>
              ),
              table: ({ children, ...props }) => (
                <div className="ai-markdown-table">
                  <table {...props}>{children}</table>
                </div>
              ),
            }}
          >
            {rawContent}
          </ReactMarkdown>
        </div>
      );
    }

    if (!searchHighlight) return rawContent;
    
    try {
      const parts = rawContent.split(new RegExp(`(${searchHighlight})`, 'gi'));
      return parts.map((part, i) => 
        part.toLowerCase() === searchHighlight.toLowerCase() ? (
          <span key={i} style={{ backgroundColor: 'rgba(255,255,255,0.3)', color: isMe ? '#000' : 'var(--teal)', borderRadius: 2, padding: '0 2px', fontWeight: 'bold' }}>{part}</span>
        ) : (
          part
        )
      );
    } catch (e) {
      return rawContent;
    }
  };

  const handleReact = async (emoji) => {
    const previousReactions = localReactions;
    const currentReaction = previousReactions.find(reaction => reaction.isMe);
    const optimisticReactions = currentReaction?.emoji === emoji
      ? previousReactions.filter(reaction => !reaction.isMe)
      : [
          ...previousReactions.filter(reaction => !reaction.isMe),
          { emoji, isMe: true },
        ];
    setLocalReactions(optimisticReactions);
    setShowReact(false);

    if (!message._id || message._id.startsWith('temp_')) return;
    try {
      const response = await api.post(`/messages/${message._id}/react`, { emoji });
      setLocalReactions((response.data.message?.reactions || []).map(reaction => ({
        ...reaction,
        isMe: String(reaction.user?._id || reaction.user) === String(user?._id),
      })));
    } catch (error) {
      setLocalReactions(previousReactions);
      toast.error('Could not update reaction');
    }
  };

  
  const groupedReactions = localReactions.reduce((acc, r) => {
    const key = r.emoji;
    if (!acc[key]) acc[key] = { emoji: key, count: 0, isMe: false };
    acc[key].count += 1;
    if (r.isMe) acc[key].isMe = true;
    return acc;
  }, {});

  return (
    <div
      style={{
        display: 'flex', gap: 10, alignItems: 'flex-end',
        flexDirection: isMe ? 'row-reverse' : 'row',
        width: '100%',
        marginBottom: 2, position: 'relative',
      }}
      onMouseEnter={() => setShowReact(true)}
      onMouseLeave={() => { setShowReact(false); setHoveredEmoji(null); }}
    >
      
      {!isMe && (
        <div style={{ width: 30, flexShrink: 0 }}>
          {showAvatar && (
            <Avatar
              name={isAI ? 'Kimi AI' : senderName}
              src={isAI ? null : message.sender?.avatar}
              size={30}
              gradient={isAI ? 'var(--teal),var(--blue)' : `${message.sender?.avatarColor || '#00c9b1'},var(--blue)`}
              emoji={isAI ? '🤖' : null}
              fontSize={12}
            />
          )}
        </div>
      )}

      
      <div className={`message-bubble-container${hasStatusReply ? ' status-reply-bubble-container' : ''}`} style={{
        maxWidth: hasStatusReply ? undefined : '65%', display: 'flex',
        flexDirection: 'column',
        alignItems: isMe ? 'flex-end' : 'flex-start',
      }}>

        
        {isAI && showAvatar && !isMe && (
          <div style={{
            fontSize: 10, fontWeight: 700, marginBottom: 3,
            background: 'linear-gradient(90deg,var(--teal),var(--blue))',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>
            ✦ Kimi AI
          </div>
        )}

        
        {showReact && !isDeleted && (
          <div style={{
            display: 'flex', gap: 2, marginBottom: 6,
            background: 'var(--bg-card)',
            border: '1px solid var(--border2)',
            borderRadius: 24, padding: '5px 10px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            alignItems: 'center',
          }}>
            {EMOJI_REACTIONS.map(e => (
              <button
                key={e}
                onClick={() => handleReact(e)}
                onMouseEnter={() => setHoveredEmoji(e)}
                onMouseLeave={() => setHoveredEmoji(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: hoveredEmoji === e ? 22 : 16,
                  cursor: 'pointer',
                  transition: 'font-size .15s cubic-bezier(.34,1.56,.64,1), transform .15s',
                  transform: hoveredEmoji === e ? 'translateY(-3px)' : 'translateY(0)',
                  padding: '2px 4px',
                  borderRadius: 8,
                  lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 30, height: 28,
                }}
              >
                {e}
              </button>
            ))}
          </div>
        )}

        
        <div className="message-bubble" style={{
          width: hasStatusReply ? '100%' : undefined,
          padding: '11px 15px',
          borderRadius: isMe ? '18px 4px 18px 18px' : '4px 18px 18px 18px',
          fontSize: 14,
          lineHeight: 1.55,
          wordBreak: 'break-word',
          boxShadow: isAI ? '0 0 16px rgba(0,201,177,0.15)' : 'none',
          background: isDeleted
            ? 'rgba(255,255,255,0.04)'
            : isMe
              ? 'linear-gradient(135deg,var(--teal),var(--teal-dim))'
              : isAI
                ? 'linear-gradient(135deg,rgba(0,201,177,0.12),rgba(26,140,255,0.12))'
                : 'var(--bg-card2)',
          color: isMe ? '#000' : 'var(--text)',
          border: isAI && !isMe ? '1px solid rgba(0,201,177,0.3)' : 'none',
          fontStyle: isDeleted ? 'italic' : 'normal',
          opacity: isDeleted ? 0.6 : message.isOptimistic ? 0.75 : 1,
          position: 'relative',
        }}>
          {hasStatusReply && !isDeleted && (
            <button
              type="button"
              aria-label="Open replied status"
              onClick={() => navigate(`/app/status?statusId=${encodeURIComponent(statusReply.statusId)}`)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 3,
                width: '100%',
                padding: '8px 10px',
                marginBottom: 9,
                borderRadius: 8,
                border: 'none',
                borderLeft: '3px solid #13b8a6',
                background: isMe ? '#f1f5f9' : 'rgba(255,255,255,.08)',
                color: 'inherit',
                font: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'background .16s ease, transform .16s ease',
              }}
              onMouseEnter={event => {
                event.currentTarget.style.background = isMe ? '#e8eef5' : 'rgba(255,255,255,.13)';
              }}
              onMouseLeave={event => {
                event.currentTarget.style.background = isMe ? '#f1f5f9' : 'rgba(255,255,255,.08)';
              }}
            >
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: '#009e8e',
                fontSize: 11,
                fontWeight: 750,
                lineHeight: 1.2,
              }}>
                <span style={{
                  width: 14,
                  height: 14,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 3,
                  background: '#168cff',
                  color: '#fff',
                  flexShrink: 0,
                }}>
                  <ImageIcon size={10} strokeWidth={2.4} aria-hidden="true" />
                </span>
                Replied to your status
              </div>
              <div style={{
                paddingLeft: 19,
                color: isMe ? '#586579' : 'rgba(255,255,255,.72)',
                fontSize: 11,
                lineHeight: 1.35,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}>
                Your status preview
              </div>
            </button>
          )}
          {renderContent()}

          
          {Object.values(groupedReactions).length > 0 && (
            <div style={{
              display: 'flex', gap: 4, marginTop: 8,
              flexWrap: 'wrap',
            }}>
              {Object.values(groupedReactions).map(({ emoji, count, isMe: mine }) => (
                <button
                  key={emoji}
                  onClick={() => handleReact(emoji)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 3,
                    fontSize: 12,
                    background: mine
                      ? 'rgba(0,201,177,0.2)'
                      : 'rgba(255,255,255,0.1)',
                    border: mine
                      ? '1px solid rgba(0,201,177,0.45)'
                      : '1px solid rgba(255,255,255,0.15)',
                    borderRadius: 20,
                    padding: '2px 8px',
                    cursor: 'pointer',
                    color: isMe ? '#000' : 'var(--text)',
                    transition: 'all .2s',
                    lineHeight: 1.4,
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.transform = 'scale(1.1)';
                    e.currentTarget.style.background = mine
                      ? 'rgba(0,201,177,0.3)'
                      : 'rgba(255,255,255,0.18)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.transform = 'scale(1)';
                    e.currentTarget.style.background = mine
                      ? 'rgba(0,201,177,0.2)'
                      : 'rgba(255,255,255,0.1)';
                  }}
                >
                  <span style={{ fontSize: 13 }}>{emoji}</span>
                  {count > 1 && (
                    <span style={{ fontSize: 11, fontWeight: 600 }}>{count}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        
        <div style={{
          fontSize: 10, color: 'var(--text-dim)', marginTop: 3,
          display: 'flex', alignItems: 'center', gap: 4,
        }}>
          {time}
          {isMe && (
            <span style={{ color: isReadByOther ? 'var(--blue)' : 'var(--text-dim)' }}>
              ✓✓
            </span>
          )}
        </div>
      </div>
    </div>
  );
}