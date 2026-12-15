const base = 'https://fuqgolikapfabicywdvr.supabase.co/rest/v1/';
const apikey = 'sb_publishable_UR8eiWGVeIQH56t2zT1umw_O7_hUZZJ';
async function request(path, options) {
  const response = await fetch(base + path, {...options, headers:{apikey,'Content-Type':'application/json'}, cache:'no-store'});
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.code === 'P0001' ? error.message : 'Discussion is temporarily unavailable. Try again later.');
  }
  return response.status === 204 ? null : response.json();
}
const reactions = {shock:'Bill shock',celebrate:'Celebration',saved:'Money saved',thanks:'Thank you',wow:'Good to know',victory:'Victory'};
const directGif = /^https:\/\/[a-z\d][a-z\d.-]+\/[a-z\d._~/%+-]+\.gif$/i;
function node(tag,text,className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function button(text,action) {
  const item = node('button',text,'secondary');
  item.type = 'button';
  item.onclick = action;
  return item;
}
function image(key) {
  const item = node('img',null,'reaction-gif');
  item.src = 'reactions/' + key + '.gif';
  item.alt = reactions[key];
  return item;
}
function identity() {
  const key = 'community-guest-v2';
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[0-9a-f-]{36}$/.test(saved)) return saved;
    const next = crypto.randomUUID();
    localStorage.setItem(key,next);
    return next;
  } catch { return crypto.randomUUID(); }
}
function rpc(name,data) {
  return request('rpc/' + name,{method:'POST',body:JSON.stringify(data)});
}
export function connectDiscussion() {
  const $ = id => document.getElementById(id);
  const feed = $('comments'), status = $('comment-status'), form = $('comment-form');
  const ideaForm = $('feature-form');
  const guest = identity();
  let replyTo = null, selected = null, refreshing = false, refreshAgain = false;
  const votes = new Map();
  function pick(key) {
    selected = key;
    $('gif-selection').textContent = key ? 'GIF: ' + reactions[key] : '';
    $('clear-gif').hidden = !key && !$('gif-url').value;
    for (const control of $('gif-options').children) control.setAttribute('aria-pressed',String(control.value === key));
  }
  for (const [key,label] of Object.entries(reactions)) {
    const item = button(label,() => { $('gif-url').value = ''; pick(key); });
    item.value = key;
    item.setAttribute('aria-pressed','false');
    item.append(image(key));
    $('gif-options').append(item);
  }
  $('gif-url').oninput = () => pick(null);
  $('clear-gif').onclick = () => { $('gif-url').value = ''; pick(null); };
  function target(row) {
    replyTo = row?.id ?? null;
    $('reply-controls').hidden = !row;
    $('reply-label').textContent = row ? 'Replying to ' + row.author : '';
    if (row) $('comment').focus();
  }
  $('cancel-reply').onclick = () => target(null);
  function render(row) {
    const article = node('article',null,row.creator ? 'owner-post' : '');
    article.append(node('b',row.author + (row.creator ? ' · Creator' : '')),
      node('span',' · ' + new Date(row.created_at).toLocaleDateString('en-US')),node('p',row.body));
    if (Object.hasOwn(reactions,row.gif)) article.append(image(row.gif));
    else if (row.gif && directGif.test(row.gif)) {
      const link = node('a','Open external GIF');
      link.href = row.gif;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      article.append(link);
    }
    const actions = node('div',null,'actions');
    const thumbsUp = button('Like ' + row.likes,() => vote(1));
    const thumbsDown = button('Dislike ' + row.dislikes,() => vote(-1));
    const reflect = () => {
      thumbsUp.setAttribute('aria-pressed',String(votes.get(row.id) === 1));
      thumbsDown.setAttribute('aria-pressed',String(votes.get(row.id) === -1));
    };
    reflect();
    async function vote(reaction) {
      thumbsUp.disabled = thumbsDown.disabled = true;
      try {
        const [result] = await rpc('billshield_vote',{post:row.id,visitor:guest,reaction});
        votes.set(row.id,reaction);
        reflect();
        thumbsUp.textContent = 'Like ' + result.likes;
        thumbsDown.textContent = 'Dislike ' + result.dislikes;
        status.textContent = 'Reaction saved.';
      } catch (error) { status.textContent = error.message; }
      finally { thumbsUp.disabled = thumbsDown.disabled = false; }
    }
    actions.append(thumbsUp,thumbsDown);
    if (row.parent_id === null) actions.append(button('Reply',() => target(row)));
    article.append(actions);
    return article;
  }
  async function refresh(manual = false) {
    if (refreshing) { refreshAgain ||= manual; return; }
    refreshing = true;
    const columns = 'select=id,parent_id,author,creator,body,gif,likes,dislikes,created_at';
    try {
      const roots = await request('billshield_comments?' + columns + '&parent_id=is.null&order=id.desc&limit=30');
      const replies = roots.length ? await request('billshield_comments?' + columns +
        '&parent_id=in.(' + roots.map(row => row.id).join(',') + ')&order=id.desc&limit=300') : [];
      const threads = roots.map(row => {
        const thread = render(row);
        for (const reply of replies.filter(reply => reply.parent_id === row.id).reverse()) {
          const child = render(reply);
          child.classList.add('reply');
          thread.append(child);
        }
        return thread;
      });
      feed.replaceChildren(...(threads.length ? threads : [node('p','Start the conversation.')]));
    } catch (error) { if (manual || !feed.children.length) status.textContent = error.message; }
    finally {
      refreshing = false;
      if (refreshAgain) { refreshAgain = false; void refresh(true); }
    }
  }
  $('load-comments').onclick = () => refresh(true);
  form.onsubmit = async event => {
    event.preventDefault();
    const send = form.querySelector('button:not([type])');
    const external = $('gif-url').value.trim();
    if (external && !directGif.test(external)) { status.textContent = 'Use a direct HTTPS link ending in .gif.'; return; }
    send.disabled = true;
    try {
      await rpc('billshield_public_post',{message:$('comment').value,nickname:$('nickname').value,
        gif_choice:external || selected,reply_to:replyTo,visitor:guest});
      $('comment').value = $('gif-url').value = '';
      pick(null);
      target(null);
      status.textContent = 'Posted publicly.';
      await refresh(true);
    } catch (error) { status.textContent = error.message; }
    finally { send.disabled = false; }
  };
  ideaForm.onsubmit = async event => {
    event.preventDefault();
    const submit = ideaForm.querySelector('button'), notice = $('feature-status');
    submit.disabled = true;
    try {
      await rpc('billshield_feature_request',{message:$('feature-idea').value,visitor:guest});
      ideaForm.reset();
      notice.textContent = 'Sent to the creator. Thank you!';
    } catch (error) { notice.textContent = error.message; }
    finally { submit.disabled = false; }
  };
  let opened = false;
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      opened = true;
      observer.disconnect();
      void refresh();
    }
  });
  observer.observe($('discussion'));
  setInterval(() => {
    if (opened && !document.hidden && !feed.contains(document.activeElement)) void refresh();
  },30000);
}
