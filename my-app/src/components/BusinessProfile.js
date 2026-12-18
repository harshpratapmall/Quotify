import { useState } from 'react';
import { upload } from '@vercel/blob/client';
import ActionIcon from './ActionIcon';
import ActionButton from './ActionButton';
import ConnectedWebsites from './ConnectedWebsites';
import IconButton from './IconButton';
import SaveStatus from './SaveStatus';
import UserGuide from './UserGuide';
import { APP_ROUTES } from '../config/routes';
import { createLogoUploadAuthorization } from '../services/businessProfile';
import { avatarInitials } from '../utils/formatters';

const MAX_LOGO_FILE_SIZE_BYTES = 500 * 1024;

const logoPath = (file) => {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'image';
  return `business-logos/logo.${extension}`;
};

function BusinessProfile({ profile, setProfile, saveProfile, navigate }) {
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isPreparingLogo, setIsPreparingLogo] = useState(false);
  const [message, setMessage] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const change = (field, value) =>
    setProfile({
      ...profile,
      [field]: value,
    });

  const save = async (event) => {
    event.preventDefault();
    setIsSavingProfile(true);

    try {
      const saved = await saveProfile(profile);
      setMessage(saved ? 'Business profile saved.' : 'Unable to save your profile.');
      if (saved) setIsEditing(false);
    } catch (error) {
      setMessage(error.message || 'Unable to save your profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleLogoChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (file.size > MAX_LOGO_FILE_SIZE_BYTES) {
      event.target.value = '';
      setMessage('Logo must be 500 KB or smaller.');
      return;
    }

    setIsPreparingLogo(true);

    try {
      const { response, data } = await createLogoUploadAuthorization();
      if (!response.ok || !data?.ticket) {
        throw new Error(data?.error || 'Unable to authorize logo upload.');
      }
      const blob = await upload(logoPath(file), file, {
        access: 'public',
        handleUploadUrl: '/api/blob/upload',
        clientPayload: JSON.stringify({ ticket: data.ticket }),
      });
      setProfile({
        ...profile,
        logoUrl: blob.url,
      });
      setMessage('Logo selected. Save business profile to apply it.');
    } catch (error) {
      setMessage(error.message || 'Unable to upload logo. Please try again.');
    } finally {
      setIsPreparingLogo(false);
    }
  };

  const initials = avatarInitials(profile.businessName, 'BD');
  const details = [
    { icon: 'phone', label: 'Phone', value: profile.phone },
    { icon: 'email', label: 'Email', value: profile.email },
    { icon: 'globe', label: 'Website', value: profile.website },
    { icon: 'badge', label: 'GSTIN', value: profile.gstin },
    { icon: 'wallet', label: 'UPI ID', value: profile.upiId },
    { icon: 'pin', label: 'Address', value: profile.address, wide: true },
  ];

  return (
    <div className="page business-profile-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Business profile</p>
          <h1>Your brand on every document</h1>
          <p className="page-subtitle">These details appear on quotations, bills, PDFs, and shared links.</p>
        </div>
        <div className="page-header-actions">
          <ActionButton icon={showGuide ? 'close' : 'library'} label={showGuide ? 'Hide guide' : 'User guide'} className="color-neutral" onClick={() => setShowGuide((open) => !open)} />
          {!isEditing && <button className="primary-action" type="button" onClick={() => setIsEditing(true)}><ActionIcon type="edit" /> Edit profile</button>}
          <IconButton icon="back" className="page-back" label="Back to overview" onClick={() => navigate(APP_ROUTES.home)} />
        </div>
      </header>

      {!isEditing ? (
        <section className="panel profile-display">
          <div className="profile-header">
            {profile.logoUrl
              ? <img className="profile-logo-display" src={profile.logoUrl} alt="Business logo" />
              : <span className="profile-logo-fallback" aria-hidden="true">{initials}</span>}
            <div className="profile-info">
              <h2>{profile.businessName || 'Your Business'}</h2>
              <p>{profile.businessName ? 'Shown as the sender on every document' : 'Add your business name to brand your documents'}</p>
            </div>
          </div>
          <dl className="profile-details">
            {details.map((detail) => (
              <div className={`detail-group ${detail.wide ? 'full-width' : ''} ${detail.value ? '' : 'is-empty'}`} key={detail.label}>
                <span className="detail-icon"><ActionIcon type={detail.icon} /></span>
                <div><dt>{detail.label}</dt><dd>{detail.value || 'Not set'}</dd></div>
              </div>
            ))}
          </dl>
          <SaveStatus message={message} />
        </section>
      ) : (
        <form className="panel quotation-form profile-form" onSubmit={save}>
          <div className="panel-heading"><div><p className="eyebrow">Edit</p><h2>Business details</h2></div></div>
          <div className="form-grid">
            <label>
              Business name
              <input value={profile.businessName || ''} onChange={(event) => change('businessName', event.target.value)} required />
            </label>
            <label>
              Phone
              <input type="tel" value={profile.phone || ''} onChange={(event) => change('phone', event.target.value)} />
            </label>
            <label>
              Email
              <input type="email" value={profile.email || ''} onChange={(event) => change('email', event.target.value)} />
            </label>
            <label>
              GSTIN
              <input value={profile.gstin || ''} onChange={(event) => change('gstin', event.target.value)} />
            </label>
            <label>
              Website (optional)
              <input type="text" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="www.example.com" value={profile.website || ''} onChange={(event) => change('website', event.target.value)} />
            </label>
            <label>
              UPI ID for payments (optional)
              <input type="text" autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="yourbusiness@okhdfcbank" value={profile.upiId || ''} onChange={(event) => change('upiId', event.target.value)} />
              <small className="field-hint">Adds a scan-to-pay UPI QR to bill PDFs and shared bill links.</small>
            </label>
            <label className="logo-upload">
              Business logo (JPEG, PNG, or WebP, up to 500 KB)
              <span className="logo-upload-row">
                {profile.logoUrl
                  ? <img className="profile-logo-preview" src={profile.logoUrl} alt="Business logo preview" />
                  : <span className="profile-logo-fallback small" aria-hidden="true">{initials}</span>}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} />
              </span>
            </label>
            <label className="full-width">
              Address
              <textarea value={profile.address || ''} onChange={(event) => change('address', event.target.value)} rows="3" />
            </label>
          </div>

          <SaveStatus message={message} />

          <div className="form-actions">
            <button className="secondary-action" type="button" onClick={() => setIsEditing(false)}>Cancel</button>
            <button className="primary-action" type="submit" disabled={isSavingProfile || isPreparingLogo}>
              {isSavingProfile ? 'Saving...' : isPreparingLogo ? 'Preparing logo...' : 'Save business profile'}
            </button>
          </div>
        </form>
      )}
      {!isEditing && <ConnectedWebsites />}
      {showGuide && <UserGuide />}
    </div>
  );
}

export default BusinessProfile;
