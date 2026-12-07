export const $ = (s) => document.querySelector(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const egp = (n) => `${Number(n).toLocaleString('en-EG')} EGP`;
export const options = (first, list) => `<option value="">${first}</option>` + list.map((v) => `<option>${esc(v)}</option>`).join('');


export function say(text) {
  $('#message').textContent = text;
  $('#message').hidden = !text;
  if (text) $('#message').scrollIntoView({ block: 'nearest' });
}

