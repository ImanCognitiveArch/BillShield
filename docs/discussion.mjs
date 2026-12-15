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
export function connectDiscussion() {
  const load = document.querySelector('#load-comments');
  const list = document.querySelector('#comments');
  const form = document.querySelector('#comment-form');
  const status = document.querySelector('#comment-status');
  const input = document.querySelector('#comment');
  const label = document.querySelector('#reply-label');
  const cancel = document.querySelector('#cancel-reply');
  let parent = null;
  function target(id) {
    parent = id;
    cancel.hidden = label.hidden = id === null;
    label.textContent = id === null ? '' : 'Replying to comment #' + id;
  }
  cancel.onclick = () => target(null);
  function render(row) {
    const article = document.createElement('article');
    const title = document.createElement('b');
    title.textContent = 'Guest #' + row.id;
    const body = document.createElement('p');
    body.textContent = row.body;
    article.append(title, body);
    return article;
  }
  async function refresh() {
    const rows = await request('billshield_comments?select=id,parent_id,body&parent_id=is.null&order=id.desc&limit=20');
    const replies = rows.length ? await request('billshield_comments?select=id,parent_id,body&parent_id=in.(' + rows.map(row => row.id).join(',') + ')&order=id.asc&limit=200') : [];
    list.replaceChildren();
    if (!rows.length) list.textContent = 'No published comments yet.';
    for (const row of rows) {
      const article = render(row);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = 'Reply';
      button.onclick = () => { target(row.id); input.focus(); };
      article.append(button);
      for (const reply of replies.filter(reply => reply.parent_id === row.id)) {
        const child = render(reply);
        child.className = 'reply';
        article.append(child);
      }
      list.append(article);
    }
  }
  load.onclick = async () => {
    load.disabled = true;
    status.textContent = 'Loading…';
    try { await refresh(); form.hidden = false; load.hidden = true; status.textContent = ''; }
    catch (error) { status.textContent = error.message; }
    finally { load.disabled = false; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Submitting…';
    try {
      await request('rpc/billshield_submit', {method:'POST', body:JSON.stringify({message:input.value.trim(), reply_to:parent})});
      form.reset();
      target(null);
      status.textContent = 'Submitted. Your message can appear after review.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}
