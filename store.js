const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class Store {
  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'history.json');
    this.items = [];
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const data = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          this.items = parsed;
        } else {
          this.items = [];
        }
      }
    } catch (err) {
      // Backup corrupted file
      if (fs.existsSync(this.filePath)) {
        const backupPath = this.filePath + '.backup';
        fs.copyFileSync(this.filePath, backupPath);
      }
      this.items = [];
    }
  }

  save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.items), 'utf8');
    } catch (err) {
      console.error('Failed to save history:', err);
    }
  }

  add(type, content) {
    // Deduplication - skip if same as latest
    if (this.items.length > 0) {
      const latest = this.items[0];
      if (latest.type === type) {
        if (type === 'text' && latest.content === content) {
          return;
        }
        if (type === 'image' && latest.content === content) {
          return;
        }
      }
    }

    // Process image compression if > 2MB
    let processedContent = content;
    if (type === 'image') {
      const sizeInMB = content.length / (1024 * 1024);
      if (sizeInMB > 2) {
        processedContent = this.compressImage(content);
      }
    }

    const newItem = {
      type,
      content: processedContent,
      timestamp: Date.now()
    };

    this.items.unshift(newItem);

    // Keep max 15 items
    if (this.items.length > 15) {
      this.items = this.items.slice(0, 15);
    }

    this.save();
  }

  compressImage(base64Data) {
    // For Electron, we use nativeImage for compression
    const { nativeImage } = require('electron');
    const image = nativeImage.createFromBuffer(Buffer.from(base64Data, 'base64'));
    const size = image.getSize();

    // Resize to width 800 maintaining aspect ratio
    const maxWidth = 800;
    if (size.width > maxWidth) {
      const ratio = maxWidth / size.width;
      const newHeight = Math.round(size.height * ratio);
      const resized = image.resize({ width: maxWidth, height: newHeight });
      return resized.toPNG().toString('base64');
    }

    return base64Data;
  }

  getAll() {
    return this.items;
  }
}

module.exports = Store;