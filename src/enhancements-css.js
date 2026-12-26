export default String.raw`
.chat-profile-trigger{display:flex;align-items:center;gap:12px;width:100%;padding:7px 10px;margin:0 0 8px;border:0;border-radius:16px;background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.chat-profile-label{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0}
.chat-profile-label strong{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chat-profile-label small{color:var(--mute);font-size:12px}
.chat-avatar,.profile-avatar,.thread-avatar{display:grid;place-items:center;flex:none;border-radius:50%;background-color:var(--theirs);background-position:center;background-size:cover;color:var(--pri);font-weight:800}
.chat-avatar{width:46px;height:46px}
.profile-avatar{width:124px;height:124px}
.thread-avatar{width:42px;height:42px}
.profile-screen{position:fixed;inset:0;z-index:100;overflow:auto;background:var(--bg);color:var(--ink)}
.profile-toolbar{position:sticky;top:0;display:flex;align-items:center;gap:16px;height:58px;padding:0 16px;background:var(--card);border-bottom:1px solid var(--line);font-size:18px}
.profile-close{border:0;background:none;color:var(--ink);font-size:32px;line-height:1}
.profile-body{display:flex;flex-direction:column;align-items:center;min-height:calc(100% - 58px);padding:44px 20px 30px;text-align:center}
.profile-body .profile-avatar{width:124px;height:124px;margin:0 auto 18px;background-color:var(--theirs);box-shadow:0 2px 14px #0002;font-size:42px}
.profile-name{margin:0 0 4px!important;font-size:24px!important}
.profile-username{color:var(--mute);margin-bottom:12px}
.owner-badge{display:inline-block;padding:3px 8px;border-radius:10px;background:#e8f3ff;color:#2673c7;font-size:10px;font-weight:800;letter-spacing:.06em}
.profile-details{margin-top:24px;padding:16px;width:100%;border-radius:14px;background:var(--card);color:var(--mute);text-align:left;word-break:break-word}
.profile-ban{width:100%;margin-top:16px;padding:14px;border:0;border-radius:12px;background:var(--bad);color:#fff;font:inherit;font-weight:800}
.profile-ban.blocked{background:var(--ok)}
.reply-composer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:1;min-width:0;padding:8px 10px;border-left:3px solid var(--pri);border-radius:8px;background:var(--theirs);font-size:12px}
.reply-composer span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.reply-composer button{padding:2px 8px!important;background:transparent!important;color:var(--ink)!important;font-size:22px}
.reply-quote{display:block;width:100%;margin:0 0 6px;padding:5px 8px;border:0;border-left:3px solid var(--pri);border-radius:5px;background:rgba(0,0,0,.06);color:inherit;font:inherit;font-size:12px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.owner-message-tag{display:block;margin:0 0 3px;color:#2476c8;font-size:11px;font-weight:800}
.reply-highlight{outline:2px solid var(--pri);transition:outline .3s}
.b{user-select:text;-webkit-user-select:text}
.b.me{touch-action:pan-y}
.photo-composer{display:flex;align-items:center;gap:10px;margin:6px 0 0;padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--mute);font-size:13px}
.photo-composer img{width:52px;height:52px;flex:none;object-fit:cover;border-radius:8px}
.photo-composer span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.photo-composer button{width:34px;height:34px;border:0;border-radius:50%;background:var(--theirs);color:var(--ink);font-size:23px}
.telegram-home{padding:16px 10px}
.telegram-home h1{padding:0 6px}
.telegram-home>.sub{padding:0 6px}
.telegram-thread{gap:12px;margin:0;padding:12px 8px;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;cursor:pointer}
.telegram-thread .telegram-avatar{width:54px;height:54px;font-size:20px}
.telegram-thread .t b{font-size:15px}
.telegram-thread .t span{font-size:13px}
.telegram-thread-meta{display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex:none;color:var(--mute);font-size:11px}
.telegram-unread{min-width:20px;padding:2px 6px;border-radius:12px;background:var(--pri);color:var(--onpri);font-size:11px;font-weight:800;text-align:center}
.me-card .telegram-avatar{width:56px;height:56px;background-position:center;background-size:cover}
.profile-edit-form{margin-top:10px;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.profile-edit-form[hidden]{display:none}
.profile-edit-form label{margin:12px 0 6px}
.profile-edit-form .field{display:block}
.profile-edit-form .btn{margin-top:12px}
.profile-edit-status{min-height:18px;margin-top:8px;color:var(--ok);font-size:13px}
.profile-edit-status.error{color:var(--bad)}
.avatar-lightbox{position:fixed;inset:0;z-index:120;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.92)}
.avatar-lightbox img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
.avatar-lightbox-close{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:12px;width:42px;height:42px;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#14213d;font-size:28px;line-height:1}
.telegram-chat-topbar{display:flex;align-items:center;gap:8px;flex:none;min-height:58px;border-bottom:1px solid var(--line)}
.telegram-chat-topbar .back{display:grid;place-items:center;width:42px;height:42px;flex:none;padding:0;border:0;border-radius:50%;background:var(--card);box-shadow:0 1px 5px #0002;color:var(--pri);font-size:28px;font-weight:500;line-height:1}
.telegram-chat-topbar .chat-profile-trigger{width:auto;flex:1;min-width:0;margin:0;padding:4px;border-radius:12px;background:transparent}
`;
