import React, { useState } from 'react';

export default function Chatbar({
  onMessageSent,
  onShareLocation,
  disabled = false,
  sending = false,
  chatStatus = 'active', // 'active' | 'ended' | 'closed' (Chat মডেল অনুযায়ী)
  isRequester = false,
}) {
  const [inputText, setInputText] = useState('');
  const [locating, setLocating] = useState(false);

  const quickReplies = isRequester
    ? [
        '🏥 Waiting at hospital reception',
        '📞 Please call when you arrive',
        '🙏 Thank you for coming!',
      ]
    : [
        '🚗 On the way to hospital',
        '🏥 Reached hospital gate',
        '🩸 Ready for cross-matching',
      ];

  const isChatLocked = disabled || chatStatus !== 'active';
  const isSendDisabled = isChatLocked || sending || !inputText.trim();

  const handleSend = async (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isChatLocked || sending) return;

    try {
      await onMessageSent?.(trimmed);
      setInputText('');
    } catch {
      // এরর প্যারেন্ট চ্যাট কম্পোনেন্টে হ্যান্ডেল হবে; ফেইল করলে ইনপুট টেক্সট মুছবে না
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend(inputText);
  };

  const handleLocationClick = () => {
    if (isChatLocked || sending || locating) return;

    if (onShareLocation) {
      onShareLocation();
      return;
    }

    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const mapLink = `📍 My Live Location: https://www.google.com/maps?q=${latitude},${longitude}`;
        setLocating(false);
        await handleSend(mapLink);
      },
      () => {
        setLocating(false);
        alert('Unable to access GPS location. Please check browser permissions.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const getPlaceholder = () => {
    if (chatStatus === 'ended' || chatStatus === 'closed') {
      return 'This chat session has ended.';
    }
    if (disabled) {
      return 'Select an active chat conversation first...';
    }
    return 'Type your message here...';
  };

  return (
    <div className="chatbar-wrapper">
      {!isChatLocked && (
        <div className="quick-replies-row">
          {quickReplies.map((qr) => (
            <button
              key={qr}
              type="button"
              disabled={sending}
              className="qr-chip"
              onClick={() => handleSend(qr)}
            >
              {qr}
            </button>
          ))}
          <button
            type="button"
            disabled={sending || locating}
            className="qr-chip qr-gps"
            onClick={handleLocationClick}
          >
            {locating ? '📡 Getting GPS...' : '📍 Share Live GPS'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="chatbar-form">
        <input
          className="dark-input"
          type="text"
          maxLength={2000}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isChatLocked || sending}
          placeholder={getPlaceholder()}
        />
        <button
          type="submit"
          disabled={isSendDisabled}
          className="btn btn-crimson"
        >
          {sending ? 'Sending...' : 'Send ➤'}
        </button>
      </form>
    </div>
  );
}