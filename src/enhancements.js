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
async function showAvatarPhoto(id) {
  try {
    const source = await avatarData(String(id));
    if (!source) { showProfile(id); return; }
    const overlay = document.createElement('div');
    overlay.className = 'avatar-lightbox';
    const image = document.createElement('img');
    image.src = source;
    image.alt = 'Profile photo';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'avatar-lightbox-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close photo');
    const dismiss = () => overlay.remove();
    close.onclick = dismiss;
    overlay.onclick = event => { if (event.target === overlay) dismiss(); };
    overlay.append(image, close);
    document.body.appendChild(overlay);
  } catch (error) {
    alert(error.message);
  }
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
function decorateThreads() {
  if (!S.me || S.me.role !== 'owner' || S.open) return;
  const main = document.getElementById('main');
  const rows = main.querySelectorAll('.row[data-u]');
  if (!rows.length) return;
  main.classList.add('telegram-home');
  const title = main.querySelector('h1');
  const subtitle = main.querySelector('.sub');
  const threads = new Map(S.threads.map(thread => [String(thread.user_id), thread]));
  if (title) title.textContent = 'Chats';
  if (subtitle) subtitle.textContent = 'All users who have opened your bot appear here.';
  rows.forEach(row => {
    row.classList.add('telegram-thread');
    const thread = threads.get(row.dataset.u);
    const avatar = row.querySelector('.av');
    if (avatar) {
      avatar.classList.add('telegram-avatar');
      if (!avatar.dataset.avatarLoaded) {
        avatar.dataset.avatarLoaded = '1';
        avatar.dataset.avatar = row.dataset.u;
      }
    }
    const preview = row.querySelector('.t span');
    if (preview && !preview.textContent.trim()) preview.textContent = 'No messages yet';
    const oldDot = row.querySelector('.dot');
    let meta = row.querySelector('.telegram-thread-meta');
    if (!meta) {
      meta = document.createElement('div');
      meta.className = 'telegram-thread-meta';
      row.appendChild(meta);
    }
    if (oldDot) oldDot.remove();
    if (thread && thread.last_ts) {
      let time = meta.querySelector('.telegram-time');
      if (!time) {
        time = document.createElement('span');
        time.className = 'telegram-time';
        meta.appendChild(time);
      }
      time.textContent = tm(thread.last_ts);
    }
    if (thread && thread.unread) {
      let unread = meta.querySelector('.telegram-unread');
      if (!unread) {
        unread = document.createElement('span');
        unread.className = 'telegram-unread';
        meta.appendChild(unread);
      }
      unread.textContent = thread.unread;
    }
  });
  hydrateAvatars(main);
}
function decorateHome() {
  if (!S.me || S.me.role !== 'user' || S.tab === 'support') return;
  const home = document.querySelector('#main .home');
  const card = home && home.querySelector('.me-card');
  if (!card) return;
  const avatar = card.querySelector('.av');
  if (avatar && !avatar.dataset.avatarLoaded) {
    avatar.classList.add('telegram-avatar');
    avatar.dataset.avatarLoaded = '1';
    avatar.dataset.avatar = S.me.id;
  }
  if (home.querySelector('.profile-edit-form')) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'btn profile-edit-toggle';
  toggle.textContent = 'Edit profile';
  const form = document.createElement('form');
  form.className = 'profile-edit-form';
  form.hidden = true;
  const nameLabel = document.createElement('label');
  nameLabel.htmlFor = 'profile-name-input';
  nameLabel.textContent = 'Name';
  const nameInput = document.createElement('input');
  nameInput.id = nameLabel.htmlFor;
  nameInput.className = 'field';
  nameInput.maxLength = 64;
  nameInput.required = true;
  nameInput.value = S.me.name || '';
  const usernameLabel = document.createElement('label');
  usernameLabel.htmlFor = 'profile-username-input';
  usernameLabel.textContent = 'Username (without @)';
  const usernameInput = document.createElement('input');
  usernameInput.id = usernameLabel.htmlFor;
  usernameInput.className = 'field';
  usernameInput.maxLength = 32;
  usernameInput.autocomplete = 'off';
  usernameInput.value = S.me.username || '';
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'btn';
  save.textContent = 'Save profile';
  const status = document.createElement('div');
  status.className = 'profile-edit-status';
  status.setAttribute('role', 'status');
  form.append(nameLabel, nameInput, usernameLabel, usernameInput, save, status);
  toggle.onclick = () => {
    form.hidden = !form.hidden;
    toggle.textContent = form.hidden ? 'Edit profile' : 'Cancel';
    if (!form.hidden) nameInput.focus();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    save.disabled = true;
    status.textContent = 'Saving…';
    status.classList.remove('error');
    try {
      const profile = await api('/profile', 'POST', { name: nameInput.value, username: usernameInput.value });
      S.me.name = profile.name;
      S.me.username = profile.username;
      nameInput.value = profile.name;
      usernameInput.value = profile.username;
      const name = card.querySelector('.av + div b');
      const handle = card.querySelector('.av + div div');
      if (name) name.textContent = profile.name;
      if (handle) handle.textContent = profile.username ? '@' + profile.username : 'No username';
      if (avatar) {
        avatar.dataset.initial = profile.name.charAt(0).toUpperCase();
        if (!avatar.classList.contains('has-photo')) avatar.textContent = avatar.dataset.initial;
      }
      const usernameLabelInDetails = [...home.querySelectorAll('.kv span')].find(item => item.textContent === 'Username');
      if (usernameLabelInDetails && usernameLabelInDetails.nextElementSibling) {
        usernameLabelInDetails.nextElementSibling.textContent = profile.username ? '@' + profile.username : '-';
      }
      status.textContent = 'Profile updated.';
    } catch (error) {
      status.textContent = error.message;
      status.classList.add('error');
    } finally {
      save.disabled = false;
    }
  };
  home.insertBefore(toggle, card.nextSibling);
  home.insertBefore(form, toggle.nextSibling);
  hydrateAvatars(home);
}
function decorateUserNav() {
  if (!S.me || S.me.role !== 'user') return;
  const button = document.querySelector('nav [data-t="support"]');
  const label = button && [...button.childNodes].find(node => node.nodeType === 3);
  if (label) label.textContent = 'Message';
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
  if (back) {
    const topbar = document.createElement('div');
    topbar.className = 'telegram-chat-topbar';
    back.textContent = '←';
    back.setAttribute('aria-label', 'Back to chats');
    back.classList.add('telegram-back');
    topbar.append(back, header);
    chat.insertBefore(topbar, chat.firstChild);
  } else {
    chat.insertBefore(header, title || subtitle || chat.firstChild);
  }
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
  const avatar = event.target.closest && event.target.closest('.row[data-u] .av');
  if (avatar) { event.stopPropagation(); showAvatarPhoto(avatar.closest('.row[data-u]').dataset.u); return; }
  const chatAvatar = event.target.closest && event.target.closest('.chat-profile-trigger .chat-avatar');
  if (chatAvatar) {
    event.stopPropagation();
    showAvatarPhoto(S.me.role === 'user' ? S.me.owner_id : S.open);
    return;
  }
  if (event.target.closest && event.target.closest('.me-card .av')) {
    event.stopPropagation();
    showAvatarPhoto(S.me.id);
    return;
  }
  if (event.target.closest && event.target.closest('.owner-message-tag')) { event.stopPropagation(); showProfile(S.me.owner_id); return; }
  if (event.target.closest && event.target.closest('.me-card') && !event.target.closest('button')) { showProfile(S.me.id); return; }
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
  decorateThreads();
  decorateHome();
  decorateUserNav();
  hydrateAvatars(document);
});
observer.observe(document.getElementById('main'), { childList: true, subtree: true });
setInterval(() => {
  if (!S.me || S.me.role !== 'owner' || !S.open || !S.info) return;
  const name = document.querySelector('.chat-profile-label strong');
  const subtitle = document.querySelector('.chat-profile-label small');
  if (name && name.textContent !== (S.info.name || 'User')) name.textContent = S.info.name || 'User';
  if (subtitle) subtitle.textContent = S.info.username ? '@' + S.info.username : 'ID ' + (S.info.user_id || S.open);
}, 1000);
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
