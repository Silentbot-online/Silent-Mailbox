const messages = [
  { id: 1, sender: 'Maya Chen', email: 'maya@example.com', subject: 'Review: launch dashboard', preview: 'The final dashboard screens are ready for your review.', body: 'Hi there,\n\nThe final dashboard screens are ready for your review. I kept the flow clean and accessible across desktop and mobile.\n\nBest,\nMaya', date: '10:42', unread: true, starred: true },
  { id: 2, sender: 'Example Hosting', email: 'hosting@example.com', subject: 'Your website is ready to connect', preview: 'Complete your domain connection to make your site public.', body: 'Your website is ready for its domain connection. Once DNS propagation finishes, HTTPS will be issued automatically.', date: '09:18', unread: true, starred: false },
  { id: 3, sender: 'Silent Team', email: 'team@example.com', subject: 'Welcome to Silent Mailbox', preview: 'Everything you need for a calmer inbox is now in one place.', body: 'Welcome to Silent Mailbox. This starter is a local demonstration and is not connected to any mail server.', date: 'Yesterday', unread: true, starred: false },
  { id: 4, sender: 'Jules Park', email: 'jules@example.com', subject: 'Notes from our planning call', preview: 'I summarised the priorities and next steps below.', body: 'Here are the priorities from our call:\n\n1. Confirm domain\n2. Connect mail provider\n3. Run final acceptance checks', date: 'Mon', unread: false, starred: false }
];
let currentFolder = 'Inbox';
let selectedId = null;
const list = document.querySelector('#mail-list');
const reader = document.querySelector('#reader');
const search = document.querySelector('#search');

function visibleMessages() {
  const query = search.value.trim().toLowerCase();
  return messages.filter((m) => (currentFolder === 'Starred' ? m.starred : currentFolder === 'Sent' ? m.sent : currentFolder === 'Drafts' ? m.draft : currentFolder === 'Archive' ? m.archived : !m.archived && !m.sent && !m.draft)
    && [m.sender, m.subject, m.preview].join(' ').toLowerCase().includes(query));
}
function renderList() {
  list.replaceChildren();
  const visible = visibleMessages();
  document.querySelector('#message-count').textContent = `${visible.length} message${visible.length === 1 ? '' : 's'}`;
  if (!visible.length) { list.innerHTML = '<p class="empty">No messages found.</p>'; return; }
  const template = document.querySelector('#message-template');
  visible.forEach((message) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.classList.toggle('unread', message.unread); row.classList.toggle('selected', message.id === selectedId);
    row.querySelector('.sender').textContent = message.sender; row.querySelector('time').textContent = message.date;
    row.querySelector('.subject').textContent = message.subject; row.querySelector('.preview').textContent = message.preview;
    const star = row.querySelector('.star'); star.textContent = message.starred ? '★' : '☆'; star.setAttribute('aria-pressed', String(message.starred));
    star.addEventListener('click', (event) => { event.stopPropagation(); message.starred = !message.starred; renderList(); });
    row.addEventListener('click', () => openMessage(message));
    row.addEventListener('keydown', (event) => { if (event.target === row && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openMessage(message); } });
    list.append(row);
  });
}
function openMessage(message) {
  selectedId = message.id; message.unread = false; renderList();
  reader.innerHTML = `<article class="message-body"><div class="avatar">${escapeHtml(message.sender[0])}</div><div class="message-meta"><h2>${escapeHtml(message.subject)}</h2><p><strong>${escapeHtml(message.sender)}</strong> <span>&lt;${escapeHtml(message.email)}&gt;</span></p><time>${escapeHtml(message.date)}</time></div><div class="body-copy">${escapeHtml(message.body).replaceAll('\n', '<br>')}</div></article>`;
}
function escapeHtml(value) { return value.replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]); }
document.querySelectorAll('.folder').forEach((button) => button.addEventListener('click', () => { currentFolder = button.dataset.folder; selectedId = null; document.querySelector('#folder-title').textContent = currentFolder; document.querySelectorAll('.folder').forEach((item) => item.classList.toggle('active', item === button)); reader.innerHTML = '<p class="reader-hint">Select a message to read it.</p>'; renderList(); }));
search.addEventListener('input', renderList);
document.querySelector('#mark-read').addEventListener('click', () => { visibleMessages().forEach((message) => { message.unread = false; }); renderList(); });
const composer = document.querySelector('#composer'); document.querySelector('#compose-button').addEventListener('click', () => composer.showModal());
document.querySelector('#close-compose').addEventListener('click', () => composer.close()); document.querySelector('#discard').addEventListener('click', () => composer.close());
document.querySelector('#compose-form').addEventListener('submit', (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); messages.unshift({ id: Date.now(), sender: 'You', email: form.get('to'), subject: form.get('subject'), preview: form.get('body'), body: form.get('body'), date: 'Now', unread: false, starred: false, sent: true }); event.currentTarget.reset(); composer.close(); currentFolder = 'Sent'; document.querySelector('[data-folder="Sent"]').click(); });
document.querySelector('#theme-button').addEventListener('click', () => document.body.classList.toggle('dark'));
renderList();
