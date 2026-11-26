const dayFormatter = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'full'});
const timeFormatter = new Intl.DateTimeFormat('pt-BR', {timeStyle: 'medium'});

export function activityGroups(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const date = new Date(entry.timestamp);
    const day = Number.isNaN(date.getTime()) ? 'Data não registrada' : dayFormatter.format(date);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(entry);
  }
  return groups;
}

export function activityTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : timeFormatter.format(date);
}

export function searchText(value) {
  return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function activityMessage(value, escape) {
  const message = String(value || '');
  if (!message) return '';
  if (message.length <= 230) return `<p>${escape(message)}</p>`;
  const preview = escape(message.slice(0, 210).trimEnd());
  return `<details class="activity-message">
    <summary><span class="activity-message-preview">${preview}…</span><span>Ler mensagem completa</span></summary>
    <p>${escape(message)}</p>
  </details>`;
}
