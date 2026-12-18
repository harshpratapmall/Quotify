import { isEmbedded } from './partnerSession';

// Some browsers block window.confirm inside another website's page, which would
// make "Delete" do nothing. There we show our own dialog instead.
export const confirmAction = (message) => {
  if (!isEmbedded()) return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    const text = document.createElement('p');
    text.textContent = message;
    const actions = document.createElement('div');
    const button = (label, className, value) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = className;
      element.textContent = label;
      element.addEventListener('click', () => dialog.close(value));
      actions.append(element);
    };
    button('Cancel', 'secondary-action', 'no');
    button('Yes, continue', 'primary-action', 'yes');
    dialog.append(text, actions);
    dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue === 'yes'); });
    document.body.append(dialog);
    dialog.showModal();
  });
};
