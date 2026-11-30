const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const fs = require('fs'); const path = require('path');
const KEEP = 30;
const root = process.env.MIZAN_DATA || path.join(app.getPath('documents'), 'MizanPro');
const FILE = path.join(root, 'mizan-data.mizan'), BK = path.join(root, 'Backups');
let err = '', lastSave = '';
const day = () => new Date().toISOString().slice(0, 10);
fs.mkdirSync(BK, { recursive: true });
const backups = () => fs.readdirSync(BK).filter((n) => /^mizan-backup-\d{4}-\d{2}-\d{2}\.mizan$/.test(n)).sort();
function writeBackup(text, force) {
  const nm = `mizan-backup-${day()}.mizan`, p = path.join(BK, nm);
  if (!force && fs.existsSync(p)) return;
  fs.writeFileSync(p, text);
  const all = backups(); while (all.length > KEEP) fs.unlinkSync(path.join(BK, all.shift()));
}
function save(text) {
  try {
    if (!text || text.length < 20) return;
    const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, text);
    if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.prev');
    fs.renameSync(tmp, FILE); lastSave = new Date().toISOString(); err = '';
    writeBackup(text, false);
  } catch (e) { err = String(e.message || e); }
}
ipcMain.on('mz-load', (e) => { try { e.returnValue = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : ''; } catch (x) { err = String(x.message); e.returnValue = ''; } });
ipcMain.on('mz-save', (e, t) => save(t));
ipcMain.handle('mz-info', () => { const b = backups(); return { file: FILE, backups: BK, size: fs.existsSync(FILE) ? fs.statSync(FILE).size : 0, count: b.length, last: b[b.length - 1] || '', err, lastSave }; });
ipcMain.handle('mz-open', () => shell.openPath(root));
ipcMain.handle('mz-backup', (e, t) => { writeBackup(t, true); return true; });
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1366, height: 850, title: 'Mizan Pro', autoHideMenuBar: true, icon: path.join(__dirname, 'app', 'icon-512.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  w.loadFile(path.join(__dirname, 'app', 'index.html'));
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
});
app.on('window-all-closed', () => app.quit());
