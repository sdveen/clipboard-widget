function formatTime(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;

  if (diff < 60000) {
    return 'Just now';
  } else if (diff < 3600000) {
    const mins = Math.floor(diff / 60000);
    return `${mins} min${mins > 1 ? 's' : ''} ago`;
  } else if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else {
    const days = Math.floor(diff / 86400000);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }
}

function copyItem(element) {
  const encodedContent = element.getAttribute('data-content');
  const text = decodeURIComponent(encodedContent);
  if (window.clipboardAPI && window.clipboardAPI.copyText) {
    window.clipboardAPI.copyText(text);
  } else {
    // Fallback using execCommand for web context
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

function render(history) {
  const listElement = document.getElementById('list');

  if (!history || history.length === 0) {
    listElement.innerHTML = '<div class="empty-state">暂无剪贴板记录</div>';
    return;
  }

  listElement.innerHTML = history.map(item => {
    const icon = item.type === 'text' ? '📄' : '🖼️';
    const time = formatTime(item.timestamp);

    if (item.type === 'image') {
      const imgSrc = `data:image/png;base64,${item.content}`;
      return `
        <div class="item" data-content="${encodeURIComponent(item.content)}" onclick="copyItem(this)">
          <div class="item-icon">${icon}</div>
          <div class="item-content">
            <img class="item-image" src="${imgSrc}" alt="Clipboard image">
            <div class="item-time">${time}</div>
          </div>
        </div>
      `;
    } else {
      const preview = item.content.length > 80 ? item.content.substring(0, 80) + '...' : item.content;
      return `
        <div class="item" data-content="${encodeURIComponent(item.content)}" onclick="copyItem(this)">
          <div class="item-icon">${icon}</div>
          <div class="item-content">
            <div class="item-preview">${escapeHtml(preview)}</div>
            <div class="item-time">${time}</div>
          </div>
        </div>
      `;
    }
  }).join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Initialize
async function init() {
  const history = await window.clipboardAPI.getHistory();
  render(history);

  window.clipboardAPI.onUpdate(() => {
    window.clipboardAPI.getHistory().then(render);
  });
}

init();