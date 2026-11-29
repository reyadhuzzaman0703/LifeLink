import React from 'react';

export default function Certificate({ user }) {
  const donations = Number(user?.donationCount || 0);
  const userIdStr = String(user?._id || user?.id || '');
  const certificateCode = userIdStr
    ? `LL-${userIdStr.slice(-6).toUpperCase()}`
    : 'LL-VERIFIED';

  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const lastDonationFormatted = user?.lastDonationDate
    ? new Date(user.lastDonationDate).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  // ডোনেশন সংখ্যা অনুযায়ী ডোনারের সম্মাননা স্তর
  const getDonorTier = (count) => {
    if (count >= 10) return 'Platinum Guardian';
    if (count >= 5) return 'Gold Lifesaver';
    if (count >= 3) return 'Silver Hero';
    return 'Verified Lifesaver';
  };

  if (donations === 0) {
    return (
      <div className="dark-card" style={{ textAlign: 'center', padding: '32px 20px' }}>
        <div style={{ fontSize: '42px', marginBottom: '12px' }}>🩸</div>
        <h2 className="cert-page-title">No Verified Donations Yet</h2>
        <p className="cert-page-sub" style={{ maxWidth: '480px', margin: '8px auto 16px' }}>
          Complete your first verified blood donation through a LifeLink request or Emergency
          Bulletin to unlock your official Certificate of Appreciation.
        </p>
        <span className="tag-pill" style={{ background: '#fee2e2', color: '#991b1b' }}>
          Current Verified Count: 0 Donation(s)
        </span>
      </div>
    );
  }

  return (
    <div>
      <div className="cert-topbar no-print">
        <div>
          <h2 className="cert-page-title">🏅 Official Donor Appreciation Certificate</h2>
          <p className="cert-page-sub">
            Verified record of your life-saving blood donations • ID: {certificateCode}
          </p>
        </div>

        <button type="button" className="btn btn-crimson" onClick={() => window.print()}>
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div className="cert-outer">
        <div className="cert-inner">
          <div className="cert-icon">🩸</div>
          <div className="cert-network-label">
            LifeLink Emergency Blood Network • {getDonorTier(donations)}
          </div>

          <h1 className="cert-main-title">Certificate of Appreciation</h1>
          <p className="cert-presented-text">
            This prestigious recognition is proudly presented to
          </p>

          <div className="cert-donor-name">{user?.name || 'Valued Donor'}</div>

          <p className="cert-body-text">
            In grateful recognition of your selfless commitment to saving human lives through
            voluntary blood donation (Blood Group:{' '}
            <strong>{user?.bloodGroup || 'Verified'}</strong>). You have completed{' '}
            <strong className="cert-highlight">{donations} verified donation(s)</strong> on
            LifeLink
            {lastDonationFormatted ? ` (Most recent donation: ${lastDonationFormatted})` : ''}.
          </p>

          <div className="cert-footer-row">
            <div>
              <div className="cert-sign-value">{today}</div>
              <div className="cert-sign-label">Date Issued • {certificateCode}</div>
            </div>

            <div className="cert-seal">
              <span>VERIFIED</span>
              <span>HERO</span>
            </div>

            <div>
              <div className="cert-sign-value">LifeLink Authority</div>
              <div className="cert-sign-label">Authorized Signature</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}