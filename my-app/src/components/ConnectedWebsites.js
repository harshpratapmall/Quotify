import { useEffect, useState } from 'react';
import { disconnectPartner, fetchPartnerLinks } from '../services/partners';
import { confirmAction } from '../utils/confirmAction';

// Lists the websites that can open this account. Hidden while there are none.
function ConnectedWebsites() {
  const [links, setLinks] = useState([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchPartnerLinks()
      .then(({ response, data }) => { if (isCurrent && response.ok && Array.isArray(data)) setLinks(data); })
      .catch(() => {});
    return () => { isCurrent = false; };
  }, []);

  const disconnect = async (link) => {
    if (!await confirmAction(`Disconnect ${link.partnerName}? Opening Business Desk from there will ask you to connect again.`)) return;
    setMessage('');
    try {
      const response = await disconnectPartner(link.id);
      if (!response.ok && response.status !== 404) throw new Error('failed');
      setLinks((current) => current.filter((item) => item.id !== link.id));
      setMessage(`${link.partnerName} is disconnected. A page that is already open there stops working within 15 minutes.`);
    } catch {
      setMessage('Unable to disconnect. Please try again.');
    }
  };

  if (!links.length && !message) return null;
  return (
    <section className="panel connected-websites">
      <h2>Connected websites</h2>
      <p>These can open your Business Desk account without its password.</p>
      <ul>
        {links.map((link) => (
          <li key={link.id}>
            <span><strong>{link.partnerName}</strong>{link.label && <small>{link.label}</small>}</span>
            <button type="button" className="secondary-action" onClick={() => disconnect(link)}>Disconnect</button>
          </li>
        ))}
      </ul>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export default ConnectedWebsites;
