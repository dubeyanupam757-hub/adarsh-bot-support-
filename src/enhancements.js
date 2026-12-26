export default String.raw`const avatarCache = {};
let swipe = null;
let suppressTap = false;
function userForProfile(id) {
  if (S.me.role === 'user') return id === S.me.id
    ? { user_id: S.me.id, name: S.me.name, username: S.me.username, joined: S.me.joined, banned: S.me.banned }
    : { user_id: id, name: 'Owner', username: '', joined: null, owner: true };
  if (S.info && String(S.info.user_id) === String(id)) return S.info;
  const thread = S.threads.find(item => String(item.user_id) === String(id));
  return thread || { user_id: id, name: 'User', username: '', joined: null };
}
async function avatarData(id) {
  if (Object.prototype.hasOwnProperty.call(avatarCache, id)) return avatarCache[id];
  const result = await api('/avatar/' + encodeURIComponent(id));
  avatarCache[id] = result.data || '';
  return avatarCache[id];
}
function avatarImage(id, name, cls) {
  const image = document.createElement('span');
  image.className = cls || 'profile-avatar';
  image.textContent = String(name || '?').charAt(0).toUpperCase();
  image.dataset.avatar = String(id || '');
  image.dataset.initial = String(name || '?').charAt(0).toUpperCase();
  return image;
}
function showProfile(id) {
  const user = userForProfile(String(id));
  const overlay = document.createElement('section');
  overlay.className = 'profile-screen';
  const own = String(id) === String(S.me.id);
  const isOwnerAccount = S.me.role === 'user' && String(id) !== String(S.me.id);
  overlay.innerHTML = '<div class="profile-toolbar"><button type="button" class="profile-close" aria-label="Close">‹</button><strong>Profile</strong></div>' +
    '<div class="profile-body"><div class="profile-photo"></div><h1 class="profile-name"></h1>' +
    (user.username ? '<div class="profile-username"></div>' : '') +
    (isOwnerAccount ? '<span class="owner-badge">OWNER</span>' : '') +
    '<div class="profile-details"></div>' +
    (S.me.role === 'owner' && !own ? '<button type="button" class="profile-ban"></button>' : '') + '</div>';
  overlay.querySelector('.profile-name').textContent = user.name || 'User';
  if (user.username) overlay.querySelector('.profile-username').textContent = '@' + user.username;
  const details = overlay.querySelector('.profile-details');
  details.textContent = 'User ID  ' + (user.user_id || id) + (user.joined ? '  ·  Joined ' + dt(user.joined) : '');
  const photo = avatarImage(id, user.name, 'profile-avatar');
  overlay.querySelector('.profile-photo').appendChild(photo);
  if (S.me.role === 'owner' && !own) {
    const button = overlay.querySelector('.profile-ban');
    button.textContent = user.banned ? 'Unblock user' : 'Block user';
    button.classList.toggle('blocked', !!user.banned);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await api(user.banned ? '/unban' : '/ban', 'POST', { id: String(id) });
        if (S.open && String(S.open) === String(id)) await load();
        showProfile(id);
      } catch (error) {
        alert(error.message);
        button.disabled = false;
      }
    };
  }
  overlay.querySelector('.profile-close').onclick = () => overlay.remove();
  overlay.addEventListener('click', event => { if (event.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  hydrateAvatars(overlay);
}
async function hydrateAvatars(root) {
  root.querySelectorAll('[data-avatar]').forEach(async image => {
    const id = image.dataset.avatar;
    if (!id) return;
    image.dataset.avatar = '';
    try {
      const source = await avatarData(id);
      if (source) { image.style.backgroundImage = 'url("' + source + '")'; image.textContent = ''; image.classList.add('has-photo'); }
      else image.classList.add('no-photo');
    } catch (error) { image.classList.add('no-photo'); }
  });
}
function setReply(id) {
  const message = S.msgs.find(item => String(item.id) === String(id));
  if (!message) return;
  S.reply = message;
  const input = document.getElementById('in');
  const bar = input && input.closest('.bar');
  if (!bar) return;
  let preview = bar.querySelector('.reply-composer');
  if (!preview) {
    preview = document.createElement('div');
    preview.className = 'reply-composer';
    bar.insertBefore(preview, input);
  }
  preview.replaceChildren();
  const content = document.createElement('span');
  content.textContent = (message.from_owner ? (S.me.role === 'user' ? 'Owner' : 'You') : (S.info && S.info.name || 'User')) + ': ' + (message.text || (message.img ? 'Photo' : 'Message'));
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Cancel reply');
  close.onclick = () => { S.reply = null; preview.remove(); };
  preview.append(content, close);
  input.focus();
}
function showPendingPhoto() {
  const bar = document.querySelector('.chatmode .bar');
  const input = document.getElementById('in');
  const send = document.getElementById('sd');
  if (!bar || !input || !send) return;
  let preview = bar.parentElement.querySelector('.photo-composer');
  if (!S.pendingImage) {
    if (preview) preview.remove();
    input.placeholder = S.edit ? 'Edit message…' : (S.reply ? 'Add a reply…' : 'Type a message…');
    send.textContent = S.edit ? 'Save' : 'Send';
    return;
  }
  if (!preview) {
    preview = document.createElement('div');
    preview.className = 'photo-composer';
    bar.before(preview);
  }
  preview.replaceChildren();
  const image = document.createElement('img');
  image.src = S.pendingImage;
  image.alt = 'Selected photo preview';
  const info = document.createElement('span');
  info.textContent = 'Photo ready to send';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove photo');
  remove.onclick = () => { S.pendingImage = null; showPendingPhoto(); };
  preview.append(image, info, remove);
  input.placeholder = 'Add a caption…';
  send.textContent = 'Send';
}
function decorateChat() {
  const chat = document.querySelector('.chatmode .chat');
  if (!chat || chat.dataset.telegramReady) return;
  chat.dataset.telegramReady = '1';
  const title = chat.querySelector('h1');
  const subtitle = chat.querySelector('.sub');
  const back = chat.querySelector('.back');
  const target = S.me.role === 'user' ? S.me.owner_id : S.open;
  const person = S.me.role === 'user' ? { name: 'Owner', username: '', user_id: S.me.owner_id } : (S.info || {});
  const header = document.createElement('button');
  header.type = 'button';
  header.className = 'chat-profile-trigger';
  header.appendChild(avatarImage(target, person.name, 'chat-avatar'));
  const label = document.createElement('span');
  label.className = 'chat-profile-label';
  const name = document.createElement('strong');
  name.textContent = person.name || (S.me.role === 'user' ? 'Owner' : 'User');
  label.appendChild(name);
  if (S.me.role === 'user') {
    const badge = document.createElement('small');
    badge.className = 'owner-badge';
    badge.textContent = 'OWNER';
    label.appendChild(badge);
  } else {
    const status = document.createElement('small');
    status.textContent = person.username ? '@' + person.username : 'ID ' + (person.user_id || S.open);
    label.appendChild(status);
  }
  header.appendChild(label);
  header.onclick = () => showProfile(S.me.role === 'user' ? S.me.owner_id : S.open);
  chat.insertBefore(header, title || subtitle || chat.firstChild);
  if (title) title.hidden = true;
  if (subtitle) subtitle.hidden = true;
  if (back) header.classList.add('has-back');
  hydrateAvatars(chat);
  if (S.reply) setReply(S.reply.id);
  const attach = chat.querySelector('#cl');
  if (attach) { attach.textContent = '▧'; attach.setAttribute('aria-label', 'Choose photo'); }
  showPendingPhoto();
  decorateMessages();
}
function decorateMessages() {
  const root = document.getElementById('ms');
  if (!root) return;
  root.querySelectorAll('.b[data-id]').forEach(bubble => {
    const message = S.msgs.find(item => String(item.id) === bubble.dataset.id);
    if (!message) return;
    if (S.me.role === 'user' && message.from_owner && !bubble.querySelector('.owner-message-tag')) {
      const tag = document.createElement('span');
      tag.className = 'owner-message-tag';
      tag.textContent = 'Owner';
      bubble.insertBefore(tag, bubble.firstChild);
    }
    if (message.reply_to && !bubble.querySelector('.reply-quote')) {
      const quote = document.createElement('button');
      quote.type = 'button';
      quote.className = 'reply-quote';
      quote.textContent = (message.reply_from_owner ? (S.me.role === 'user' ? 'Owner' : 'You') : (S.info && S.info.name || 'User')) + ': ' + (message.reply_text || (message.reply_img ? 'Photo' : 'Message'));
      quote.onclick = () => {
        const original = root.querySelector('.b[data-id="' + CSS.escape(String(message.reply_to)) + '"]');
        if (original) { original.scrollIntoView({ behavior: 'smooth', block: 'center' }); original.classList.add('reply-highlight'); setTimeout(() => original.classList.remove('reply-highlight'), 900); }
      };
      bubble.insertBefore(quote, bubble.querySelector('.tx') || bubble.firstChild);
    }
  });
}
const originalMenu = window.menu;
window.menu = function (id) {
  const message = S.msgs.find(item => String(item.id) === String(id));
  if (!message) return originalMenu(id);
  const actions = [['↩  Reply', () => setReply(message.id)]];
  if (message.text) actions.push(['▢  Copy', () => copy(message.text)]);
  if (isOwner() && message.from_owner) actions.push(['✏️  Edit', () => { S.edit = { id: message.id }; render(); }]);
  if (isOwner()) actions.push(['🗑  Delete', () => ask('Delete this message?', async () => { try { await api('/msg/' + message.id + '/delete', 'POST'); await refreshChat(); } catch (error) { alert(error.message); } }), 'bad']);
  sheet(actions, ['👍', '❤️', '😂', '😮', '😢', '🙏'], isOwner() ? message.rx_o : message.rx_u, async emoji => {
    try { await api('/msg/' + message.id + '/react', 'POST', { emoji }); await refreshChat(); } catch (error) { alert(error.message); }
  });
};
document.addEventListener('keydown', event => {
  if (event.target && event.target.id === 'in' && event.key === 'Enter') {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
document.addEventListener('click', async event => {
  if (suppressTap && event.target.closest && event.target.closest('.b[data-id]')) {
    suppressTap = false;
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (event.target.closest && (event.target.closest('.back') || event.target.closest('nav [data-t]'))) S.reply = null;
  const send = event.target.closest && event.target.closest('#sd');
  if (send && !S.edit) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const input = document.getElementById('in');
    const text = input && input.value.trim();
    if (!text && !S.pendingImage) return;
    send.disabled = true;
    try {
      const path = S.me.role === 'user' ? '/messages' : '/threads/' + encodeURIComponent(S.open) + '/reply';
      await api(path, 'POST', { text, img: S.pendingImage || undefined, reply_to: S.reply ? S.reply.id : 0 });
      S.pendingImage = null;
      if (input) input.value = '';
      S.reply = null;
      await load();
      render();
    } catch (error) { alert(error.message); send.disabled = false; }
    return;
  }
  const name = event.target.closest && event.target.closest('.row .t b');
  if (name && event.target.closest('.row[data-u]')) {
    event.preventDefault();
    event.stopPropagation();
    showProfile(event.target.closest('.row[data-u]').dataset.u);
    return;
  }
  const avatar = event.target.closest && event.target.closest('.row[data-u] .av');
  if (avatar) { event.stopPropagation(); showProfile(avatar.closest('.row[data-u]').dataset.u); return; }
  if (event.target.closest && event.target.closest('.owner-message-tag')) { event.stopPropagation(); showProfile(S.me.owner_id); return; }
  if (event.target.closest && event.target.closest('.me-card')) { showProfile(S.me.id); return; }
  const bubble = event.target.closest && event.target.closest('.b[data-id]');
  if (bubble && !event.target.closest('a, img, .reply-quote')) window.menu(bubble.dataset.id);
}, true);
document.addEventListener('change', async event => {
  if (!event.target || event.target.id !== 'fl') return;
  event.stopImmediatePropagation();
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    S.pendingImage = await shrink(file);
    event.target.value = '';
    showPendingPhoto();
    const input = document.getElementById('in');
    if (input) input.focus();
  } catch (error) {
    alert(error.message);
  }
}, true);
document.addEventListener('touchstart', event => {
  const bubble = event.target.closest && event.target.closest('.b[data-id]');
  if (bubble && event.touches.length) swipe = { id: bubble.dataset.id, x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
document.addEventListener('touchend', event => {
  if (!swipe || !event.changedTouches.length) return;
  const end = event.changedTouches[0];
  if (end.clientX - swipe.x > 55 && Math.abs(end.clientY - swipe.y) < 35) {
    suppressTap = true;
    setTimeout(() => { suppressTap = false; }, 700);
    setReply(swipe.id);
  }
  swipe = null;
}, { passive: true });
const observer = new MutationObserver(() => {
  decorateChat();
  decorateMessages();
  hydrateAvatars(document);
});
observer.observe(document.getElementById('main'), { childList: true, subtree: true });
setInterval(async () => {
  if (!S.me || S.me.role !== 'user' || S.tab !== 'support' || document.hidden) return;
  try {
    const current = await api('/me');
    if (current.banned !== S.me.banned || current.msgs_on !== S.me.msgs_on) {
      S.me.banned = current.banned;
      S.me.msgs_on = current.msgs_on;
      S.pendingImage = null;
      render();
    }
  } catch (error) {}
}, 8000);
`;
